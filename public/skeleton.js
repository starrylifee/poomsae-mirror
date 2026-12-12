import {edges,indices,visible} from './analysis.js'

function prepare(canvas) {
  const ratio=Math.min(window.devicePixelRatio||1,2)
  const w=canvas.clientWidth, h=canvas.clientHeight
  const width=Math.round(w*ratio), height=Math.round(h*ratio)
  if(canvas.width!==width) canvas.width=width
  if(canvas.height!==height) canvas.height=height
  const ctx=canvas.getContext('2d')
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.clearRect(0,0,width/ratio,height/ratio)
  ctx.lineCap=ctx.lineJoin='round'
  return {ctx,w,h}
}

// Fit just the body in the drawing area. Keep the original orientation for scoring.
export function draw(canvas,pose,live=false) {
  const {ctx,w,h}=prepare(canvas)
  if(!pose || !w || !h) return
  const ids=indices.filter(i=>visible(pose.p[i]))
  if(!ids.length)return
  const x=ids.map(i=>pose.p[i][0]*pose.aspect), y=ids.map(i=>pose.p[i][1])
  const minX=Math.min(...x), maxX=Math.max(...x), minY=Math.min(...y), maxY=Math.max(...y)
  const width=Math.min(w,h)*.029
  const top=Math.min(h*.31,48+width*5.4)
  const bottom=h-(live?44:68)
  const scale=Math.min(w*.78/(maxX-minX+.02),(bottom-top)/(maxY-minY+.02))
  const loc=i=>[w*.5+(pose.p[i][0]*pose.aspect-(minX+maxX)/2)*scale,(top+bottom)/2+(pose.p[i][1]-(minY+maxY)/2)*scale]
  const ink=live?'#f5f7ff':'#192338',side=live?'#78bafa':'#1555b1',joint=live?'#14243a':'#fff'
  if(ids.includes(11)&&ids.includes(12)){
    const [x1,y1]=loc(11), [x2,y2]=loc(12)
    ctx.beginPath()
    ctx.arc((x1+x2)/2,(y1+y2)/2-width*3.3,width*2.05,0,2*Math.PI)
    ctx.fillStyle=ink;ctx.fill()
  }
  for(const [i,j] of edges){
    if(!ids.includes(i)||!ids.includes(j))continue
    ctx.strokeStyle=i%2&&j%2?side:ink;ctx.lineWidth=width
    ctx.beginPath();ctx.moveTo(...loc(i));ctx.lineTo(...loc(j));ctx.stroke()
  }
  for(const i of ids){
    ctx.beginPath();ctx.arc(...loc(i),width*.59,0,Math.PI*2)
    ctx.fillStyle=joint;ctx.fill();ctx.strokeStyle=i%2?side:ink;ctx.lineWidth=width*.32;ctx.stroke()
  }
}

// Match the centered, unmirrored video before CSS mirrors both layers.
export function project(pose,w,h) {
  const height=Math.min(h,w/pose.aspect), width=height*pose.aspect
  const left=(w-width)/2, top=(h-height)/2, points=[]
  for(const i of indices) {
    const p=pose.p[i]
    points[i]=visible(p)?[left+p[0]*width,top+p[1]*height]:null
  }
  return {left,top,width,height,points}
}

function center(points,ids) {
  const [a,b]=ids.map(i=>points[i])
  return b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a
}

function distance(a,b) {
  return Math.hypot(b[0]-a[0],b[1]-a[1])
}

export function anchorGuide(points,guide) {
  if(!points || !guide?.p || !Number.isFinite(guide.aspect) || guide.aspect<=0) return null
  // Use the guide's image height as one unit so x and y share a scale.
  const source=project(guide,guide.aspect,1).points
  const common=i=>points[i] && source[i]
  const hips=[23,24].filter(common), shoulders=[11,12].filter(common)
  if(!hips.length || !shoulders.length) return null
  const target=center(points,hips), origin=center(source,hips)
  const liveLength=distance(target,center(points,shoulders))
  const guideLength=distance(origin,center(source,shoulders))
  if(!(liveLength>1e-6 && guideLength>1e-6)) return null
  const scale=liveLength/guideLength
  return source.map(p=>p && [
    target[0]+(p[0]-origin[0])*scale,
    target[1]+(p[1]-origin[1])*scale
  ])
}

function deviates(a,b,c,d) {
  if(!c || !d || distance(a,b)<4 || distance(c,d)<4) return false
  const x=b[0]-a[0], y=b[1]-a[1], u=d[0]-c[0], v=d[1]-c[1]
  return Math.atan2(Math.abs(x*v-y*u),x*u+y*v)>=Math.PI/6
}

export function drawLive(canvas,pose,guide=null) {
  const {ctx,w,h}=prepare(canvas)
  if(!pose || !w || !h) return
  const {left,top,width,height,points}=project(pose,w,h)
  const overlay=anchorGuide(points,guide)
  const ink='#101c30', side=i=>i%2?'#50aeff':'#fff'
  const unit=Math.max(1,Math.min(width,height)/300)
  function stroke(color,size) {
    ctx.strokeStyle=color
    ctx.lineWidth=size*unit
    ctx.stroke()
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(left,top,width,height)
  ctx.clip()
  if(overlay) {
    ctx.save()
    ctx.globalAlpha=.82
    ctx.setLineDash([5*unit,5*unit])
    ctx.beginPath()
    for(const [i,j] of edges) {
      if(!overlay[i] || !overlay[j]) continue
      ctx.moveTo(...overlay[i])
      ctx.lineTo(...overlay[j])
    }
    stroke(ink,4)
    stroke('#ffe261',2.2)
    ctx.restore()
  }
  for(const [i,j] of edges) {
    const a=points[i], b=points[j]
    if(!a || !b) continue
    ctx.beginPath()
    ctx.moveTo(...a)
    ctx.lineTo(...b)
    // Arm and leg edges join consecutive landmarks on the same side.
    if(overlay && j-i===2 && deviates(a,b,overlay[i],overlay[j])) {
      stroke(ink,7)
      stroke('#ff8526',5.6)
    } else {
      stroke(ink,4.6)
    }
    stroke(i%2 && j%2?side(i):'#fff',2.6)
  }
  for(const i of indices) {
    if(!points[i]) continue
    ctx.beginPath()
    ctx.arc(...points[i],3*unit,0,2*Math.PI)
    ctx.fillStyle=side(i)
    ctx.fill()
    stroke(ink,1.2)
  }
  ctx.restore()
}
