import { mkdir, copyFile, readdir } from 'node:fs/promises'
import { dirname } from 'node:path'

const files=['index.html','admin.html','style.css','site.js','telemetry.js','mark.svg']
for (const dir of ['notes','ai-blogger-personal-site-assets','admin-assets']){
  for(const name of await readdir(dir)){
    if(dir==='ai-blogger-personal-site-assets' && !/^(avatar\.jpg|wechat-qr-clean\.png|[a-z-]+\.(webp|woff2)|OFL-[a-z-]+\.txt)$/.test(name))continue
    if(dir==='notes' && !name.endsWith('.html'))continue
    if(dir==='admin-assets' && !['admin.css','admin.js','game-detail.js','world.json'].includes(name))continue
    files.push(dir+'/'+name)
  }
}
for(const f of files){
  const dest='dist/'+f
  await mkdir(dirname(dest),{recursive:true})
  await copyFile(f,dest)
}
console.log('Published static files:', files.length)
