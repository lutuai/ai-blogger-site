import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { applyEvent, compact, emptyLedger, parseEvent, summarize } from './ledger.js'
import { readGame, reportsFor, sites } from './hub.js'

const SESSION_MS=12*3600000
const equal=(a,b)=>a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b))
const sha=value=>createHash('sha256').update(value).digest('hex')

export function memoryStore(){
  const data=emptyLedger()
  return {
    async write(event){ compact(data,event.at); applyEvent(data,event) },
    async read(){ return data }
  }
}

async function readJson(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return null
  if(Number(req.headers['content-length'])>1200)return null
  // Vercel may already have parsed the body. Node's built-in HTTP server has not.
  if(req.body!==undefined){
    const body=typeof req.body==='string'?req.body:JSON.stringify(req.body)
    return body.length<=1200?JSON.parse(body):null
  }
  let body=''
  for await(const chunk of req){
    body+=chunk
    if(body.length>1200)return null
  }
  return JSON.parse(body)
}

function sameSite(req,visit,secure){
  const site=req.headers['sec-fetch-site']
  if(site && site!=='same-origin' && site!=='none')return false
  const origin=req.headers.origin
  // Browsers may redact Origin on a same-origin, no-referrer telemetry POST.
  if(!origin || (visit && origin==='null' && site==='same-origin'))return true
  try{
    const src=new URL(origin)
    return src.host===req.headers.host && (!secure || src.protocol==='https:')
  }catch{return false}
}

export function createStatsHandler({store,secret,verify,now=Date.now,secure=true,game=readGame}){
  const configured=typeof verify==='function' && Buffer.isBuffer(secret) && secret.length>=32
  const cookieName=secure?'__Host-luadmin':'luadmin'
  const sign=value=>createHmac('sha256',secret).update('lu8ai-session-v2:'+value).digest('hex')
  function cookie(res,time){
    let value=''
    if(time!==null){
      const payload=(time+SESSION_MS)+'.'+randomBytes(12).toString('hex')
      value=payload+'.'+sign(payload)
    }
    res.setHeader('Set-Cookie',cookieName+'='+value+'; Path=/; Max-Age='+(value?SESSION_MS/1000:0)+
      '; HttpOnly; SameSite=Strict'+(secure?'; Secure':''))
  }
  function authenticated(req,time){
    const token=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)
    if(!/^\d{10,16}\.[\da-f]{24}\.[\da-f]{64}$/.test(token||''))return false
    const [expiry,nonce,mac]=token.split('.')
    return time<Number(expiry) && equal(mac,sign(expiry+'.'+nonce))
  }
  // Short-lived, per-instance limits. Never put addresses in the analytics store.
  const limits=new Map()
  function limited(req,type,time,max){
    const address=(secure && req.headers['x-vercel-forwarded-for'])||req.socket?.remoteAddress||'local'
    const key=sha(type+address)
    let value=limits.get(key)
    if(!value || time>=value.until){
      if(limits.size>=4096)limits.delete(limits.keys().next().value)
      limits.set(key,value={count:0,until:time+60000})
    }
    return ++value.count>max
  }
  return async function handler(req,res){
    const url=new URL(req.url,'http://localhost')
    const visit=url.pathname==='/api/visit'
    const time=now()
    res.setHeader('Cache-Control','private, no-store, max-age=0')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Robots-Tag','noindex')
    res.setHeader('Vercel-CDN-Cache-Control','no-store')
    function send(code,payload){
      res.statusCode=code
      if(code!==204)res.setHeader('Content-Type','application/json; charset=utf-8')
      res.end(code===204?undefined:JSON.stringify(typeof payload==='string'?{error:payload}:payload))
    }
    if(!visit && url.pathname!=='/api/stats')return send(404,'未找到服务')
    if(!sameSite(req,visit,secure))return send(403,'请从本站访问')
    if(!store && visit)return send(503,'统计服务尚未配置')
    if(!visit && !configured)return send(503,'后台登录尚未配置')
    try{
      if(!visit && req.method==='GET'){
        if(!authenticated(req,time))return send(401,'请先登录')
        const days=Number(url.searchParams.get('days')||7)
        if(![1,7,30].includes(days))return send(400,'时间范围无效')
        const readMain=async()=>summarize(await store.read(time),time,days)
        const site=url.searchParams.get('site')
        if(site===null)return store?send(200,await readMain()):send(503,'统计服务尚未配置')
        if((site!=='all' && !sites.includes(site)) || url.searchParams.getAll('site').length!==1 ||
          url.searchParams.getAll('days').length>1)return send(400,'站点或日期无效')
        if(limited(req,'reports',time,45))return send(429,'刷新过于频繁，请稍后再试')
        return send(200,await reportsFor(site,days,time,readMain,game))
      }
      if(req.method!=='POST')return send(405,'不支持此请求')
      const body=await readJson(req).catch(()=>null)
      if(!body)return send(400,'数据格式错误')
      if(visit){
        const event=parseEvent(body,req.headers['x-vercel-ip-country']||req.headers['cf-ipcountry'],time)
        if(!event)return send(400,'记录无效')
        if(limited(req,'visit',time,120) ||
           (event.type!=='pulse' && limited(req,'write',time,40)))return send(429,'请稍后再试')
        await store.write(event)
        return send(204)
      }
      if(body.action==='logout'){cookie(res,null);return send(200,{ok:true})}
      if(body.action!=='login')return send(400,'请求无效')
      if(limited(req,'login',time,6))return send(429,'尝试过于频繁，请稍后重试')
      const {username,password}=body
      if(typeof username!=='string' || !username.trim() || username.length>128 ||
         typeof password!=='string' || !password || password.length>256 ||
         !await verify(username,password))return send(401,'用户名或密码不正确')
      cookie(res,time)
      return send(200,{ok:true})
    }catch(err){
      console.error('Site stats unavailable:',err?.name)
      if(!visit && req.method==='POST')return send(503,'暂时无法验证登录信息，请稍后再试')
      send(503,'暂时无法读写统计数据，请稍后重试')
    }
  }
}
