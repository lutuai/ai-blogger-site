// Local preview fixtures only. No game repository or production connection is needed.
import {parseEvent} from '../lib/ledger.js'

const DAY=86400000
const date=ms=>new Date(ms+8*3600000).toISOString().slice(0,10)
const sources=['直接访问','www.lu8ai.com','mp.weixin.qq.com','www.bing.com']
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const offsets={everest:20,frostline:5,sunbell:12,sunbreak:27}

export async function seedMain(store,time){
  const pages=['home','coze','home','storyboard','agents']
  for(let d=29;d>=0;d--){
    const visitors=15+(d*13+8)%17
    for(let i=0;i<visitors+9;i++){
      const person=i%visitors, page=pages[(i+d)%pages.length]
      const live=d===0 && i<3
      const actions=page==='home' ? [['everest'],['fps'],['sunbell'],['sunbreak'],[],[]][(i+d)%6]
        : i%4===0 ? ['copy'] : i%7===0 ? ['follow'] : []
      const event=parseEvent({
        visitor:id(person<5?person:100*(d+1)+person),run:id(d*100+i),page,
        type:live?'start':'end',seconds:12+(i*43+d)%180,progress:Math.min(100,38+(i*19+d)%90),
        source:['','mp.weixin.qq.com','www.bing.com','www.google.com'][person%4],actions
      },['CN','SG','US'][person%3],time-d*DAY)
      await store.write(event)
    }
  }
}

// Five players and three other visitors return daily. All others are new.
function daily(site,time,d){
  const dateString=date(time-d*DAY)
  const n=(d*17+d*d+offsets[site])%29
  const players=26+n, runs=players+13+n%9, wins=8+Math.floor(n/3)
  const row={date:dateString,visitors:players+17+n%7,players,newPlayers:d===29?players:players-5,runs}
  if(site==='everest')return {...row,summits:wins}
  if(site==='frostline'){
    const completed=runs-8, wins=Math.round(completed*.55), draws=1+n%3
    return {...row,kills:runs*7+n,deaths:runs*5+n,assists:runs*3,wins,draws,
      losses:completed-wins-draws,completed,teamRuns:Math.floor(runs*.35),avgSeconds:281+n*3}
  }
  if(site==='sunbell')return {...row,wins,seconds:runs*(134+n),coins:runs*26+n,gems:runs+n,
    falls:runs*2+n,stomps:runs+n}
  if(site==='sunbreak')return {...row,seconds:runs*(271+n),avgSeconds:271+n,metres:runs*3250+n*23,
    coins:runs*5+n,starts:runs-6,wins,jobs:8+n%7}
  throw new RangeError('未知预览站点')
}

function aggregate(rows){
  const result={}
  for(const {date,avgSeconds,...row} of rows){
    for(const [key,value] of Object.entries(row))result[key]=(result[key]||0)+value
  }
  result.visitors-=8*(rows.length-1)
  result.players-=5*(rows.length-1)
  if('avgSeconds' in rows[0])
    result.avgSeconds=Math.round(rows.reduce((sum,r)=>sum+r.runs*r.avgSeconds,0)/result.runs)
  return result
}

// Integer shares that always add up to the supplied total.
function shares(total,weights){
  let used=0
  return weights.map((w,i)=>{
    const count=i===weights.length-1?total-used:Math.floor(w*total/100)
    used+=count
    return count
  })
}

export async function previewGame(site,days,time){
  const rows=Array.from({length:30},(_,i)=>daily(site,time,29-i))
  const trend=rows.slice(-days), period=aggregate(trend), all=aggregate(rows)
  const {runs,players,visitors}=period
  const online=4+offsets[site]%5, totals={visitors:all.visitors,players:all.players,runs:all.runs}
  const counts=shares(visitors,[47,28,16,9])
  const report={updatedAt:time,since:time-29*DAY,online,totals,period,trend,today:trend.at(-1),
    sources:sources.map((name,i)=>({name,count:counts[i]})),
    regions:[['CN','中国',online-2],['SG','新加坡',1],['JP','日本',1]].map(([code,name,count])=>
      ({[site==='sunbell'?'code':'country']:code,name,count}))}
  const leaders=make=>Array.from({length:5},(_,i)=>make(i,trend.at(-1-i%days).date))
  if(site==='everest'||site==='sunbell'){
    const climb=site==='everest', win=climb?'summits':'wins', people=climb?'summiters':'winners'
    const names=climb?['珠峰大本营','昆布冰川','沉默谷','洛子壁','南坳 · 死亡地带','希拉里台阶','珠峰顶峰']
      :['风车草甸','月下水道','云顶钟楼','敲响金铃']
    const losses=shares(runs-period[win]-online,climb?[13,26,18,19,14,10]:[44,32,24])
    let reached=runs
    report[climb?'stages':'progress']=names.map((name,i)=>{
      const lost=losses[i]||0, row={name,reached,[climb?'lost':'stopped']:lost}
      reached-=lost+(i===0?online:0)
      return row
    })
    totals[win]=all[win]
    totals[people]=all[win]-rows.length
    period[people]=period[win]-days
    if(climb){
      Object.assign(period,{multiRuns:Math.floor(runs*.4),teamRuns:Math.floor(runs*.3),avgSeconds:236})
      report.leaders=leaders((i,date)=>({alias:'登山者 A031'+i,seconds:149+i*17,mode:i%2?'multi':'solo',date}))
    }else{
      Object.assign(period,{touch:Math.round(runs*.57),allGems:Math.floor(runs*.12),avg:Math.round(period.seconds/runs)})
      report.leaders=leaders((i,date)=>({name:'旅人 B620'+i,coins:55+i*6,gems:3-i%2,seconds:93+i*13,date}))
    }
  }else if(site==='frostline'){
    Object.assign(totals,{kills:all.kills,wins:all.wins})
    const [quick,create,join]=shares(runs,[62,22,16]), [easy,normal,hard]=shares(runs,[25,52,23])
    report.modes={quick,create,join}
    report.difficulties={easy,normal,hard}
    report.leaders=leaders((i,date)=>({alias:'玩家 C1520'+i,kills:22-i,deaths:4+i,assists:6+i,
      seconds:367+i*14,mode:['quick','create','join'][i%3],date}))
  }else{
    for(const key of ['seconds','metres','coins','starts','wins','jobs'])totals[key]=all[key]
    period.speed=187
    report.walking=2
    const split=shares(players,[64,36])
    report.devices=['键鼠','触屏'].map((name,i)=>({name,count:split[i]}))
    const weights=[33,27,22,18]
    const starts=[...shares(period.starts,weights),...shares(period.jobs*2,[55,45])]
    const wins=[...shares(period.wins,weights),...shares(period.jobs,[55,45])]
    report.missions=['海滨冲刺','棕榈大道','穿越市中心','环岛大赛','栈桥快递','公园特送'].map((name,i)=>
      ({name,kind:i<4?'竞速':'委托',starts:starts[i],wins:wins[i],best:2713+757*i}))
  }
  return report
}
