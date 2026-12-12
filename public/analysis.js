// Compare limb directions in image space, correcting each source's own aspect ratio.
const groups = [
  [[11,13],[13,15],[12,14],[14,16]],
  [[23,25],[25,27],[24,26],[26,28]],
  [[11,23],[12,24]]
]
export const edges = [...groups.flat(), [11,12], [23,24]]
export const indices = [11,12,13,14,15,16,23,24,25,26,27,28]
export const mean = a => a.length ? a.reduce((s,n)=>s+n,0)/a.length : null
export const visible = p => p && p.every(Number.isFinite) && p[2]>=.5 && p[0]>=0 && p[0]<=1 && p[1]>=0 && p[1]<=1
const valid=pose=>pose?.p && Number.isFinite(pose.aspect) && pose.aspect>0
const inFrame=(pose,i)=>visible(pose.p[i])
function vector(pose,s,e){
  if(!inFrame(pose,s)||!inFrame(pose,e))return null
  const [x,y,v]=pose.p[s],[u,w,t]=pose.p[e]
  const dx=(u-x)*pose.aspect,dy=w-y
  const length=Math.hypot(dx,dy)
  return length>.004 ? [dx/length,dy/length,Math.min(v,t)] : null
}

// Full-body evidence needs both lower legs. A passing kick alone is not enough.
export function framing(pose){
  if(!valid(pose))return 'none'
  // A forearm at the edge of an otherwise empty image cannot start a course.
  if(![[11,12],[11,13],[12,14],...groups[2]].some(([s,e])=>vector(pose,s,e)))return 'none'
  return vector(pose,25,27)&&vector(pose,26,28)&&[23,24].some(i=>inFrame(pose,i))
    ? 'full' : 'upper'
}

export function measure(a,b,allowUpper=true){
  const frame=framing(a)
  if(!valid(b)||frame==='none'||(frame==='upper'&&!allowUpper))return null
  const evidence=[]
  function compare(bones){
    const scores=[]
    for(const [s,e] of bones){
      const live=vector(a,s,e),target=vector(b,s,e)
      if(!live||!target)continue
      const dot=live[0]*target[0]+live[1]*target[1]
      const angle=Math.acos(Math.max(-1,Math.min(1,dot)))
      scores.push(100*(1-angle/Math.PI))
      evidence.push(Math.min(live[2],target[2]))
    }
    return mean(scores)
  }
  const arms=compare(groups[0])
  // At a desk even the hips may be below the frame. Compare the shoulder
  // line in that case. Never use extrapolated hips, knees or ankles.
  const trunk=compare(groups[2])??compare([[11,12]])
  const legs=frame==='full'?compare(groups[1]):null
  if((legs==null&&!allowUpper)||(arms==null&&trunk==null))return null
  const parts=[arms,legs,trunk]
  const upper=legs==null
  const coverage=Math.min(1,evidence.length/(upper?5:10))
  return {parts,upper,score:Math.round(mean(parts.filter(Number.isFinite))),
    confidence:mean(evidence)*coverage}
}
export function decode(clip,n) {
  const row=clip.frames[n], p=[]
  if(!row) return null
  clip.indices.forEach((id,i)=>{p[id]=row.slice(3*i,3*i+3).map(x=>x/clip.scale)})
  return {aspect:clip.aspect,p}
}
export async function openTracker(live=true) {
  const {FilesetResolver,PoseLandmarker}=await import('/vision/vision_bundle.mjs')
  const files=await FilesetResolver.forVisionTasks('/vision/wasm')
  const model=await PoseLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:'/assets/pose_landmarker_lite.task',delegate:'CPU'},
    runningMode:live?'VIDEO':'IMAGE',numPoses:live?1:2,
    minPoseDetectionConfidence:live ? .35:.45,minPosePresenceConfidence:live ? .4:.55
  })
  return {
    detect(video) {
      const result=live?model.detectForVideo(video,performance.now()):model.detect(video)
      if(result.landmarks.length!==1) return null
      const p=[]
      for(const i of indices) {
        const v=result.landmarks[0][i]
        p[i]=[v.x,v.y,v.visibility??1]
      }
      return {aspect:video.videoWidth/video.videoHeight,p}
    },
    close:()=>model.close()
  }
}
