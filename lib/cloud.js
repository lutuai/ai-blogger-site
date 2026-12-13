import { getCache } from '@vercel/functions'
import { createStatsHandler } from './http.js'
import { createHmac } from 'node:crypto'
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
// Preserve existing signed sessions. This key is no longer used for storage.
const signingKey=process.env.BLOB_READ_WRITE_TOKEN
const secret=signingKey && createHmac('sha256',signingKey)
  .update('lu8ai-admin/session-signing/v1').digest()
const handler=createStatsHandler({store,secret})
export default function cloud(req,res){
  if(!['www.lu8ai.com','lu8ai.com'].includes(req.headers.host)){
    res.setHeader('Cache-Control','private, no-store')
    res.statusCode=404
    return res.end()
  }
  return handler(req,res)
}
