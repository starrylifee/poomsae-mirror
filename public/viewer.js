import {decode} from './analysis.js'
import {draw} from './skeleton.js'
import {plan,position} from './timeline.js'

// This player only reads the public reference clip. It has no camera or scores.
export function demoViewer($,direction,onFinish){
  const canvas=$('viewerCanvas'),toggle=$('viewerToggle'),again=$('viewerAgain')
  let form,clip,steps,idx,elapsed,last,raf,token=0

  function paint(){
    const [dir,stance,name]=form.moves[idx]
    $('viewerCount').textContent='동작 '+(idx+1)+' / '+steps.length
    $('viewerMove').textContent=name
    $('viewerStance').innerHTML=direction(dir)+' '+stance
  }
  function frame(now){
    if(last!=null)elapsed+=Math.max(0,now-last)
    last=now
    while(elapsed>=steps[idx].duration){
      if(idx===steps.length-1){
        pause()
        $('viewerBar').value=steps.length
        toggle.disabled=true
        onFinish()
        return
      }
      elapsed-=steps[idx++].duration
      paint()
    }
    $('viewerBar').value=idx+elapsed/steps[idx].duration
    draw(canvas,decode(clip,Math.round(position(steps[idx],elapsed))))
    raf=requestAnimationFrame(frame)
  }
  function pause(){
    cancelAnimationFrame(raf)
    raf=last=null
    toggle.textContent='이어서 보기'
  }
  function play(){
    if(!clip||document.hidden||document.querySelector('dialog[open]'))return
    toggle.textContent='일시정지'
    raf=requestAnimationFrame(frame)
  }
  function restart(){
    if(!clip)return
    pause()
    idx=elapsed=0
    toggle.disabled=false
    paint()
    play()
  }
  function stop(){
    token++
    pause()
    clip=null
    draw(canvas,null)
  }
  async function open(f){
    stop()
    const id=token
    form=f
    $('viewerTitle').textContent=f.name
    $('viewerBar').max=f.moves.length
    $('viewerBar').value=0
    for(const key of ['viewerCount','viewerMove','viewerStance'])$(key).textContent=''
    $('viewerMessage').textContent='시범을 불러오고 있어요.'
    toggle.disabled=again.disabled=true
    try{
      const res=await fetch('/assets/poses/'+f.id+'.json')
      const data=await res.json()
      if(id!==token)return
      if(!res.ok||data.marks.length!==f.moves.length||!data.frames.length)throw Error()
      steps=plan(data,f.moves.length)
      clip=data
      $('viewerMessage').textContent=''
      again.disabled=false
      restart()
      toggle.focus({preventScroll:true})
    }catch{
      if(id===token)$('viewerMessage').textContent='시범을 열지 못했어요. 품새를 다시 골라 주세요.'
    }
  }
  again.onclick=restart
  toggle.onclick=()=>raf==null?play():pause()
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  return {open,pause,stop}
}
