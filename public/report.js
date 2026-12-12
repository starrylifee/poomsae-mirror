import {mean} from './analysis.js'
export function feedback({parts}) {
  const i=parts.indexOf(Math.min(...parts))
  if(parts[i]>=93)return '팔과 다리, 몸통이 시범과 잘 맞아요.'
  return ['팔꿈치와 손목의 방향을 시범과 맞춰 보세요.','무릎의 굽힘과 두 발의 간격을 살펴보세요.','몸통이 기운 방향을 시범과 맞춰 보세요.'][i]
}
export function bestWindow(readings){
  let best=null
  for(let i=2;i<readings.length;i++){
    const sample=readings.slice(i-2,i+1)
    if(sample.some(s=>!s)) continue
    const parts=[0,1,2].map(n=>mean(sample.map(s=>s.parts[n])))
    const score=Math.round(mean(parts))
    if(!best||best.score<score)best={score,parts}
  }
  return best
}
export function summary(scores,total,pass) {
  const valid=scores.filter(Boolean)
  const score=valid.length?Math.round(mean(valid.map(item=>item.score))):null
  return {score,count:valid.length,complete:valid.length===total,passed:valid.length===total&&score>=pass}
}
export function highlights(scores) {
  let best=null,retry=null
  scores.forEach((item,i)=>{
    if(item && (best===null||item.score>scores[best].score))best=i
  })
  scores.forEach((item,i)=>{
    if(item && i!==best && (retry===null||item.score<scores[retry].score))retry=i
  })
  return {best,retry}
}
