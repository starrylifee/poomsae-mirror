import {publicFiles} from './public-files.mjs'
import {cp, mkdir, rm, stat, readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {taegeuk} from './public/taegeuk.js'
import {dan} from './public/dan.js'
import {videos} from './public/videos.js'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const forms = [...taegeuk,...dan]
if (forms.length!==17 || new Set(forms.map(f=>f.id)).size!==17) throw Error('품새 목록을 확인해 주세요.')
for(const {id,source,moves} of forms) {
  if (!source.startsWith('https://') || !videos[id]?.startsWith('https://') || !moves.length ||
      moves.some(move=>move.length!==3 || move.some(s=>!s.trim()))) throw Error(id)
}
for(const form of taegeuk){
  const data=JSON.parse(await readFile('public/assets/poses/'+form.id+'.json','utf8'))
  if(data.marks.length!==form.moves.length||data.marks.some(n=>n!=null&&!data.frames[n]))throw Error(form.id+' reference')
}
for(const path of ['style.css','favicon.ico','icon-512.png','index.html','privacy.html','assets/pose_landmarker_lite.task','og.png','favicon.svg']) await stat('public/'+path)
await rm('dist',{recursive:true,force:true})
for(const name of publicFiles)await cp('public/'+name,'dist/'+name)
const domain=process.env.VERCEL_PROJECT_PRODUCTION_URL
if(domain && /^[a-z0-9.-]+$/i.test(domain)){
  const html=await readFile('dist/index.html','utf8')
  await writeFile('dist/index.html',html.replaceAll('https://poomsae-mirror.vercel.app/', 'https://'+domain+'/'))
}
const runtime = 'node_modules/@mediapipe/tasks-vision'
await mkdir('dist/vision',{recursive:true})
await cp(runtime + '/vision_bundle.mjs','dist/vision/vision_bundle.mjs')
await cp(runtime + '/wasm','dist/vision/wasm',{recursive:true})
console.log(forms.length+'개 품새 · '+forms.reduce((n,f)=>n+f.moves.length,0)+'개 동작 · dist/')
