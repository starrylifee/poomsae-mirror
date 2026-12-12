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
export function usable(pose) {
  if(!pose || !Number.isFinite(pose.aspect) || pose.aspect<=0) return false
  const ok = i=>visible(pose.p[i])
  return indices.filter(ok).length>=8 && [[11,12],[15,16],[23,24],[27,28]].every(pair=>pair.some(ok))
}
export function measure(a,b) {
  if(!usable(a)||!usable(b)) return null
  const parts=groups.map(bones=>{
    const differences=[]
    for(const [s,e] of bones) {
      const [p,q,r,t]=[a.p[s],a.p[e],b.p[s],b.p[e]]
      if(![p,q,r,t].every(visible)) continue
      const x=(q[0]-p[0])*a.aspect, y=q[1]-p[1]
      const u=(t[0]-r[0])*b.aspect, v=t[1]-r[1]
      const length=Math.hypot(x,y)*Math.hypot(u,v)
      if(length < .00002) continue
      const angle=Math.acos(Math.max(-1,Math.min(1,(x*u+y*v)/length)))
      differences.push(100*(1-angle/Math.PI))
    }
    return differences.length>=bones.length/2 ? mean(differences) : null
  })
  if(parts.includes(null)) return null
  return {parts,score:Math.round(mean(parts))}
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
    runningMode:live?'VIDEO':'IMAGE',numPoses:2,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.55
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
