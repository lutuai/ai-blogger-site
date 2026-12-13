import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync, randomBytes, verify} from 'node:crypto'
import {readGame} from '../lib/hub.js'
import {createStatsHandler, memoryStore} from '../lib/http.js'

const time=Date.parse('2026-12-13T08:30:00+08:00')
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const key=privateKey.export({format:'der',type:'pkcs8'}).toString('base64')
const games={everest:'everest',frostline:'fps',sunbell:'sunbell',sunbreak:'sunbreak'}
const sample=days=>({period:{visitors:7,players:4,runs:6},online:1,updatedAt:time,
  today:{},totals:{},trend:Array.from({length:days},()=>({})),regions:[],sources:[]})

test('each game receives only the signed GET for its own host, site, period and timestamp',async()=>{
  for(const [site,host] of Object.entries(games))for(const days of [1,7,30]){
    const path='/api/stats?days='+days
    const request=async(url,options)=>{
      assert.equal(url,'https://'+host+'.lu8ai.com'+path)
      assert.equal(options.method??'GET','GET')
      assert.equal(options.body,undefined)
      assert.equal(options.redirect,'error')
      assert.equal(options.cache,'no-store')
      assert.ok(options.signal instanceof AbortSignal)
      assert.deepEqual(Object.keys(options.headers),['x-lu8ai-report'])
      const [stamp,encoded]=options.headers['x-lu8ai-report'].split('.')
      assert.equal(stamp,String(time))
      const signature=Buffer.from(encoded,'base64url')
      const valid=(id,method,route,at)=>verify(null,
        Buffer.from(['lu8ai-report-v1',id,method,route,at].join('\n')),publicKey,signature)
      assert.ok(valid(site,'GET',path,time))
      assert.ok(!valid('main','GET',path,time))
      assert.ok(!valid(site,'POST',path,time))
      assert.ok(!valid(site,'GET','/api/stats?days=2',time))
      assert.ok(!valid(site,'GET',path,time+1))
      return {ok:true,json:async()=>sample(days)}
    }
    assert.deepEqual(await readGame(site,days,time,key,request),sample(days))
  }
})

test('invalid targets or keys never send requests and failed or malformed responses reject',async()=>{
  let calls=0
  const unexpected=async()=>{calls++}
  for(const [site,days,signingKey] of [['main',7,key],['all',7,key],['unknown',7,key],
    ['everest',2,key],['sunbell','7',key],['sunbreak',1,''],['frostline',30,'invalid']])
    await assert.rejects(readGame(site,days,time,signingKey,unexpected))
  assert.equal(calls,0)
  const read=request=>readGame('everest',7,time,key,request)
  await assert.rejects(read(async()=>({ok:false,status:503})),/503/)
  await assert.rejects(read(async()=>{throw new Error('offline')}),/offline/)
  for(const bad of [null,{},sample(1),{...sample(7),online:null},{...sample(7),regions:{}},
    {...sample(7),period:{visitors:7,players:4,runs:'6'}}])
    await assert.rejects(read(async()=>({ok:true,json:async()=>bad})),/Invalid game report/)
})

// Drive the handler in memory without an HTTP listener or ambient credentials.
async function dashboard(t,game,store=memoryStore()){
  const read=t.mock.method(store,'read'),write=t.mock.method(store,'write')
  const remote=t.mock.fn(game)
  const handler=createStatsHandler({store,game:remote,now:()=>time,secret:randomBytes(32),
    verify:async(user,password)=>user==='admin' && password==='example'})
  const request=async(query,{method='GET',cookie,body,origin}={})=>{
    const req={url:'/api/stats?'+query,method,body,headers:{host:'local.test',cookie,origin,
      authorization:'Bearer browser-only','content-type':'application/json'}}
    const headers={}
    const res={setHeader:(name,value)=>{headers[name]=value},end:data=>{res.data=JSON.parse(data)}}
    await handler(req,res)
    return {code:res.statusCode,data:res.data,headers}
  }
  const login=await request('',{method:'POST',body:{action:'login',username:'admin',password:'example'}})
  assert.equal(login.code,200)
  const cookie=login.headers['Set-Cookie'].split(';')[0]
  return {get:(query,options)=>request(query,{cookie,...options}),request,read,write,remote}
}

test('all and single reports are authenticated, read-only, uncached and pass only site, days and time',async t=>{
  const {get,remote,read,write}=await dashboard(t,(_site,days)=>sample(days))
  const all=await get('site=all&days=30&extra=local')
  assert.equal(all.code,200)
  assert.match(all.headers['Cache-Control'],/no-store/)
  assert.equal(all.headers['Vercel-CDN-Cache-Control'],'no-store')
  assert.equal(all.data.updatedAt,time)
  assert.deepEqual(Object.keys(all.data.reports),['main',...Object.keys(games)])
  assert.equal(all.data.reports.main.trend.length,30)
  assert.deepEqual(remote.mock.calls.map(c=>c.arguments),Object.keys(games).map(site=>[site,30,time]))
  const single=await get('site=frostline&days=1')
  assert.deepEqual(single.data.reports,{frostline:sample(1)})
  assert.deepEqual(remote.mock.calls.at(-1).arguments,['frostline',1,time])
  assert.equal(read.mock.callCount(),1)
  assert.deepEqual((await get('site=main')).data.reports.main,(await get('days=7')).data)
  assert.equal(remote.mock.callCount(),5)
  assert.equal(write.mock.callCount(),0)
})

test('unauthorized, cross-site, invalid or non-read requests never reach a report source',async t=>{
  const {get,request,read,write,remote}=await dashboard(t,()=>sample(7))
  assert.equal((await request('site=all')).code,401)
  assert.equal((await get('site=everest',{cookie:'invalid'})).code,401)
  assert.equal((await get('site=all',{origin:'https://other.test'})).code,403)
  assert.equal((await get('site=main',{method:'PUT'})).code,405)
  assert.equal((await get('site=all',{method:'POST',body:{action:'report'}})).code,400)
  for(const query of ['site=','site=fps','site=all&site=main','site=sunbell&days=3','site=all&days=1&days=7'])
    assert.equal((await get(query)).code,400,query)
  for(const fn of [read,write,remote])assert.equal(fn.mock.callCount(),0)
})

test('unavailable reports stay null, separate from a healthy site with zero traffic',async t=>{
  const warning=t.mock.method(console,'warn',()=>{})
  const {get}=await dashboard(t,site=>{
    if(site==='sunbell')throw new Error('private diagnostic')
    return sample(7)
  })
  const {data}=await get('site=all')
  assert.equal(data.reports.sunbell,null)
  assert.equal(data.reports.main.period.visitors,0)
  assert.deepEqual(data.reports.everest,sample(7))
  assert.deepEqual((await get('site=sunbell')).data.reports,{sunbell:null})
  assert.ok(!JSON.stringify(data).includes('private diagnostic'))
  assert.ok(warning.mock.calls.every(c=>!c.arguments.join(' ').includes('private diagnostic')))
})

test('an outage of every source preserves all five site names without fabricating metrics',async t=>{
  t.mock.method(console,'warn',()=>{})
  const offline=async()=>{throw new Error('offline')}
  const {get}=await dashboard(t,offline,{...memoryStore(),read:offline})
  const {data}=await get('site=all')
  assert.deepEqual(data.reports,{main:null,everest:null,frostline:null,sunbell:null,sunbreak:null})
})

test('the report refresh limit stops additional upstream reads',async t=>{
  const {get,remote}=await dashboard(t,()=>sample(7))
  for(let i=0;i<45;i++)assert.equal((await get('site=everest')).code,200)
  assert.equal((await get('site=all')).code,429)
  assert.equal(remote.mock.callCount(),45)
})
