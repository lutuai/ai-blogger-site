import { BlobPreconditionFailedError, get, put } from '@vercel/blob'
import { getCache } from '@vercel/functions'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createStatsHandler } from './http.js'
import { createHmac } from 'node:crypto'
import { emptyLedger } from './ledger.js'
import { makeStore } from './storage.js'

const file='stats/lu8ai-v1.json.gz'
const store=process.env.BLOB_READ_WRITE_TOKEN && makeStore({
  wait:160,
  isConflict:error=>error instanceof BlobPreconditionFailedError,
  pulses:{
    get:key=>getCache({namespace:'lu8ai-heartbeats-v1'}).get(key),
    set:(key,value,options)=>getCache({namespace:'lu8ai-heartbeats-v1'}).set(key,value,options)
  },
  async load(){
    const blob=await get(file,{access:'private',useCache:false})
    if(!blob)return {data:emptyLedger()}
    const bytes=await new Response(blob.stream).arrayBuffer()
    const data=JSON.parse(gunzipSync(new Uint8Array(bytes)).toString())
    if(data.version!==1 || !blob.blob.etag)throw new Error('Unsupported ledger')
    return {data,etag:blob.blob.etag}
  },
  async save(data,etag){
    await put(file,gzipSync(JSON.stringify(data)),{
      access:'private',contentType:'application/octet-stream',addRandomSuffix:false,
      ...(etag?{ifMatch:etag,allowOverwrite:true}:{allowOverwrite:false})
    })
  }
})
// Domain separation keeps session keys distinct from storage credentials.
const secret=store && createHmac('sha256',process.env.BLOB_READ_WRITE_TOKEN)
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
