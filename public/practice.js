import {videos} from './videos.js'
import {measure,decode,openTracker,usable} from './analysis.js'
import {draw,drawLive} from './skeleton.js'
import {plan,position} from './timeline.js'
import {feedback,bestWindow,summary} from './report.js'
import {teacherFile} from './teacher-file.js'

const countdownMs=3000,singleMs=5000
const credit='<a target="_blank" rel="noopener noreferrer" href="https://doi.org/10.17632/bjy7vr4xkt.1">QingWei Zheng (2025) · Mendeley Data V1</a> · <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br>정면 관절 좌표를 초당 15장으로 줄여 동작별로 나눴어요.'
export function practice({$,mode,direction,showResult,locked}) {
  let form,idx=0,options,clip,loading=false,error=false,scores=[],ref=null,me=null
  let active=false,live=null,run=null,preview=null,epoch=0,complete=false
  let watching=false,slow=false,steps=[],raf=null,frameIndex=null
  let teacher=null
  const demo=$('demo'),video=$('camera'),panel=video.closest('.live')
  const liveFrame=$('liveFrame'),liveContext=liveFrame.getContext('2d',{alpha:false})
  video.muted=true
  video.hidden=false
  const custom=new Map()
  const source=teacherFile($,custom,n=>{
    if(!active)return
    resetScores()
    buildPlan()
    goto(n??idx)
  })
  const local=()=>custom.get(form.id)?.[idx]
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
  const focusRun=()=>{if(!$('source').open)$('run').focus({preventScroll:true})}
  const resetScores=()=>{scores=Array(form.moves.length).fill(null)}
  const buildPlan=()=>{steps=plan(clip,form.moves.length,custom.get(form.id),options.flow&&slow)}
  const guide=()=>live?.ready&&$('overlay').checked?ref:null
  const paintLive=()=>drawLive($('me'),me,guide())

  function releaseDemo(){
    demo.hidden=true
    if(!teacher)return
    demo.onloadedmetadata=demo.onseeked=demo.onerror=null
    demo.pause()
    demo.removeAttribute('src')
    demo.load()
    URL.revokeObjectURL(teacher.url)
    teacher=null
  }
  // Keep one paused decoder per current file. A pending seek catches up to the
  // latest requested time, even when playback has just paused or reached a hold.
  function seekTeacher(file,time){
    if(teacher?.file!==file){
      releaseDemo()
      const current=teacher={file,url:URL.createObjectURL(file),time}
      const fallback=()=>{
        if(teacher!==current)return
        demo.hidden=true
        $('ref').hidden=false
        draw($('ref'),ref)
      }
      current.seek=()=>{
        if(teacher!==current||demo.hidden||!demo.readyState||demo.seeking||current.sent===current.time)return
        current.sent=current.time
        try{demo.currentTime=current.time}catch{fallback()}
      }
      demo.hidden=false
      demo.onloadedmetadata=demo.onseeked=current.seek
      demo.onerror=fallback
      demo.src=current.url
    }
    teacher.time=time
    teacher.seek()
  }
  function paintReference(force=false){
    if(watching)return
    const step=steps[idx]
    let elapsed=run?.elapsed??preview?.elapsed??step.motion
    // Single comparisons leave time to hold the target even for long clips.
    if(run&&!options.flow&&step.motion>2600)elapsed*=step.motion/2600
    const at=position(step,elapsed)
    const record=local()
    if(record){
      seekTeacher(record.file,at)
      $('ref').hidden=!demo.hidden
      if(demo.hidden&&force)draw($('ref'),ref)
      return
    }
    const frame=at==null?null:Math.round(at)
    if(force||frame!==frameIndex){
      frameIndex=frame
      draw($('ref'),frame==null?null:decode(clip,frame))
    }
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
    const nextMove=form.moves[idx+1]
    const fixed=watching||locked||!!run,playing=!!run&&!run.paused
    const flow=options.flow&&!watching
    text('count','동작 '+(idx+1)+' / '+form.moves.length)
    text('mode',mode(options))
    $('mode').disabled=fixed
    $('mode').setAttribute('aria-label',mode(options)+(fixed?'':' · '+(options.flow?'한 동작씩':'이어서')+' 연습으로 바꾸기'))
    $('bar').max=form.moves.length
    text('move',name)
    $('move').classList.toggle('long',name.length>18)
    $('direction').innerHTML=direction(dir)
    text('stance',stance)
    text('upcoming',nextMove?'다음 · '+nextMove[2]:'마지막 동작이에요.')
    text('goal','합격 기준 '+options.pass+'점')
    $('speed').hidden=!flow
    $('normal').disabled=$('slow').disabled=playing
    $('normal').setAttribute('aria-pressed',!slow)
    $('slow').setAttribute('aria-pressed',slow)
    $('again').hidden=!(flow&&run)
    $('prev').hidden=$('next').hidden=!!run
    $('prev').disabled=idx===0||!!run
    $('next').disabled=!!run
    text('next',nextMove?'다음 동작':'결과 보기')

    const step=steps[idx],record=watching?null:local()
    // The scoring target never follows the animated reference.
    ref=!watching&&step.canScore?record||decode(clip,clip.marks[idx]):null
    if(!record)releaseDemo()
    $('ref').hidden=watching
    paintReference(true)
    paintLive()
    text('filmLabel',watching?'자세 연습':'시범 영상')
    $('filmMode').setAttribute('aria-pressed',watching)
    $('filmMode').disabled=!!run
    $('replay').hidden=watching||step.start==null||!!run
    text('replay',preview?'멈추기':'다시 보기')
    $('noRef').hidden=step.start!=null||watching
    text('noRef',loading?'시범을 불러오고 있어요.':error?'시범을 열지 못했어요. 순서와 방향을 따라 해요.':'순서와 방향을 따라 해요.\n교사 시범을 불러오면 비교할 수 있어요.')
    $('refName').hidden=watching
    text('refName',record?'교사 시범':'기준 자세')
    $('credit').innerHTML=watching?'<a href="'+videos[form.id]+'" target="_blank" rel="noopener noreferrer">국기원 · YouTube에서 열기 ↗</a><br>영상에 맞춰 다음 동작을 눌러 주세요.':record?'선생님이 지정한 자세예요. 이 탭에서만 쓸 수 있어요.':clip?credit:'처음 바라본 쪽을 정면으로 표시해요.'
    $('loadRef').disabled=playing
    $('on').disabled=!!live||playing
    let action=complete?'다시 비교':'비교 시작'
    if(run)action=playing?'일시정지':'이어 하기'
    else if(watching)action='자세 연습'
    else if(flow)action='처음부터 끝까지'
    else if(!ref)action='교사 기준 지정'
    else if(!live?.ready)action='카메라 켜기'
    text('run',action)
    $('run').disabled=loading||!!(live&&!live.ready)
    $('run').classList.toggle('stop',playing)
    updateReading()
  }
  function updateReading(){
    const flow=options.flow
    const result=run?run.best:watching?null:scores[idx]
    const countdown=run&&run.elapsed<0
    const duration=flow?steps[idx].duration:singleMs
    const remaining=run&&!countdown&&ref&&live?.ready?Math.ceil((duration-run.elapsed)/1000):null
    $('bar').value=idx+(run?Math.max(0,Math.min(1,run.elapsed/duration)):1)
    text('parts',result?result.parts.map((v,i)=>['팔','다리','몸통'][i]+' '+Math.round(v)).join(' · '):'')
    let score='— 점'
    if(countdown)score=Math.ceil(-run.elapsed/1000)+'초'
    else if(result)score=result.score+'점'
    else if(remaining)score=remaining+'초'
    else if(run&&(!ref||!live?.ready))score='미측정'
    text('score',score)
    let hint
    if(watching)hint='시범을 보며 따라 해요. 비교하려면 자세 연습을 눌러 주세요.'
    else if(run?.paused)hint=live?.ready?'잠시 멈췄어요.':'잠시 멈췄어요. 카메라를 켜야 점수를 잴 수 있어요.'
    else if(countdown)hint=live?.ready?'전신이 보이게 준비해 주세요.':'곧 시작해요. 카메라가 꺼져 있어 미측정으로 남아요.'
    else if(flow&&!live?.ready)hint=run?'카메라가 꺼져 있어 미측정으로 남아요.':'카메라를 먼저 켜면 비교할 수 있어요. 끄고 시작하면 미측정으로 남아요.'
    else if(!ref)hint='기준이 없어 미측정으로 남아요. 순서와 방향을 따라 해요.'
    else if(run)hint=flow&&run.elapsed<steps[idx].sampleFrom?'시범을 따라 해요.':(result&&!flow?remaining+'초 더 ':'')+'마지막 자세를 유지해요.'
    else if(result)hint=feedback(result)
    else if(complete)hint='전신이 보이게 다시 해 보세요.'
    else if(!live?.ready)hint='카메라를 켜면 시범과 내 자세를 비교해요.'
    else hint=flow?'첫 동작부터 이어서 연습해요.':'시범과 같은 방향으로 서 주세요.'
    if(guide())hint+=' 노란 점선은 목표 자세, 주황색은 방향이 다른 곳이에요.'
    text('hint',hint)
  }
  function schedule(){
    if(raf==null&&active&&(live?.ready||preview||(run&&!run.paused)))raf=requestAnimationFrame(frame)
  }
  function frame(now){
    raf=null
    if(!active)return
    if(run&&!run.paused)advance(now)
    if(preview){
      preview.elapsed=Math.max(0,now-preview.start)*.7
      if(preview.elapsed>=steps[idx].motion)stopPreview()
      else paintReference()
    }
    if(live?.ready)recognize(now)
    schedule()
  }
  function stopPreview(){
    if(!preview)return
    preview=null
    paintReference(true)
    text('replay','다시 보기')
  }
  function replay(){
    if(preview){stopPreview();return}
    if(!active||run||watching||steps[idx].start==null)return
    preview={start:performance.now(),elapsed:0}
    text('replay','멈추기')
    paintReference(true)
    schedule()
  }
  function pause(){
    stopPreview()
    if(!run||run.paused)return
    run.paused=true
    run.samples=[]
    render()
    focusRun()
  }
  function goto(n,review=false){
    if(!active||!form.moves[n])return
    if(live&&!live.ready)disconnect()
    preview=run=null
    idx=n
    if(review&&!locked&&options.flow){
      options.flow=false
      buildPlan()
    }
    complete=false
    render()
    if(!watching)focusRun()
  }
  function finish(){
    preview=run=null
    player(false)
    disconnect()
    render()
    showResult({scores,summary:summary(scores,form.moves.length,options.pass)})
  }
  function next(){
    if(!active||run)return
    if(idx===form.moves.length-1)finish()
    else goto(idx+1)
  }
  function setSpeed(value){
    if(!active||watching||!options.flow||slow===value||(run&&!run.paused))return
    stopPreview()
    const old=steps[idx]
    slow=value
    buildPlan()
    // Preserve progress within the movement or its final hold, not the countdown.
    if(run&&run.elapsed>=0){
      const step=steps[idx]
      run.elapsed=run.elapsed<old.motion
        ?run.elapsed/old.motion*step.motion
        :step.motion+(run.elapsed-old.motion)/(old.duration-old.motion)*(step.duration-step.motion)
    }
    render()
  }
  function startRun(){
    preview=null
    if(options.flow){idx=0;resetScores()}
    complete=false
    run={start:performance.now()+countdownMs,elapsed:-countdownMs,paused:false,samples:[],best:null}
    render()
    focusRun()
    schedule()
  }
  function timed(){
    if(!active||$('run').disabled||document.hidden)return
    if(run){
      if(!run.paused){pause();return}
      run.start=performance.now()-run.elapsed
      run.paused=false
      render()
      focusRun()
      schedule()
      return
    }
    if(watching){$('filmMode').click();return}
    if(!options.flow){
      if(!ref){$('loadRef').click();return}
      if(!live?.ready){on();return}
    }
    startRun()
  }
  function advance(now){
    run.elapsed=Math.max(run.elapsed,now-run.start)
    if(!options.flow&&run.elapsed>=singleMs){
      scores[idx]=run.best
      run=null
      complete=true
      render()
      focusRun()
      return
    }
    // Carry over partial frames and whole skipped steps without shifting the clock.
    const previous=idx
    while(options.flow&&run.elapsed>=steps[idx].duration){
      scores[idx]=run.best
      if(idx===steps.length-1){finish();return}
      run.start+=steps[idx].duration
      run.elapsed=now-run.start
      run.samples=[]
      run.best=null
      idx++
    }
    if(idx!==previous)render()
    else{
      paintReference()
      updateReading()
    }
  }
  function sample(now){
    if(!run||run.paused||!ref)return
    const step=steps[idx]
    const from=options.flow?step.sampleFrom:0
    const until=options.flow?step.duration:singleMs
    if(run.elapsed<from||run.elapsed>=until)return
    if(now-run.last>550)run.samples=[]
    run.last=now
    run.samples.push(measure(me,ref))
    if(run.samples.length>3)run.samples.shift()
    const best=bestWindow(run.samples)
    if(best&&(!run.best||best.score>run.best.score)){
      run.best=best
      updateReading()
    }
  }
  function recognize(now){
    if(video.readyState<2||now-live.last<65||live.time===video.currentTime)return
    const {videoWidth,videoHeight}=video
    if(!videoWidth||!videoHeight)return
    live.time=video.currentTime
    live.last=now
    try{
      const scale=Math.min(1,960/Math.max(videoWidth,videoHeight))
      const width=Math.round(videoWidth*scale),height=Math.round(videoHeight*scale)
      if(liveFrame.width!==width)liveFrame.videoWidth=liveFrame.width=width
      if(liveFrame.height!==height)liveFrame.videoHeight=liveFrame.height=height
      liveContext.drawImage(video,0,0,width,height)
      me=live.model.detect(liveFrame)
    }
    catch{off('자세 인식에 문제가 생겼어요. 카메라를 다시 켜 주세요.');return}
    paintLive()
    text('camState',!me?'한 명만 전신이 보이게 서 주세요.':usable(me)?'자세를 인식했어요.':'손목과 발목까지 보여 주세요.')
    sample(now)
  }
  function disconnect(message='전신이 보이게 서 주세요.'){
    const old=live
    live=me=null
    old?.stream?.getTracks().forEach(t=>t.stop())
    video.srcObject=null
    if(liveFrame.width)liveFrame.videoWidth=liveFrame.width=0
    if(liveFrame.height)liveFrame.videoHeight=liveFrame.height=0
    panel.classList.remove('ready')
    drawLive($('me'),null)
    $('camWait').hidden=false
    $('off').hidden=true
    $('on').disabled=false
    text('cameraInfo',message)
    text('camState','')
    old?.model?.close()
  }
  function off(message){
    disconnect(message)
    if(!active)return
    if(run&&!run.paused)pause()
    else render()
  }
  function cameraError(name){
    switch(name){
      case 'NotAllowedError':
      case 'SecurityError':return '카메라가 차단됐어요. 주소창의 사이트 설정에서 카메라를 허용한 뒤 다시 켜 주세요.'
      case 'NotFoundError':
      case 'OverconstrainedError':return '카메라를 찾지 못했어요. 연결을 확인해 주세요.'
      case 'NotSupportedError':return '이 브라우저에서는 카메라를 지원하지 않아요.'
      case 'NotReadableError':
      case 'AbortError':return '카메라를 쓰는 다른 앱을 닫고 다시 켜 주세요.'
      default:return '카메라를 켜지 못했어요. 브라우저 설정을 확인해 주세요.'
    }
  }
  async function on(){
    if(!active||document.hidden||live||(run&&!run.paused))return
    if(!navigator.mediaDevices?.getUserMedia){
      off('이 환경에서는 카메라를 지원하지 않아요. 보안 연결과 브라우저를 확인해 주세요.')
      return
    }
    const current=live={last:-Infinity}
    text('cameraInfo','카메라와 자세 인식을 준비하고 있어요.')
    $('off').hidden=false
    render()
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:960},height:{ideal:540},facingMode:'user'}})
      if(live!==current){stream.getTracks().forEach(t=>t.stop());return}
      current.stream=stream
      const track=stream.getVideoTracks()[0]
      if(!track||track.readyState==='ended'){off('카메라를 다시 연결해 주세요.');return}
      track.addEventListener('ended',()=>{if(live===current)off('카메라를 다시 연결해 주세요.')},{once:true})
      video.srcObject=stream
      await video.play()
    }catch(e){
      if(live===current)off(cameraError(e.name))
      return
    }
    if(live!==current)return
    try{current.model=await openTracker()}
    catch{
      if(live===current)off('자세 인식 모델을 불러오지 못했어요. 잠시 후 다시 켜 주세요.')
      return
    }
    if(live!==current){current.model.close();return}
    current.ready=true
    panel.classList.add('ready')
    $('camWait').hidden=true
    render()
    focusRun()
    schedule()
  }
  async function loadClip(f,token){
    try{
      const response=await fetch('/assets/poses/'+f.id+'.json')
      const data=await response.json()
      if(!response.ok||data.marks.length!==f.moves.length||!data.frames.length||!data.indices.length||!(data.fps>0))throw Error('Invalid motion')
      if(token!==epoch)return
      clip=data
    }catch{
      if(token!==epoch)return
      error=true
    }
    loading=false
    buildPlan()
    render()
    if(!watching&&!live&&document.activeElement===document.body)focusRun()
  }
  function mirror(){
    $('practice').classList.toggle('mirrored',$('mirror').checked)
  }
  function open(f,n,s,watch=false){
    if(active)stop()
    active=true
    form=f
    idx=n
    options={...s}
    complete=error=slow=false
    resetScores()
    text('formName',f.name)
    loading=f.id[0]==='t'
    buildPlan()
    mirror()
    player(watch)
    render()
    if(watch)$('on').focus({preventScroll:true})
    else if(!loading)focusRun()
    if(loading)loadClip(f,++epoch)
  }
  function stop(){
    active=false
    epoch++
    cancelAnimationFrame(raf)
    raf=run=preview=null
    disconnect()
    source.release()
    player(false)
    releaseDemo()
    custom.clear()
    scores=[]
    steps=[]
    ref=clip=null
  }
  $('mode').onclick=()=>{
    if(locked||run||watching)return
    stopPreview()
    options.flow=!options.flow
    buildPlan()
    complete=false
    render()
  }
  $('mirror').onchange=mirror
  $('overlay').onchange=()=>{if(active){paintLive();updateReading()}}
  $('normal').onclick=()=>setSpeed(false)
  $('slow').onclick=()=>setSpeed(true)
  $('on').onclick=on
  $('off').onclick=()=>off()
  $('replay').onclick=replay
  $('prev').onclick=()=>goto(idx-1)
  $('next').onclick=next
  $('run').onclick=timed
  $('again').onclick=()=>{
    if(!run||!options.flow||document.hidden)return
    if(live&&!live.ready)disconnect()
    startRun()
  }
  $('filmMode').onclick=()=>{
    if(run)return
    preview=null
    if(live&&!live.ready)disconnect()
    player(!watching)
    complete=false
    render()
    focusRun()
  }
  $('loadRef').onclick=()=>{
    run=preview=null
    player(false)
    off()
    source.open(form,idx)
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden||!active)return
    stopPreview()
    $('film').pause()
    if(watching)player(false)
    off()
  })
  window.addEventListener('pagehide',stop)
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  window.addEventListener('resize',()=>{if(active){paintReference(true);paintLive()}})
  return {open,stop,goto,pause,restart:()=>{if(active){resetScores();goto(0)}},index:()=>idx,enter:timed}
}
