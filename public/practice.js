import {videos} from './videos.js'
import {measure,decode,openTracker} from './analysis.js'
import {draw} from './skeleton.js'
import {feedback,bestWindow,summary} from './report.js'
import {teacherFile} from './teacher-file.js'

const credit='<a target="_blank" rel="noopener noreferrer" href="https://doi.org/10.17632/bjy7vr4xkt.1">QingWei Zheng (2025) · Mendeley Data V1</a> · <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br>정면 관절 좌표를 초당 15장으로 줄여 동작별로 나눴어요.'
export function practice({$,mode,direction,showResult,locked}) {
  let form,idx=0,options,clip,loading=false,error=false,scores=[],ref=null,me=null
  let active=false,live=null,run=null,play=null,epoch=0,complete=false
  let watching=false,demoUrl=null,demoRecord=null
  const demo=$('demo')
  const custom=new Map()
  const source=teacherFile($,custom,(n)=>{scores=Array(form.moves.length).fill(null);goto(n??idx)})
  const local=()=>custom.get(form.id)?.[idx]
  const text=(id,value)=>{$(id).textContent=value}
  const target=()=>local()||(clip && clip.marks[idx]!=null?decode(clip,clip.marks[idx]):null)

  function showTeacher(record){
    if(demoRecord===record)return
    demoRecord=record
    demo.pause()
    demo.onloadedmetadata=null
    demo.removeAttribute('src')
    demo.load()
    if(demoUrl)URL.revokeObjectURL(demoUrl)
    demoUrl=null
    demo.hidden=!record
    if(!record)return
    demo.onloadedmetadata=()=>{if(record===demoRecord)demo.currentTime=record.time}
    demo.onerror=()=>{if(demoRecord===record){demo.hidden=true;$('ref').hidden=false}}
    demo.src=demoUrl=URL.createObjectURL(record.file)
  }
  function player(enabled){
    watching=enabled
    const box=$('embed')
    box.hidden=!enabled
    box.replaceChildren()
    if(!enabled)return
    const frame=document.createElement('iframe')
    frame.title=form.name+' 공식 시범 영상'
    frame.allow='fullscreen; encrypted-media; picture-in-picture'
    frame.referrerPolicy='strict-origin-when-cross-origin'
    frame.src='https://www.youtube-nocookie.com/embed/'+new URL(videos[form.id]).searchParams.get('v')+'?playsinline=1'
    box.append(frame)
  }
  function render(){
    const [dir,stance,name]=form.moves[idx]
    text('count','동작 '+(idx+1)+' / '+form.moves.length)
    const fixed=watching||locked||!!run
    text('mode',watching?'따라 하기':mode(options))
    $('mode').disabled=fixed
    $('mode').setAttribute('aria-label',watching?'따라 하기':mode(options)+(fixed?'':' · '+(options.flow?'한 동작씩':'이어서')+' 연습으로 바꾸기'))
    $('bar').max=form.moves.length;$('bar').value=idx+1
    text('move',name);$('move').classList.toggle('long',name.length>18)
    $('direction').innerHTML=direction(dir);text('stance',stance)
    text('goal','합격 기준 '+options.pass+'점')
    $('prev').disabled=idx===0||!!run
    $('next').disabled=!!run
    text('next',idx===form.moves.length-1?'결과 보기':'다음 동작')
    ref=watching?null:target()
    showTeacher(watching?null:local()||null)
    $('ref').hidden=watching||!demo.hidden
    text('filmLabel',watching?'자세 연습':'시범 영상')
    $('filmMode').setAttribute('aria-pressed',watching)
    $('filmMode').disabled=!!run
    draw($('ref'),ref)
    $('replay').hidden=!ref||!!run
    $('noRef').hidden=!!ref||watching
    text('noRef',loading?'시범을 불러오고 있어요.':error?'시범을 열지 못했어요. 다시 연습을 열어 주세요.':'교사 시범을 불러와\n기준 자세를 지정해 주세요.')
    $('refName').hidden=watching
    text('refName',local()?'교사 시범':'기준 자세')
    $('credit').innerHTML=watching?'<a href="'+videos[form.id]+'" target="_blank" rel="noopener noreferrer">국기원 · YouTube에서 열기 ↗</a><br>영상에 맞춰 다음 동작을 눌러 주세요.':local()?'선생님이 지정한 자세예요. 이 탭에서만 쓸 수 있어요.':clip?credit:'처음 바라본 쪽을 정면으로 표시해요.'
    $('loadRef').disabled=!!run
    $('on').disabled=!!live||!!run
    text('run',run?'연습 멈추기':watching?'자세 연습':!ref&&!options.flow?'교사 기준 지정':!live?.ready?options.flow?'순서대로 보기':'카메라 켜기':ref?'비교 시작':'순서대로 보기')
    $('run').disabled=!!(live&&!live.ready)||loading
    $('run').classList.toggle('stop',!!run)
    reading(watching?null:scores[idx],watching?'시범을 보며 따라 해요. 점수를 보려면 자세 연습을 눌러 주세요.':null)
  }
  function reading(result,description){
    text('parts',result?result.parts.map((v,i)=>['팔','다리','몸통'][i]+' '+Math.round(v)).join(' · '):'')
    text('score',result?result.score+'점':'— 점')
    text('hint',description||(result?feedback(result):!ref?'기준 없이 순서와 방향을 익힐 수 있어요.':!live?.ready?'카메라를 켜면 시범과 내 자세를 비교해요.':'시범과 같은 방향으로 서서 비교를 시작해 보세요.'))
  }
  function stopPreview(){
    cancelAnimationFrame(play);play=null
    demo.pause()
    if(demoRecord&&demo.readyState)demo.currentTime=demoRecord.time
    if(ref)draw($('ref'),ref)
    text('replay','다시 보기')
  }
  function preview(){
    if(play){stopPreview();return}
    if(!ref||watching)return
    text('replay','멈추기')
    if(demoRecord&&!demo.hidden){
      const record=demoRecord,prev=custom.get(form.id)?.[idx-1]
      const start=prev?.file===record.file&&prev.time<record.time?Math.max(record.time-2,prev.time):record.time-2
      demo.currentTime=Math.max(0,start)
      demo.playbackRate=.7
      demo.play().catch(()=>{if(record===demoRecord)stopPreview()})
      function watch(){
        if(demo.ended||demo.currentTime>=record.time||record!==demoRecord){stopPreview();return}
        play=requestAnimationFrame(watch)
      }
      play=requestAnimationFrame(watch)
      return
    }
    if(!clip||local()){stopPreview();return}
    const end=clip.marks[idx]
    const start=idx===0?0:clip.marks[idx-1]??Math.max(0,end-12)
    const then=performance.now(),rate=run?Math.max((end-start)/2600,clip.fps/1800):clip.fps/1800
    function frame(now){
      const n=start+Math.floor((now-then)*rate)
      if(n>=end){stopPreview();return}
      draw($('ref'),decode(clip,n));play=requestAnimationFrame(frame)
    }
    play=requestAnimationFrame(frame)
  }
  function pause(){
    stopPreview()
    if(run){clearInterval(run.timer);run=null;render()}
  }
  function goto(n){
    pause();idx=n;complete=false;render()
    if(!watching&&!$('source').open)$('run').focus({preventScroll:true})
  }
  function finish(){
    pause();player(false);off();render()
    showResult({scores,summary:summary(scores,form.moves.length,options.pass)})
  }
  function next(){
    if(idx===form.moves.length-1)finish()
    else goto(idx+1)
  }
  function timed(){
    if(run){pause();return}
    if(watching){$('filmMode').click();return}
    if(!ref&&!options.flow){$('loadRef').click();return}
    if(!live?.ready&&!options.flow){on();return}
    stopPreview()
    run={begin:performance.now()+(live?.ready?3000:0),samples:[]}
    run.timer=setInterval(tick,100)
    complete=false;render();if(ref)preview();tick()
  }
  function tick(){
    if(!run)return
    const now=performance.now(),elapsed=now-run.begin
    text('parts','')
    if(elapsed<0){text('score',Math.ceil(-elapsed/1000)+'초');text('hint','준비해 주세요. 곧 비교를 시작해요.');return}
    const left=Math.ceil((5000-elapsed)/1000)
    if(left>0){
      const best=bestWindow(run.samples)
      text('score',best?best.score+'점':left+'초')
      text('hint',!live?'다음 순서까지 '+left+'초':!ref?'기준이 없어 이 동작은 점수를 매기지 않아요.':left+'초 남았어요. 마지막 자세를 잠시 유지해 주세요.')
      return
    }
    const result=bestWindow(run.samples)
    if(live)scores[idx]=result
    if(options.flow&&idx+1<form.moves.length){
      stopPreview();idx++;run.begin=now;run.samples=[];render();if(ref)preview();return
    }
    pause();complete=true
    if(options.flow)finish()
    else{
      if(!result)reading(null,'자세를 비교하지 못했어요. 전신을 보여 주고 다시 해 보세요.')
      text('run','다시 비교')
      if(result)$('next').focus({preventScroll:true})
    }
  }
  function off(message='전신이 보이게 서 주세요.'){
    const old=live;live=null
    if(old){
      cancelAnimationFrame(old.raf)
      old.stream?.getTracks().forEach(t=>t.stop())
      old.model?.close()
    }
    $('camera').srcObject=null;me=null;draw($('me'),null)
    $('camWait').hidden=false;$('off').hidden=true;$('on').disabled=false
    text('cameraInfo',message);text('camState','')
    if(active){pause();render()}
  }
  async function on(){
    if(live||run)return
    const current=live={}
    const video=$('camera')
    text('cameraInfo','카메라와 자세 인식을 준비하고 있어요.')
    $('off').hidden=false;render()
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new DOMException('','NotFoundError')
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:960},height:{ideal:540},facingMode:'user'}})
      if(live!==current){stream.getTracks().forEach(t=>t.stop());return}
      current.stream=stream
      stream.getVideoTracks()[0].addEventListener('ended',()=>{if(live===current)off('카메라를 다시 연결해 주세요.')},{once:true})
      video.srcObject=stream
      await video.play()
      if(live!==current)return
      const model=await openTracker()
      if(live!==current){model.close();return}
      current.model=model;current.ready=true
      $('camWait').hidden=true;render();$('run').focus()
      let last=-1
      function frame(now){
        if(live!==current)return
        try{
          if(video.readyState>=2&&now-last>=100&&current.time!==video.currentTime){
            current.time=video.currentTime;last=now
            me=model.detect(video);draw($('me'),me,true)
            const value=ref&&measure(me,ref)
            text('camState',!me?'한 명만 전신이 보이게 서세요.':watching?'시범을 보며 따라 해요.':!ref?'기준 자세를 지정해 주세요.':value?'자세를 인식했어요.':'손목과 발목까지 보여 주세요.')
            if(run&&now>=run.begin&&now<run.begin+5000){
              if(now-run.last>550)run.samples.push(null)
              run.last=now;run.samples.push(value)
            }
          }
          current.raf=requestAnimationFrame(frame)
        }catch{off('자세를 읽지 못했어요. 카메라를 다시 켜 주세요.')}
      }
      current.raf=requestAnimationFrame(frame)
    }catch(e){
      if(live===current)off(e.name==='NotAllowedError'?'주소창에서 카메라를 허용한 뒤 다시 켜 주세요.':e.name==='NotFoundError'?'카메라 연결과 보안 연결을 확인해 주세요.':'카메라를 쓰는 다른 앱을 닫고 다시 켜 주세요.')
    }
  }
  function open(f,n,s,watch=false){
    active=true;form=f;idx=n;options={...s};complete=false
    scores=Array(f.moves.length).fill(null);clip=null;error=false
    const token=++epoch
    text('formName',f.name)
    loading=f.id[0]==='t'
    player(watch)
    render()
    if(watch)$('on').focus({preventScroll:true})
    else if(!loading)$('run').focus({preventScroll:true})
    if(loading)fetch('/assets/poses/'+f.id+'.json').then(r=>r.json()).then(data=>{
      if(data.marks.length!==f.moves.length)throw Error('Invalid motion')
      if(token===epoch)clip=data
    }).catch(()=>{if(token===epoch)error=true}).finally(()=>{if(token===epoch){loading=false;render();if(!watching&&!run&&!live&&document.activeElement===document.body)$('run').focus({preventScroll:true})}})
  }
  function stop(){
    active=false;epoch++;pause();off();source.release();player(false);showTeacher(null);custom.clear()
    scores=[];ref=clip=null
  }
  $('mode').onclick=()=>{if(!locked&&!run&&!watching){options.flow=!options.flow;complete=false;render()}}
  $('on').onclick=on;$('off').onclick=()=>off()
  $('replay').onclick=preview;$('prev').onclick=()=>goto(idx-1)
  $('next').onclick=next;$('run').onclick=timed
  $('filmMode').onclick=()=>{pause();player(!watching);complete=false;render();$('run').focus({preventScroll:true})}
  $('loadRef').onclick=()=>{player(false);off();source.open(form,idx)}
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){off();$('film').pause();if(watching){player(false);render()}}})
  window.addEventListener('pagehide',()=>{stop();custom.clear()})
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  window.addEventListener('resize',()=>{if(active){draw($('ref'),ref);draw($('me'),me,true)}})
  return {open,stop,goto,pause,restart:()=>{scores=Array(form.moves.length).fill(null);goto(0)},index:()=>idx,enter:()=>complete?next():timed()}
}
