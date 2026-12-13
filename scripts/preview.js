// Local only. The preview uses an ephemeral standalone password and memory store.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {randomBytes} from 'node:crypto'
import {createStatsHandler,memoryStore} from '../lib/http.js'
import {previewGame,seedMain} from './preview-games.js'
import './build.js'

const password=process.env.PREVIEW_PASSWORD
if(!password)throw new Error('Set PREVIEW_PASSWORD in the local preview process')
const store=memoryStore()
if(process.env.PREVIEW_EXAMPLES==='1')await seedMain(store,Date.now())
const handler=createStatsHandler({store,secret:randomBytes(32),secure:false,
  game:async (...args)=>{
    if(process.env.PREVIEW_EXAMPLES!=='1' || process.env.PREVIEW_OFFLINE===args[0])throw Error('Preview only')
    return previewGame(...args)
  },
  verify:async (username,input)=>username==='admin' && input===password})
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.json':'application/json'}
const {headers}=JSON.parse(await readFile('vercel.json','utf8'))
createServer(async(req,res)=>{
  let path=new URL(req.url,'http://localhost').pathname
  if(path.startsWith('/api/'))return handler(req,res)
  if(path==='/')path='/index'
  if(!extname(path))path+='.html'
  if(path==='/admin.html')for(const {key,value} of headers[0].headers)res.setHeader(key,value)
  try{
    const file=await readFile('dist'+path)
    res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream')
    res.end(file)
  }catch{res.writeHead(404).end()}
}).listen(48129,'127.0.0.1',()=>console.log('Local preview listening'))
