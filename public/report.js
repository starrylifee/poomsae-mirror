import {mean} from './analysis.js'
export function feedback({parts}) {
  const worst=Math.min(...parts.filter(Number.isFinite))
  if(worst>=93)return '화면에 보이는 자세가 시범과 잘 맞아요.'
  return ['팔꿈치와 손목의 방향을 시범과 맞춰 보세요.','무릎의 굽힘과 두 발의 간격을 살펴보세요.','몸통이 기운 방향을 시범과 맞춰 보세요.'][parts.indexOf(worst)]
}

// Keep a single candidate across the movement, independent of its score.
// Favor the final posture from the end of the motion through the hold.
export function pickReading(best,reading,elapsed,motion){
  if(!reading||elapsed<0)return best
  const alignment=Math.min(1,elapsed/motion)
  // Prefer a comparable full-body frame over a brief loss of ankle tracking.
  const rank=.6*reading.confidence+.4*alignment+(reading.upper===false ? .2 : 0)
  return !best||rank>best.rank ? {...reading,rank} : best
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
