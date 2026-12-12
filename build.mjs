import {cp, mkdir, rm, stat} from 'node:fs/promises'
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
for(const path of ['index.html','privacy.html','assets/pose_landmarker_lite.task','og.png','favicon.svg']) await stat('public/'+path)
await rm('dist',{recursive:true,force:true})
await cp('public', 'dist', {recursive:true})
const runtime = 'node_modules/@mediapipe/tasks-vision'
await mkdir('dist/vision',{recursive:true})
await cp(runtime + '/vision_bundle.mjs','dist/vision/vision_bundle.mjs')
await cp(runtime + '/wasm','dist/vision/wasm',{recursive:true})
console.log(forms.length+'개 품새 · '+forms.reduce((n,f)=>n+f.moves.length,0)+'개 동작 · dist/')
