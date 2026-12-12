import {edges,indices,visible} from './analysis.js'

// Fit just the body in the drawing area. Keep the original orientation for scoring.
export function draw(canvas,pose,live=false) {
  const ratio=Math.min(window.devicePixelRatio||1,2)
  const w=canvas.width=Math.round(canvas.clientWidth*ratio)
  const h=canvas.height=Math.round(canvas.clientHeight*ratio)
  if(!pose || !w || !h) return
  const ctx=canvas.getContext('2d')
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
  ctx.lineCap=ctx.lineJoin='round'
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
