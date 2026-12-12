// The twelve source joints drive this vector drawing. Only the clothing,
// belt and head are decorative. Do not infer hidden joints or score the art.
import {decode, indices} from './analysis.js'

const midway = ([x,y],[u,v])=>[(x+u)/2,(y+v)/2]
const distance = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const clamp = (n,a,b)=>Math.min(b,Math.max(a,n))
const ink='#14213a', blue='#104da0', red='#d92541', white='#fff', shade='#c6d4e6'
const good = p=>p?.[2]>.25 && p[0]>=0 && p[0]<=1 && p[1]>=0 && p[1]<=1

// Use one scale for the whole movie so a knee lift does not move the floor.
export function project(clip) {
  const frames=clip.frames.map((_,i)=>decode(clip,i).p)
  const unit=clip.aspect
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity
  const lengths=[]
  for(const p of frames){
    for(const j of indices){
      if(!good(p[j])) continue
      const [x,y]=p[j]
      xmin=Math.min(xmin,x*unit);xmax=Math.max(xmax,x*unit)
      ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
    }
    if([11,12,23,24].every(j=>good(p[j]))){
      const [x,y]=midway(p[11],p[12]), [u,v]=midway(p[23],p[24])
      lengths.push(Math.hypot((x-u)*unit,y-v))
    }
  }
  lengths.sort((a,b)=>a-b)
  const size=lengths[Math.floor(lengths.length*.5)]
  if(!size || !(ymax>ymin)) throw Error('No reliable poses')
  // Light triangular smoothing, retaining the unsmoothed data for assessment.
  const poses=frames.map((p,i)=>{
    const coords=[]
    for(const j of indices){
      if(!good(p[j]))continue
      const near=[frames[i-1]?.[j],p[j],p[j],frames[i+1]?.[j]].filter(q=>good(q)&&distance(p[j],q)<size*.6)
      const avg=k=>near.reduce((sum,q)=>sum+q[k],0)/near.length
      coords[j]=[unit*avg(0),avg(1)]
    }
    return coords
  })
  return {poses, size, left:xmin, right:xmax, top:ymin, bottom:ymax}
}

export function illustrate(canvas, view, index){
  const {poses,size,left,right,top,bottom}=view
  const dpr=Math.min(devicePixelRatio||1,2)
  const w=Math.ceil(canvas.clientWidth*dpr),h=Math.ceil(canvas.clientHeight*dpr)
  if(!w||!h)return
  if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,w,h)
  const scale=Math.min(w/(right-left+size*1.1), h/(bottom-top+size*.99))
  const point=[]
  const frame=poses[index]
  if(!frame)return
  for(const j of indices){
    if(!frame[j])continue
    const [x,y]=frame[j]
    point[j]=[w*.5+(x-(left+right)/2)*scale,h*.5+(y-(top+bottom)/2+size*.208)*scale]
  }
  const pair=i=>point[i]&&point[i+1]?midway(point[i],point[i+1]):(point[i]||point[i+1])
  const shoulder=pair(11),hip=pair(23)
  if(!shoulder || !hip)return
  const u=clamp(distance(shoulder,hip),size*scale*.76,size*scale*1.38)
  function line(color,t,...ps){
    if(ps.some(p=>!p))return
    ctx.strokeStyle=color;ctx.lineWidth=u*t;ctx.lineJoin=ctx.lineCap='round'
    ctx.beginPath();ctx.moveTo(...ps[0])
    for(const p of ps.slice(1))ctx.lineTo(...p)
    ctx.stroke()
  }
  function disc(p,r,color){
    if(!p)return
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(...p,u*r,0,Math.PI*2);ctx.fill()
  }
  function segment(a,b,r1,r2,fill,edge){
    if(!a||!b)return
    const l=distance(a,b)/u
    if(l<.03)return
    ctx.save();ctx.translate(...a);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]))
    ctx.scale(u,u)
    ctx.beginPath()
    ctx.moveTo(0,-r1);ctx.lineTo(l,-r2);ctx.lineTo(l,r2)
    ctx.lineTo(0,r1);ctx.quadraticCurveTo(-r1*1.6,0,0,-r1)
    ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=edge;ctx.lineWidth=.027;ctx.lineJoin='round';ctx.stroke()
    ctx.beginPath();ctx.moveTo(0,r1*.84);ctx.lineTo(l-.014,r2*.84)
    ctx.lineTo(l-.014,r2*.44);ctx.lineTo(l*.48,r2*.62)
    ctx.fillStyle=shade;ctx.fill();ctx.restore()
  }
  // Ink contours and colour-coded wrists/ankles remain readable from the back of a class.
  function limb(side,arm){
    const j=(arm?11:23)+side, a=point[j],b=point[j+2],c=point[j+4]
    const mark=side?blue:red
    segment(a,b,arm ? .127:.17,arm ? .115:.134,white,ink)
    segment(b,c,arm ? .115:.143,arm ? .084:.102,white,ink)
    disc(b,.048,ink);disc(b,.022,white)
    disc(c,.099,ink);disc(c,.075,mark);disc(c,.029,white)
  }
  const near=point[11]&&point[12]&&point[11][0]<point[12][0]?1:0
  ctx.save()
  ctx.beginPath();ctx.fillStyle='rgba(20,33,58,.11)'
  ctx.ellipse(hip[0],h*.5+((bottom-top)*.5+size*.29)*scale,u*.94,u*.058,0,0,Math.PI*2);ctx.fill()
  limb(1-near,false);limb(near,false)
  const span=point[11]&&point[12]?distance(point[11],point[12])/u:.43
  const width=clamp(span*.56+.095,.232,.437)
  const head=[shoulder[0]-.16*(hip[0]-shoulder[0]),shoulder[1]-u*.317]
  line(ink,.135,shoulder,head)
  disc(head,.21,ink)
  segment(shoulder,hip,width,.271,white,ink)
  const collar=[shoulder[0]*.7+hip[0]*.3,shoulder[1]*.7+hip[1]*.3]
  line(ink,.065,[shoulder[0]-u*.16,shoulder[1]-.03*u],collar,[shoulder[0]+u*.16,shoulder[1]-.03*u])
  const knot=[hip[0],hip[1]-.12*u]
  line(ink,.105,[knot[0]-u*.263,knot[1]],[knot[0]+u*.263,knot[1]])
  line(ink,.077,[knot[0]-.13*u,knot[1]+.297*u],knot,[knot[0]+.155*u,knot[1]+.22*u])
  limb(1-near,true);limb(near,true)
  ctx.restore()
}
