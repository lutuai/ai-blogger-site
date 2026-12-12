// First-party analytics only. Neither the admin nor local file previews load it.
(() => {
  const page = ({'/':'home','/index':'home','/notes/coze':'coze','/notes/storyboard':'storyboard',
    '/notes/agents':'agents'})[location.pathname.replace(/\.html$/, '')]
  if (!page || !/^https?:$/.test(location.protocol) || !crypto.randomUUID) return
  if(!['www.lu8ai.com','lu8ai.com','localhost','127.0.0.1'].includes(location.hostname))return
  const idKey = 'lu8ai.visit.v1', preference = 'lu8ai.statistics'
  const choice = new URLSearchParams(location.search).get('stats')
  const toggle = document.querySelector('#statistics')
  function read(store,key) { try {return window[store].getItem(key)} catch {return null} }
  function save(store,key,value) {
    try {
      if(value===null) window[store].removeItem(key)
      else window[store].setItem(key,value)
    } catch {}
  }
  if(choice==='off'||choice==='on')save('sessionStorage',preference,choice)
  const blocked = navigator.globalPrivacyControl || choice==='off' ||
    (choice!=='on' && read('sessionStorage',preference)==='off')
  let enabled = !blocked && read('localStorage',preference)!=='off'
  let visitor, run, start, elapsed, progress, actions, article
  let source = ''
  try {
    const url = new URL(document.referrer)
    if (/^https?:$/.test(url.protocol) && url.hostname!==location.hostname) source = url.hostname
  } catch {}

  function post(type) {
    if(!enabled || !run)return
    const now = performance.now()
    if(start!==null)elapsed+=Math.max(0,now-start)
    start = document.hidden ? null : now
    if(article){
      const bounds=article.getBoundingClientRect()
      progress=Math.max(progress,Math.min(100,Math.floor((innerHeight-bounds.top)*100/Math.max(1,bounds.height))))
    }
    const payload={visitor,run,page,source,type,actions:[...actions],progress,
      seconds:Math.min(86400,Math.floor(elapsed/1000)),hidden:document.hidden}
    fetch('/api/visit',{method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',
      keepalive:true,referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)}).catch(()=>{})
  }
  function begin(){
    if(!enabled || run || document.hidden)return
    const saved=read('localStorage',idKey)
    visitor = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(saved) ? saved : crypto.randomUUID()
    if(!saved||saved!==visitor)save('localStorage',idKey,visitor)
    run=crypto.randomUUID()
    actions=new Set()
    elapsed=progress=0
    start=performance.now()
    article=document.querySelector('.reading article')
    post('start')
  }
  function action(key){
    if(!enabled||!run||actions.has(key))return
    actions.add(key)
    post('action')
  }
  const destinations = {'sunbell.lu8ai.com':'sunbell','everest.lu8ai.com':'everest','fps.lu8ai.com':'fps','sunbreak.lu8ai.com':'sunbreak'}
  function link(event){
    const a=event.target.closest('a')
    if(!a)return
    if(a.hash==='#contact')action('follow')
    if(a.closest('.game-links') && destinations[a.hostname])action(destinations[a.hostname])
  }
  document.addEventListener('click',link)
  document.addEventListener('auxclick',e=>{if(e.button===1)link(e)})
  document.addEventListener('lu8ai:copied',e=>action(e.detail==='channel'?'follow':'copy'))
  document.addEventListener('visibilitychange',()=>run?post('pulse'):begin())
  window.addEventListener('pagehide',()=>{post('end');run=null})
  window.addEventListener('pageshow',begin)
  setInterval(()=>{if(!document.hidden)post('pulse')},35000)
  function update(active){
    enabled=!blocked && active
    if(enabled)begin()
    else {visitor=run=null}
    if(toggle) {
      toggle.hidden=false
      toggle.disabled=!!blocked
      toggle.textContent=blocked?'已停用匿名统计':enabled?'关闭匿名统计':'开启匿名统计'
    }
  }
  if(toggle)toggle.onclick=()=>{
    save('localStorage',preference,enabled?'off':'on')
    if(enabled)save('localStorage',idKey,null)
    update(!enabled)
  }
  window.addEventListener('storage',e=>{if(e.key===preference)update(e.newValue!=='off')})
  update(enabled)
})()
