const $ = selector=>document.querySelector(selector)
const esc = value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let days=7,view='users',data=null,sequence=0,busy=false
const clock=s=>s<60?s+' 秒':Math.floor(s/60)+' 分 '+s%60+' 秒'
const labels={home:'主站首页',coze:'用 Coze 写软件说明',storyboard:'用 Gemini 画九格分镜',agents:'让三个助手合写一篇稿',
  sunbell:'晴铃岛',everest:'珠峰极限攀登',fps:'雪境前线',sunbreak:'日落湾'}
const dateFmt = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
const timeFmt = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
const n = v=>Number.isFinite(+v)?Math.max(0,+v):0
const num = v=>n(v).toLocaleString('zh-CN')
const ratio = (a,b)=>n(b)?Math.min(100,n(a)/n(b)*100):0
const pct = (a,b)=>n(b)?Number(ratio(a,b).toFixed(1))+'%':'—'
const empty = text=>`<p class="empty">${text}</p>`
const metric = (title,value,hint='')=>`<div class="metric"><span>${title}</span><strong>${value}</strong>${hint?`<small>${hint}</small>`:''}</div>`
const duration = seconds=>n(seconds)>0?clock(Math.round(seconds)):'—'
const short = day=>String(day).slice(5,10).replace('-','/')
const coverageStart=['www.lu8ai.com','lu8ai.com'].includes(location.hostname)?'2026-12-13':null

function graph() {
  const rows=data.trend
  const keys={
    users:[['views','浏览'],['visitors','访客'],['newVisitors','新增']],
    reads:[['reads','阅读'],['completions','读完'],['copies','复制']],
    actions:[['gameClicks','游戏'],['follows','关注意向'],['copies','复制']]
  }[view]
  const top=Math.max(4,...rows.flatMap(r=>keys.map(([key])=>n(r[key]))))
  const unit=10**Math.floor(Math.log10(top/4)), step=Math.ceil(top/4/unit)*unit
  const max=step*4
  const x=i=>rows.length>1?100*i/(rows.length-1):50
  const y=v=>100-ratio(v,max)
  const ticks=Array.from({length:5},(_,i)=>`<span style="top:${i*25}%">${num(step*(4-i))}</span>`).join('')
  const labels=rows.map((r,i)=>rows.length>7&&i%7!==0&&i!==rows.length-1||rows.length>7&&i===rows.length-2?'':`<span style="left:${x(i)}%">${esc(short(r.date))}</span>`).join('')
  const lines=keys.map(([key],k)=>{
    const coords=rows.map((r,i)=>`${x(i)},${y(r[key])}`).join(' ')
    const dots=rows.map((r,i)=>`<b style="left:${x(i)}%;top:${y(r[key])}%"></b>`).join('')
    return `<div class="series s${k}">${rows.length>1?`<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${coords}" fill="none" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
    </svg>`:''}${dots}</div>`
  }).join('')
  const target=$('#graph')
  if(!rows.length){target.innerHTML=empty('暂无每日记录');return}
  target.innerHTML=`<div class="legend" aria-live="polite"></div>
    <div class="plot" tabindex="0" role="slider" aria-label="用左右方向键查看每日数据" aria-valuemin="1" aria-valuemax="${rows.length}">
      <div class="ticks">${ticks}</div>${lines}<div class="cursor"></div><div class="dates">${labels}</div>
    </div>`
  const plot=target.querySelector('.plot')
  let current=-1
  function inspect(i) {
    i=Math.max(0,Math.min(i,rows.length-1))
    if(i===current)return
    current=i
    const r=rows[i]
    $('.cursor').style.left=x(i)+'%'
    const legend=$('.legend')
    legend.innerHTML=`<time>${esc(short(r.date))}</time>`+keys.map(([key,title],k)=>`<span class="s${k}">${title} <b>${num(r[key])}</b></span>`).join('')
    plot.setAttribute('aria-valuenow',i+1)
    plot.setAttribute('aria-valuetext',legend.textContent)
  }
  plot.onpointermove=plot.onpointerdown=e=>{
    const box=plot.getBoundingClientRect()
    inspect(Math.round((e.clientX-box.left)*(rows.length-1)/box.width))
  }
  plot.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      inspect(current+(e.key==='ArrowLeft'?-1:1))
    }
  }
  inspect(rows.length-1)
}

// Public-domain Natural Earth outlines, with fixed country label points.
// No precise visitor coordinates are requested or sent to map providers.
let world
async function loadMap(){
  try{
    const response=await fetch('/admin-assets/world.json')
    if(!response.ok)return
    world=await response.json()
    if(data)worldMap(data.regions)
  }catch{ /* The accessible ranking works without a map. */ }
}
function worldMap(regions) {
  if(!world)return
  const {coast,places}=world
  const located=regions.filter(r=>/^[A-Z]{2}$/.test(r.country)&&places[r.country]&&n(r.count)>0)
    .sort((a,b)=>n(b.count)-n(a.count))
  const dots=located.map(row=>{
    const [x,y]=places[row.country]
    const radius=5+8*Math.sqrt(n(row.count)/n(located[0].count))
    return `<g transform="translate(${x} ${y})"><title>${esc(row.name)} · ${num(row.count)} 人</title>
      <circle r="${radius+6}" opacity=".21"/><circle r="${radius}" stroke="#eff6ff" stroke-width="1.6"/></g>`
  }).join('')
  $('#world').innerHTML=`<svg viewBox="-8 -4 736 368" aria-hidden="true">
    <defs><pattern id="gridlines" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M60 0H0V60" stroke="#74a88c" stroke-opacity=".2" fill="none"/></pattern></defs>
    <rect width="720" height="360" fill="url(#gridlines)"/>
    <path d="${coast}" fill="#b4d7c8" fill-rule="evenodd"/>
    <path d="M0 180H720" stroke="#86b9a2" stroke-opacity=".35" stroke-dasharray="7 6"/>
    ${dots}</svg>`
}

function ranks(id,rows,missing){
  const max=Math.max(1,...rows.map(r=>n(r.count)))
  $(id).innerHTML=rows.length?rows.map(r=>'<div class="rank"><span>'+esc(r.name)+'</span><div><i style="width:'+ratio(r.count,max)+'%"></i></div><b>'+num(r.count)+'</b></div>').join(''):empty(missing)
}
function render(d) {
  const {totals:t,today:a,period:p}=d
  $('#summary').innerHTML=[
    metric('实时在线',num(d.online),'近 90 秒活跃'),
    metric('今日访客',num(a.visitors),'新增 '+num(a.newVisitors)+' 人'),
    metric('今日浏览量',num(a.views),'手记阅读 '+num(a.reads)+' 次'),
    metric('累计访客',num(t.visitors),'累计浏览 '+num(t.views)+' 次'),
    metric('累计阅读',num(t.reads),'读完 '+num(t.completions)+' 次')
  ].join('')
  $('#period').innerHTML=[
    metric('访客数',num(p.visitors)),metric('浏览量',num(p.views)),
    metric('平均停留',duration(p.avgSeconds)),metric('手记读完率',pct(p.completions,p.reads)),
    metric('复制提示词',num(p.copies)),metric('关注意向',num(p.follows)),metric('游戏入口点击',num(p.gameClicks))
  ].join('')
  graph()
  if(world)worldMap(d.regions)
  else loadMap()
  $('#region-count').textContent=num(d.online)+' 人在线'
  ranks('#regions',d.regions,'当前没有在线访客')
  ranks('#sources',d.sources,'首次访问后显示来源')
  ranks('#games',d.games.map(r=>({name:labels[r.game],count:r.clicks})).sort((a,b)=>b.count-a.count))
  $('#pages').innerHTML=[...d.pages].sort((a,b)=>b.views-a.views).map(r=>{
    const home=r.page==='home'
    const values=[labels[r.page],num(r.online),num(r.visitors),num(r.views),duration(r.avgSeconds),
      home?'—':pct(r.completions,r.reads),home?'—':num(r.copies),num(r.follows)]
    return '<tr>'+values.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'
  }).join('')
  $('#since').textContent=d.since?'自 '+dateFmt.format(d.since)+' 开始统计':'等待首次访问'
  $('#stamp').textContent=timeFmt.format(d.updatedAt)+' 更新'
  $('#warning').hidden=true
  $('#entry').hidden=true
  $('#dashboard').hidden=$('#logout').hidden=false
  document.body.classList.add('inside')
  document.querySelectorAll('[data-days]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.days===days)))
}

function lock(message='',unavailable=false) {
  data=null
  $('#dashboard').hidden=$('#logout').hidden=true
  document.body.classList.remove('inside')
  if($('#help').open)$('#help').close()
  $('#entry').hidden=false
  $('#signin').hidden=unavailable
  $('#retry').hidden=!unavailable
  $('#message').textContent=message
  $('#password').value=''
  reveal(false)
  for(const key of ['summary','period','graph','pages','games','region-count','sources','regions','world','since','stamp'])$('#'+key).replaceChildren()
}

async function request({action,username,password,days:range=days}={}) {
  const id=++sequence
  busy=true
  $('#refresh').disabled=$('#signin button[type=submit]').disabled=$('#retry').disabled=true
  if(action==='login')$('#message').textContent='正在验证…'
  try {
    if(action){
      const response=await fetch('/api/stats',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,username,password}),cache:'no-store',signal:AbortSignal.timeout(15000)})
      if(id!==sequence)return
      if(!response.ok)throw new Error((await response.json().catch(()=>null))?.error||'操作失败，请重试。')
      $('#username').value=''
      if(action==='logout'){lock();return}
      $('#password').value=''
    }
    const response=await fetch('/api/stats?days='+range,{cache:'no-store',signal:AbortSignal.timeout(18000)})
    const result=await response.json().catch(()=>null)
    if(id!==sequence)return
    if(response.status===401){lock(action==='login'?'登录已过期，请重新登录。':'');return}
    if(!response.ok||!result)throw new Error(result?.error||'统计服务暂不可用，请稍后重试。')
    // The server emits Beijing YYYY-MM-DD. Pre-migration placeholders are not measured zeroes.
    if(coverageStart)result.trend=result.trend.filter(row=>row.date>=coverageStart)
    $('.coverage').hidden=!coverageStart
    $('#export').disabled=!result.trend.length
    days=range
    data=result
    render(result)
  } catch(error) {
    if(id!==sequence)return
    const message=error.name==='Error'?error.message:'未能连接统计服务，请检查网络后重试。'
    if(!$('#dashboard').hidden){
      $('#warning').hidden=false
      $('#warning').textContent=action==='logout'?'退出失败，请检查连接后重试。':message+' 当前保留上次数据。'
    } else lock(message,action!=='login')
  } finally {
    if(id===sequence){
      busy=false
      $('#refresh').disabled=$('#signin button[type=submit]').disabled=$('#retry').disabled=false
    }
  }
}

function reveal(show) {
  $('#password').type=show?'text':'password'
  $('#slash').style.display=show?'block':'none'
  $('#reveal').setAttribute('aria-label',show?'隐藏密码':'显示密码')
}
$('#signin').onsubmit=e=>{
  e.preventDefault()
  if(!busy)request({action:'login',username:$('#username').value,password:$('#password').value})
}
$('#logout').onclick=()=>request({action:'logout'})
$('#reveal').onclick=()=>reveal($('#password').type==='password')
$('#help').onclick=e=>{if(e.target===$('#help'))$('#help').close()}
$('#refresh').onclick=$('#retry').onclick=()=>request()
$('#scope').onclick=()=>$('#help').showModal()
$('#dismiss').onclick=()=>$('#help').close()
document.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>request({days:+b.dataset.days}))
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
  view=b.dataset.view
  document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',String(view===el.dataset.view)))
  graph()
})
$('#export').onclick=()=>{
  if(!data?.trend.length)return
  const keys=['visitors','newVisitors','views','reads','completions','copies','follows','gameClicks','avgSeconds']
  const lines=['日期,访客,新增访客,浏览量,阅读次数,读完次数,复制提示词,关注意向,游戏入口点击,平均停留秒数',
    ...data.trend.map(r=>[/^\d{4}-\d\d-\d\d$/.test(r.date)?r.date:'',...keys.map(k=>n(r[k]))].join(','))]
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  link.download='鹿途主站统计-'+data.trend.length+'天-'+dateFmt.format(data.updatedAt).replaceAll('/','-')+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
function refresh(){if(data&&!document.hidden&&!busy&&!$('#help').open)request()}
setInterval(refresh,60000)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('pageshow',e=>{if(e.persisted){lock('正在验证访问权限…',true);request()}})
request()
