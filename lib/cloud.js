import { getCache } from '@vercel/functions'
import { createStatsHandler } from './http.js'
import { adminAuth } from './admin-auth.js'
import { emptyLedger } from './ledger.js'
import { makeStore } from './storage.js'
import { createLedger } from './neon-ledger.js'

const store=process.env.ANALYTICS_DATABASE_URL && makeStore({
  ...createLedger({site:'main',empty:emptyLedger}),
  wait:160,
  pulses:{
    get:key=>getCache({namespace:'lu8ai-heartbeats-v1'}).get(key),
    set:(key,value,options)=>getCache({namespace:'lu8ai-heartbeats-v1'}).set(key,value,options)
  }
})
const handler=createStatsHandler({store,...adminAuth()})
export default function cloud(req,res){
  if(!['www.lu8ai.com','lu8ai.com'].includes(req.headers.host)){
    res.setHeader('Cache-Control','private, no-store')
    res.statusCode=404
    return res.end()
  }
  return handler(req,res)
}
