import { createHash } from 'node:crypto'

const DAY = 86400000
const dayOf = time => new Date(time + 8*3600000).toISOString().slice(0,10)
const pages = ['home','coze','storyboard','agents']
const games = ['sunbell','everest','fps','sunbreak']
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const validId = id => typeof id==='string' && uuid.test(id)
const digest = value => createHash('sha256').update('lu8ai.v1.'+value.toLowerCase()).digest('hex').slice(0,24)
const within = (n,max) => Number.isInteger(n) && n>=0 && n<=max
const names = new Intl.DisplayNames(['zh-CN'],{type:'region',fallback:'none'})

export function parseEvent(input,country,now) {
  if(!input || !validId(input.visitor) || !validId(input.run)) return null
  const {type,page,seconds,progress,actions=[]}=input
  if(!pages.includes(page) || !['start','pulse','action','end'].includes(type) ||
    !within(seconds,86400) || !within(progress,100) ||
    !Array.isArray(actions) || actions.length>5 ||
    !actions.every(a=>page==='home' ? a==='follow'||games.includes(a) : a==='copy'||a==='follow')) return null

  const visitor=digest(input.visitor)
  const host=typeof input.source==='string'?input.source.toLowerCase():''
  const source=host.length<=90 && /^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(host) &&
    !['www.lu8ai.com','lu8ai.com'].includes(host) ? host : '直接访问'
  const region=typeof country==='string' && /^[A-Z]{2}$/.test(country) ? country : 'ZZ'
  return {visitor,run:digest(visitor+input.run),at:now,source,region,
    page,type,seconds,progress,actions:[...new Set(actions)],hidden:input.hidden===true}
}

const counters = () => ({views:0,reads:0,completions:0,copies:0,follows:0,gameClicks:0})
function add(row,r) {
  row.views++
  if(r.page!=='home'){
    row.reads++
    if(r.progress>=90 && r.seconds>=10)row.completions++
  }
  if(r.actions.includes('copy')) row.copies++
  if(r.actions.includes('follow')) row.follows++
  row.gameClicks+=games.filter(g=>r.actions.includes(g)).length
}
export function emptyLedger(){
  return {version:1,since:null,people:{},runs:{},archive:counters()}
}
export function compact(data,now){
  const limit=dayOf(now-29*DAY)
  for(const [id,r] of Object.entries(data.runs)){
    if(r.day>=limit) continue
    add(data.archive,r)
    delete data.runs[id]
  }
}

// A run is one page view. Every report includes cumulative actions, duration
// and scroll depth, so delayed or repeated reports never increment them twice.
export function applyEvent(data,event){
  const {visitor,run,source,at,page,region,type,seconds,progress,hidden,actions}=event
  let r=data.runs[run]
  if(!r){
    if(type==='pulse')return false
    const day=dayOf(at)
    data.since=data.since===null ? at : Math.min(at,data.since)
    if(!data.people[visitor] || day<data.people[visitor])data.people[visitor]=day
    r=data.runs[run]={visitor,source,page,region,day,first:at,at,seconds:0,progress:0,actions:[],done:false,hidden}
  } else if(r.page!==page || r.visitor!==visitor || type==='start')return false
  r.first=Math.min(at,r.first)
  r.seconds=Math.max(r.seconds,seconds)
  r.progress=Math.max(r.progress,progress)
  for(const a of actions)if(!r.actions.includes(a))r.actions.push(a)
  if(at>=r.at){r.at=at; r.hidden=hidden}
  if(type==='end')r.done=true
  return true
}

const bucket=()=>({...counters(),ids:new Set(),seconds:0,newVisitors:0})
function record(row,r){
  add(row,r)
  row.ids.add(r.visitor)
  row.seconds+=r.seconds
}
function finish({ids,seconds,...row}){
  return {...row,visitors:ids.size,avgSeconds:row.views?Math.round(seconds/row.views):0}
}
function rank(values){
  const counts=new Map()
  for(const v of values)counts.set(v,1+(counts.get(v)||0))
  return Array.from(counts,([name,count])=>({name,count})).sort((a,b)=>b.count-a.count)
}
export function summarize(data,now,days){
  const daily=new Map()
  for(let i=days-1;i>=0;i--){
    const date=dayOf(now-i*DAY)
    daily.set(date,{date,...bucket()})
  }
  const totals={...data.archive,visitors:Object.keys(data.people).length}
  const period=bucket()
  for(const day of Object.values(data.people)){
    if(daily.has(day)){daily.get(day).newVisitors++;period.newVisitors++}
  }
  const byPage=Object.fromEntries(pages.map(page=>[page,{page,...bucket(),online:0}]))
  const gameRows=games.map(game=>({game,clicks:0}))
  const first=new Map(),live=new Map()
  for(const r of Object.values(data.runs)){
    add(totals,r)
    if(!r.done && !r.hidden && now-r.at<90000 && (!live.has(r.visitor)||live.get(r.visitor).at<r.at))
      live.set(r.visitor,r)
    if(!daily.has(r.day))continue
    record(daily.get(r.day),r)
    record(period,r)
    record(byPage[r.page],r)
    if(!first.has(r.visitor)||first.get(r.visitor).first>r.first) first.set(r.visitor,r)
    for(const row of gameRows)if(r.actions.includes(row.game))row.clicks++
  }
  for(const r of live.values())byPage[r.page].online++
  const trend=Array.from(daily.values(),finish)
  return {
    updatedAt:now,since:data.since,totals,today:trend.at(-1),period:finish(period),trend,
    online:live.size,pages:pages.map(page=>finish(byPage[page])),games:gameRows,
    sources:rank(Array.from(first.values(),r=>r.source)).slice(0,12),
    regions:rank(Array.from(live.values(),r=>r.region)).map(({name:country,count})=>({
      country,name:country==='ZZ'?'未知地区':names.of(country)||'未知地区',count
    }))
  }
}
