const $ = selector=>document.querySelector(selector)
const esc = value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let days=7,view=0,data=null,sequence=0,busy=false
let site='all',reports={},views=[],csv=[],auto=false,loaded=0
const sites={
  main:['鹿途 AI 主站','www','M4 19V6l8-3 8 3v13l-8 3z M12 22V9L4 6m8 3 8-3'],
  everest:['珠峰','everest','M2 19 11 4l5 9 2-3 5 9H2z M7 11l3 2 2-3 3 2'],
  frostline:['雪境前线','fps','M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4M21 13l-4 2 1 4M6 19l1-4-4-2M18 5l-1 4 4 2'],
  sunbell:['晴铃岛','sunbell','M4 17h16l-2-4v-3a6 6 0 0 0-12 0v3z M10 20q2 3 4 0M12 4V2M19 4l2 2M3 6l2-2'],
  sunbreak:['日落湾','sunbreak','M2 14h20M6 14a6 6 0 0 1 12 0M5 18h14M9 22h6M12 2v2M3 6l2 2M21 6l-2 2']
}
const ids=Object.keys(sites)
const title=id=>sites[id]?.[0]||'全站概览'
const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(sites[id]?.[2]||'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z')+'"/></svg>'
const href=id=>'/admin'+(id==='all'?'':'?site='+id)+(days===7?'':(id==='all'?'?':'&')+'days='+days)
const selected=()=>{
  const params=new URLSearchParams(location.search)
  return {target:ids.includes(params.get('site'))?params.get('site'):'all',range:[1,7,30].includes(+params.get('days'))?+params.get('days'):7}
}
const mainViews=[
  {label:'访问',keys:[['views','浏览'],['visitors','访客'],['newVisitors','新增']]},
  {label:'阅读',keys:[['reads','阅读'],['completions','读完'],['copies','复制']]},
  {label:'互动',keys:[['gameClicks','游戏'],['follows','关注意向'],['copies','复制']]}
]
const mainCsv=[['visitors','访客'],['newVisitors','新增访客'],['views','浏览量'],['reads','阅读次数'],
  ['completions','读完次数'],['copies','复制提示词'],['follows','关注意向'],['gameClicks','游戏入口点击'],['avgSeconds','平均停留秒数']]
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
  const keys=views[view].keys
  const top=Math.max(4,...rows.flatMap(r=>keys.map(([key])=>n(r[key]))))
  const unit=10**Math.floor(Math.log10(top/4)), step=Math.ceil(top/4/unit)*unit
  const max=step*4
  const x=i=>rows.length>1?100*i/(rows.length-1):50
  const y=v=>100-ratio(v,max)
  const ticks=Array.from({length:5},(_,i)=>`<span style="top:${i*25}%">${num(step*(4-i))}</span>`).join('')
  const labels=rows.map((r,i)=>rows.length>7&&i!==rows.length-1&&(i%Math.ceil(rows.length/5)!==0||i>rows.length-4)?'':`<span style="left:${x(i)}%">${esc(short(r.date))}</span>`).join('')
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

function rankHTML(rows,missing){
  const max=Math.max(1,...rows.map(r=>n(r.count)))
  return rows.length?rows.map(r=>'<div class="rank"><span>'+esc(r.name)+'</span><div><i style="width:'+ratio(r.count,max)+'%"></i></div><b>'+num(r.count)+'</b></div>').join(''):empty(missing)
}
function ranks(id,rows,missing){$(id).innerHTML=rankHTML(rows,missing)}
function mainDetail(d){
  views=mainViews
  csv=mainCsv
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
  ranks('#games',d.games.map(r=>({name:labels[r.game],count:r.clicks})).sort((a,b)=>b.count-a.count))
  $('#pages').innerHTML=[...d.pages].sort((a,b)=>b.views-a.views).map(r=>{
    const home=r.page==='home'
    const values=[labels[r.page],num(r.online),num(r.visitors),num(r.views),duration(r.avgSeconds),
      home?'—':pct(r.completions,r.reads),home?'—':num(r.copies),num(r.follows)]
    return '<tr>'+values.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'
  }).join('')
}

const helpAll='<p><b>访客合计</b>　各站在所选时段内独立去重后相加。同一人访问两个站点会计作两位访客。每日访客相加也不等于整个时段的访客数。</p>'+
  '<p><b>在线合计</b>　主站近 90 秒活跃的访客与四款游戏近 90 秒活跃的玩家相加。跨站不去重。</p>'+
  '<p><b>开局与点击</b>　游戏开局按各站记录的开局人次相加。主站入口点击仅代表点击过游戏链接，不一定实际开局。日期按北京时间划分。</p>'+
  '<p><b>刷新</b>　手动更新可读取最新数据。开启自动刷新后，页面可见时每分钟更新一次。长期开启会增加数据库用量。</p>'

const outcomeFor=(id,p)=>({main:['手记阅读',p?.reads],everest:['登顶',p?.summits],
  frostline:['获胜',p?.wins],sunbell:['通关',p?.wins],sunbreak:['竞速完赛',p?.wins]})[id]

function comparison(){
  const max=Math.max(1,...ids.map(id=>n(reports[id]?.period.visitors)))
  $('#comparison').innerHTML='<div class="row"><h2>站点表现</h2><small>访客按站内去重，跨站不去重</small></div>'+
    '<div class="site-row columns" aria-hidden="true"><span>站点</span><span>实时在线</span><span>时段访客</span><span>游戏玩家</span><span>开局人次</span><span>核心指标</span><span></span></div>'+
    ids.map(id=>{
      const d=reports[id],p=d?.period
      const outcome=outcomeFor(id,p)
      const cell=(key,value,extra='')=>'<span><small>'+key+'</small><b>'+(value==null?'—':num(value))+'</b>'+extra+'</span>'
      return '<a class="site-row '+id+'" href="'+href(id)+'" data-site="'+id+'">'+
        '<span class="site-name"><i>'+icon(id)+'</i><span><b>'+title(id)+'</b><small>'+sites[id][1]+'.lu8ai.com</small></span></span>'+
        (d?cell('在线',d.online)+cell('访客',p.visitors,'<i class="meter"><i style="width:'+ratio(p.visitors,max)+'%"></i></i>')+
          cell('玩家',p.players)+cell('开局',p.runs)+'<span class="outcome"><small>'+outcome[0]+'</small><b>'+num(outcome[1])+'</b></span>':
          '<span class="missing">暂未加载，点击重试</span>')+
        '<span class="arrow">查看 <span aria-hidden="true">→</span></span></a>'
    }).join('')
}

function overview(){
  comparison()
  const active=ids.filter(id=>reports[id])
  if(!active.length)return null
  const games=active.filter(id=>id!=='main')
  const sum=(list,fn)=>list.reduce((total,id)=>total+n(fn(reports[id])),0)
  const online=sum(active,d=>d.online)
  const partial=active.length!==ids.length
  const gameHint=games.length===4?'四款游戏':games.length+' 款游戏有数据'
  const read=reports.main?.period
  $('#summary').innerHTML=[
    metric('实时在线',num(online),partial?'仅含已加载站点':'近 90 秒活跃'),
    metric('访客合计',num(sum(active,d=>d.period.visitors)),'各站独立去重'),
    metric('游戏玩家',games.length?num(sum(games,d=>d.period.players)):'—',gameHint),
    metric('游戏开局人次',games.length?num(sum(games,d=>d.period.runs)):'—',gameHint),
    metric('主站游戏点击',read?num(read.gameClicks):'—','来自主站首页')
  ].join('')
  const dates=new Map(),places=new Map()
  for(const id of active){
    for(const row of reports[id].trend){
      if(!dates.has(row.date))dates.set(row.date,{date:row.date,visitors:0,players:0,runs:0})
      const point=dates.get(row.date)
      for(const field of ['visitors','players','runs'])point[field]+=n(row[field])
    }
    for(const region of reports[id].regions){
      if(!places.has(region.country))places.set(region.country,{...region,count:0})
      places.get(region.country).count+=n(region.count)
    }
  }
  views=[{label:'合计',keys:[['visitors','访客'],...(games.length?[['players','玩家'],['runs','开局']]:[])]}]
  csv=[]
  return {online,trend:[...dates.values()].sort((a,b)=>a.date.localeCompare(b.date)),
    regions:[...places.values()].sort((a,b)=>b.count-a.count)}
}

function render(){
  const all=site==='all',main=site==='main'
  $('#entry').hidden=true
  $('#dashboard').hidden=$('#logout').hidden=false
  document.body.classList.add('inside')
  $('#sites').innerHTML=['all',...ids].map(id=>'<a class="'+id+'" href="'+href(id)+'" data-site="'+id+'"'+
    (site===id?' aria-current="page"':'')+'>'+icon(id)+title(id)+'</a>').join('')
  $('#title').textContent=title(site)
  document.title=title(site)+' · 鹿途 AI 数据看板'
  $('#page-panel').hidden=$('#games-panel').hidden=$('#main-help').hidden=!main
  $('#source-panel').hidden=all
  $('#period').hidden=all
  $('#comparison').hidden=!all
  $('#panels').replaceChildren()
  $('#other-help').innerHTML=all?helpAll:''
  $('.coverage').hidden=!coverageStart
  $('#summary').replaceChildren()
  $('#warning').hidden=true
  const missing=(all?ids:[site]).filter(id=>!reports[id])
  data=all?overview():reports[site]
  if(missing.length){
    $('#warning').hidden=false
    $('#warning').textContent=missing.map(title).join('、')+' 暂时无法读取。'+(data?'下方合计仅含其余站点。':'请稍后点击刷新重试。')
  }
  $('#summary').hidden=$('#details').hidden=!data
  $('#export').disabled=!data?.trend.length
  $('#scope').hidden=!data
  $('#since').textContent=all?'已加载 '+(ids.length-missing.length)+' / 5 个站点':
    !data?'':data.since?'自 '+dateFmt.format(data.since)+' 开始统计':'等待首次访问'
  $('#stamp').textContent=data?timeFmt.format(all?loaded:data.updatedAt)+' 更新':'未能更新'
  document.querySelectorAll('[data-days]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.days===days)))
  if(!data)return
  if(main)mainDetail(data)
  if(!all&&!main){
    const game=gameDetail(site,data)
    views=game.views
    csv=game.csv
    for(const key of ['summary','period','panels'])$('#'+key).innerHTML=game[key]
    $('#other-help').innerHTML=game.help
  }
  if(!all)ranks('#sources',data.sources,'首次访问后显示来源')
  $('#views').hidden=views.length===1
  if(!views[view])view=0
  $('#views').innerHTML=views.map(({label},i)=>'<button data-view="'+i+'" aria-pressed="'+(i===view)+'">'+esc(label)+'</button>').join('')
  graph()
  if(world)worldMap(data.regions)
  else loadMap()
  $('#region-count').textContent=num(data.online)+' 人在线'
  ranks('#regions',data.regions,'当前没有在线访客')
}

function autoRefresh(enabled){
  auto=enabled
  $('#autoplay').setAttribute('aria-pressed',String(auto))
  $('#autoplay').textContent=auto?'每分钟刷新 · 已开':'自动刷新已关'
}

function lock(message='',unavailable=false) {
  data=null
  reports={}
  loaded=0
  view=0
  autoRefresh(false)
  $('#dashboard').hidden=$('#logout').hidden=true
  document.title='全站数据看板 · 鹿途 AI'
  document.body.classList.remove('inside')
  if($('#help').open)$('#help').close()
  $('#entry').hidden=false
  $('#signin').hidden=unavailable
  $('#retry').hidden=!unavailable
  $('#message').textContent=message
  $('#password').value=''
  reveal(false)
  for(const key of ['summary','period','graph','pages','games','region-count','sources','regions','world','since','stamp','panels','comparison','warning','other-help'])$('#'+key).replaceChildren()
}

function show(target,range,push){
  if(site!==target)view=0
  site=target
  days=range
  render()
  if(push&&location.pathname+location.search!==href(site))history.pushState(null,'',href(site))
}

let abort
async function request({action,username,password,target=site,range=days,push=false}={}) {
  const id=++sequence
  abort?.abort()
  abort=new AbortController()
  busy=true
  $('#dashboard').setAttribute('aria-busy','true')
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
    const response=await fetch('/api/stats?site='+target+'&days='+range,{cache:'no-store',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(18000)])})
    const result=await response.json().catch(()=>null)
    if(id!==sequence)return
    if(response.status===401){lock(action==='login'?'登录已过期，请重新登录。':'');return}
    if(!response.ok||!result?.reports)throw new Error(result?.error||'统计服务暂不可用，请稍后重试。')
    const fresh=result.reports
    for(const d of Object.values(fresh)){
      if(!d)continue
      if(coverageStart)d.trend=d.trend.filter(row=>row.date>=coverageStart)
      for(const r of d.regions)r.country??=r.code
    }
    reports=fresh
    loaded=result.updatedAt
    show(target,range,push)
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
      $('#dashboard').setAttribute('aria-busy','false')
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
function navigate(target,range,push=true){
  const cached=target==='all'?ids.every(id=>reports[id]):reports[target]
  if(!busy && cached && days===range && Date.now()-loaded<60000)show(target,range,push)
  else request({target,range,push})
}
$('#dashboard').addEventListener('click',e=>{
  const link=e.target.closest('a[data-site]')
  if(!link||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  navigate(link.dataset.site,days)
  window.scrollTo(0,0)
})
document.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>navigate(site,+b.dataset.days))
$('#views').onclick=e=>{
  if(!e.target.matches('[data-view]'))return
  view=+e.target.dataset.view
  for(const el of $('#views').children)el.setAttribute('aria-pressed',String(view===+el.dataset.view))
  graph()
}
$('#export').onclick=()=>{
  if(!data?.trend.length)return
  const lines=[]
  if(site==='all'){
    lines.push('站点,统计范围,当前在线,访客,主站浏览量,主站阅读,主站游戏点击,游戏玩家,游戏开局人次,核心指标,次数,状态')
    for(const id of ids){
      const d=reports[id],p=d?.period
      const range=days===1?'今日':'近'+days+'天'
      const [label,value]=outcomeFor(id,p)
      const metrics=[d?.online,p?.visitors,p?.views,p?.reads,p?.gameClicks,p?.players,p?.runs]
      lines.push([title(id),range,...metrics.map(v=>Number.isFinite(v)?v:''),label,Number.isFinite(value)?value:'',d?'正常':'暂不可用'].join(','))
    }
  }else{
    lines.push(['日期',...csv.map(([,label])=>label)].join(','))
    for(const r of data.trend)lines.push([/^\d{4}-\d\d-\d\d$/.test(r.date)?r.date:'',...csv.map(([k])=>Number.isFinite(r[k])?r[k]:'')].join(','))
  }
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  link.download=title(site)+'-'+days+'天-'+dateFmt.format(loaded).replaceAll('/','-')+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
$('#autoplay').onclick=()=>autoRefresh(!auto)
function refresh(){if(auto&&data&&!document.hidden&&!busy&&!$('#help').open)request()}
setInterval(refresh,60000)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('popstate',()=>{
  const {target,range}=selected()
  if($('#dashboard').hidden){site=target;days=range;return}
  navigate(target,range,false)
})
window.addEventListener('pageshow',e=>{if(e.persisted){lock('正在验证访问权限…',true);request(selected())}})
;({target:site,range:days}=selected())
request()
