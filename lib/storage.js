import { applyEvent, compact, emptyLedger } from './ledger.js'
import { setTimeout as delay } from 'node:timers/promises'

// Merge concurrent updates in one instance. Across instances, an ETag
// precondition protects the read-modify-write. Replay conflicts on fresh data.
export function makeStore({load,save,pulses,wait=0,isConflict=()=>false}){
  let queue=[], writing=false
  async function overlay(data,time){
    if(!pulses)return
    const open=Object.entries(data.runs).filter(([,r])=>!r.done && time-r.at<4*3600000)
    for(let i=0;i<open.length;i+=20){
      await Promise.all(open.slice(i,i+20).map(async ([run,r])=>{
        const last=await pulses.get(run).catch(()=>null)
        if(last && last.run===run && last.at>r.at && last.visitor===r.visitor)applyEvent(data,last)
      }))
    }
  }
  async function flush(batch){
    const now=Math.max(...batch.map(e=>e.at))
    for(let attempt=0;;attempt++){
      const {data,etag}=await load()
      compact(data,now)
      let changed=false
      for(const event of batch)if(applyEvent(data,event))changed=true
      if(!changed)return
      // Checkpoint outstanding heartbeats when another view or action is saved.
      await overlay(data,now)
      try{await save(data,etag);return}
      catch(error){
        if(attempt>=4 || (etag && !isConflict(error)))throw error
        await delay((30+Math.random()*90)*2**attempt)
      }
    }
  }
  async function drain(){
    if(writing)return
    writing=true
    while(queue.length){
      if(wait)await delay(wait)
      const batch=queue
      queue=[]
      try{
        await flush(batch.map(b=>b.event))
        for(const job of batch)job.resolve()
      }catch(err){for(const job of batch)job.reject(err)}
    }
    writing=false
  }
  return {
    async write(event){
      if(pulses && event.type==='pulse'){
        await pulses.set(event.run,event,{ttl:14400,name:'lu8ai-reading'})
        return
      }
      return new Promise((resolve,reject)=>{
        queue.push({event,resolve,reject})
        void drain()
      })
    },
    async read(time){
      const {data}=await load()
      await overlay(data,time)
      return data
    }
  }
}
