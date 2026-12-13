import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {applyEvent,compact,emptyLedger,parseEvent,summarize} from '../lib/ledger.js'
import {createStatsHandler,memoryStore} from '../lib/http.js'
import {makeStore} from '../lib/storage.js'

const visitor=randomUUID()
const first=Date.parse('2026-12-12T15:59:00Z')
const day=86400000
function raw(overrides={}){
  return {visitor,run:randomUUID(),type:'start',seconds:0,progress:0,page:'home',source:'search.example.com',...overrides}
}
function log(data,payload,at=first){
  return applyEvent(data,parseEvent(payload,'CN',at))
}

test('strict page and action list; never store raw URL, IP, id or password',()=>{
  const data=emptyLedger()
  const input=raw({source:'https://example.com/?q=secret',ip:'192.0.2.1',password:'test-only'})
  log(data,input)
  const s=JSON.stringify(data)
  for(const v of [visitor,input.run,input.source,input.ip,input.password])assert.ok(!s.includes(v))
  for(const invalid of [{actions:['unknown']},{actions:['copy']},{page:'admin'},{progress:-1},{seconds:86401},{type:'bad'},{visitor:'invalid'}])
    assert.equal(parseEvent(raw(invalid),'CN',first),null)
})

test('Beijing midnight, daily and period deduplication, eventual 30-day compaction',()=>{
  const data=emptyLedger()
  log(data,raw())
  log(data,raw({source:'other.example.cn'}),first+10)
  log(data,raw({page:'agents'}),first+61000)
  const report=summarize(data,first+62000,7)
  assert.equal(report.today.date,'2026-12-13')
  assert.equal(report.period.visitors,1)
  assert.equal(report.period.views,3)
  assert.equal(report.period.newVisitors,1)
  assert.equal(report.today.newVisitors,0)
  assert.equal(report.today.visitors,1)
  assert.equal(report.today.views,1)
  assert.deepEqual(report.sources,[{name:'search.example.com',count:1}])
  compact(data,first+30*day)
  assert.equal(Object.keys(data.runs).length,1)
  const after=summarize(data,first+30*day,30)
  assert.equal(after.period.views,1)
  assert.equal(after.totals.views,3)
  assert.equal(after.totals.visitors,1)
})

test('duplicate and out-of-order events do not inflate views, copies or completions',()=>{
  const data=emptyLedger(),input=raw({page:'coze'})
  log(data,input)
  log(data,input)
  log(data,{...input,type:'action',actions:['copy'],progress:99,seconds:9},first+9000)
  assert.equal(summarize(data,first+9000,1).period.completions,0)
  for(let i=0;i<2;i++)log(data,{...input,type:'end',progress:99,actions:['copy'],seconds:13},first+13000)
  log(data,{...input,type:'pulse',seconds:2},first+15000)
  const report=summarize(data,first+15000,7)
  assert.equal(report.online,0)
  assert.deepEqual(report.totals,{visitors:1,views:1,reads:1,completions:1,copies:1,follows:0,gameClicks:0})
  assert.equal(report.period.avgSeconds,13)
})
test('online counts are by visitor and exclude hidden, ended and stale views',()=>{
  const data=emptyLedger()
  const one=raw(),two=raw({page:'storyboard'})
  log(data,one)
  log(data,two,first+1000)
  let report=summarize(data,first+2000,7)
  assert.equal(report.online,1)
  assert.equal(report.regions[0].country,'CN')
  assert.equal(report.pages.find(r=>r.page==='storyboard').online,1)
  log(data,{...two,type:'pulse',hidden:true},first+5000)
  assert.equal(summarize(data,first+90000,7).online,0)
  log(data,{...two,type:'pulse'},first+95000)
  assert.equal(summarize(data,first+96000,7).online,1)
})
test('game and follow click counts are per page view per target',()=>{
  const data=emptyLedger(),v=raw()
  log(data,v)
  for(let i=0;i<3;i++)log(data,{...v,type:'action',actions:['sunbell','sunbell','fps','sunbreak','follow']})
  const r=summarize(data,first,1)
  assert.deepEqual(r.games.map(g=>g.clicks),[1,0,1,1])
  assert.equal(r.period.follows,1)
  assert.equal(r.period.gameClicks,3)
})

test('retries a write conflict, merges heartbeat and concurrent visits',async()=>{
  let data=emptyLedger(),attempts=0
  const pulses=new Map()
  const store=makeStore({
    load:async()=>({data:structuredClone(data),etag:'tag'}),
    save:async next=>{
      if(!attempts++){log(data,raw({visitor:randomUUID()}));throw new Error('conflict')}
      data=structuredClone(next)
    },
    isConflict:e=>e.message==='conflict',
    pulses:{get:async key=>pulses.get(key),set:async(k,v)=>pulses.set(k,v)}
  })
  const v=raw({page:'agents'})
  await Promise.all([store.write(parseEvent(v,'CN',first)),store.write(parseEvent(raw(),'CN',first))])
  await store.write(parseEvent({...v,type:'pulse',seconds:35,progress:94},'CN',first+35000))
  const res=summarize(await store.read(first+36000),first+36000,1)
  assert.equal(res.totals.views,3)
  assert.equal(res.totals.completions,1)
  assert.equal(res.period.visitors,2)
})

test('private stats, authentication, isolation, expiry and unconfigured service',async()=>{
  let time=first
  const username=randomUUID(),password=randomUUID()
  const handler=createStatsHandler({store:memoryStore(),secret:randomBytes(32),now:()=>time,
    verify:async (user,value)=>user===username && value===password})
  async function send(url,body,extra={},fn=handler){
    const headers={}
    const res={setHeader(k,v){headers[k]=v},end(payload){this.result=payload&&JSON.parse(payload)}}
    await fn({url,method:body?'POST':'GET',body,headers:{host:'www.lu8ai.com','content-type':'application/json',...extra}},res)
    return {code:res.statusCode,headers,body:res.result}
  }
  const stats='/api/stats'
  assert.equal((await send(stats)).code,401)
  assert.equal((await send(stats,null,{},createStatsHandler({}))).code,503)
  const unconfigured=createStatsHandler({store:memoryStore(),secret:randomBytes(32)})
  assert.equal((await send(stats,null,{},unconfigured)).code,503)
  assert.equal((await send('/api/visit',raw(),{},unconfigured)).code,204)
  assert.equal((await send(stats,{action:'login',username,password},{origin:'https://other.example'})).code,403)
  for(const invalid of [{password},{username},{username:randomUUID(),password},{username,password:randomUUID()}]){
    const denied=await send(stats,{action:'login',...invalid})
    assert.equal(denied.code,401)
    assert.equal(denied.headers['Set-Cookie'],undefined)
  }
  const login=await send(stats,{action:'login',username,password})
  assert.equal(login.code,200)
  const set=login.headers['Set-Cookie']
  assert.ok(['__Host-luadmin=','HttpOnly','Secure','SameSite=Strict','Max-Age=43200'].every(t=>set.includes(t)))
  const cookie=set.split(';')[0]
  assert.equal((await send('/api/visit',raw())).code,204)
  assert.equal((await send(stats+'?days=7',null,{cookie})).body.period.visitors,1)
  assert.equal((await send(stats+'?days=3',null,{cookie})).code,400)
  const rotated=createStatsHandler({store:memoryStore(),secret:randomBytes(32),verify:async()=>true,now:()=>time})
  assert.equal((await send(stats,null,{cookie},rotated)).code,401)
  assert.equal((await send(stats,{action:'logout'},{cookie})).headers['Set-Cookie'].includes('Max-Age=0'),true)
  time+=43200000
  assert.equal((await send(stats,null,{cookie})).code,401)
})
test('rate limit runs before credential verification',async()=>{
  let calls=0
  const handle=createStatsHandler({store:memoryStore(),secret:randomBytes(32),
    verify:async()=>{calls++;return false},now:()=>first})
  for(let i=0;i<7;i++){
    const req={url:'/api/stats',method:'POST',headers:{'content-type':'application/json'},
      body:{action:'login',username:randomUUID(),password:randomUUID()}}
    const res={setHeader(){},end(){}}
    await handle(req,res)
    assert.equal(res.statusCode,i<6?401:429)
  }
  assert.equal(calls,6)
})
