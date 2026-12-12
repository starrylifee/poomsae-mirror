import {videos} from './videos.js'
import {measure,decode,openTracker,framing} from './analysis.js'
import {draw,drawLive} from './skeleton.js'
import {plan,position} from './timeline.js'
import {feedback,pickReading,summary} from './report.js'
import {teacherFile} from './teacher-file.js'

const countdownMs=3000,singleMs=5000
export const credit='<a target="_blank" rel="noopener noreferrer" href="https://doi.org/10.17632/bjy7vr4xkt.1">QingWei Zheng (2025) · Mendeley Data V1</a> · <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br>정면 관절 좌표를 초당 15장으로 줄여 동작별로 나눴어요.'
export function practice({$,mode,direction,showResult,showViewingResult,locked}) {
  let form,idx=0,options,clip,loading=false,error=false,scores=[],ref=null,me=null
  let active=false,live=null,run=null,preview=null,epoch=0,complete=false
  let watching=false,slow=false,steps=[],raf=null,frameIndex=null
  let teacher=null,body='none',misses=[],failure='',pending=false
  const eligible=()=>!!live?.ready&&live.stream.active&&live.track.readyState==='live'&&
    live.track.enabled&&!live.track.muted&&video.srcObject===live.stream&&!video.paused&&video.readyState>=2&&
    !document.hidden&&(body==='full'||(body==='upper'&&options.allowUpper))
  const moving=()=>!!run&&!run.paused&&!run.suspended
  const hasTarget=()=>options.flow?steps.some(s=>s.canScore):!!ref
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
  const resetScores=()=>{scores=Array(form.moves.length).fill(null);misses=[];failure=''}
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
    const fixed=watching||locked||!!run,playing=moving()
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
    $('normal').disabled=$('slow').disabled=playing&&run.elapsed>=0
    $('normal').setAttribute('aria-pressed',!slow)
    $('slow').setAttribute('aria-pressed',slow)
    $('again').hidden=!(flow&&run)
    $('prev').hidden=$('next').hidden=flow||!!run
    $('prev').disabled=flow||idx===0||!!run
    $('next').disabled=flow||!!run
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
    $('replay').hidden=flow||watching||step.start==null||!!run
    text('replay',preview?'멈추기':'다시 보기')
    $('noRef').hidden=step.start!=null||watching
    text('noRef',loading?'시범을 불러오고 있어요.':error?'시범을 열지 못했어요. 순서와 방향을 따라 해요.':'순서와 방향을 따라 해요.\n교사 시범을 불러오면 비교할 수 있어요.')
    $('refName').hidden=watching
    text('refName',record?'교사 시범':'기준 자세')
    $('credit').innerHTML=watching?'<a href="'+videos[form.id]+'" target="_blank" rel="noopener noreferrer">국기원 · YouTube에서 열기 ↗</a><br>영상에 맞춰 다음 동작을 눌러 주세요.':record?'선생님이 지정한 자세예요. 이 탭에서만 쓸 수 있어요.':clip?credit:'처음 바라본 쪽을 정면으로 표시해요.'
    $('loadRef').disabled=playing
    controls()
    updateReading()
  }
  function controls(){
    const setup=!watching&&!run&&(options.flow||!!live)
    text('myLabel',setup?'자리 잡기':'내 자세')
    $('on').hidden=!!live
    $('on').disabled=!!live
    $('again').disabled=!eligible()
    let action=complete?'다시 비교':'비교 시작'
    if(run?.suspended)action='자동 일시정지'
    else if(run)action=run.paused?'이어 하기':'일시정지'
    else if(watching)action='자세 연습'
    else if(!hasTarget()&&!loading)action=error?'시범 다시 불러오기':'교사 기준 지정'
    else if(!live)action=options.flow?'카메라 대기 중':'카메라 켜기'
    else if(!eligible())action=live.ready?'인식 대기 중':'카메라 준비 중'
    else if(options.flow)action='연습 시작'
    text('run',action)
    $('run').disabled=loading||!!run?.suspended||!!(run?.paused&&!eligible())||
      (!run&&!watching&&hasTarget()&&(options.flow||!!live)&&!eligible())
    $('run').classList.toggle('stop',moving())
  }
  function updateReading(){
    const flow=options.flow
    const result=run?run.best:watching?null:scores[idx]
    const countdown=run&&run.elapsed<0
    $('practice').dataset.state=!run?'waiting':run.paused?'paused':run.suspended?'suspended':countdown?'countdown':'playing'
    const duration=flow?steps[idx].duration:singleMs
    const remaining=run&&!countdown&&ref&&live?.ready?Math.ceil((duration-run.elapsed)/1000):null
    $('bar').value=run?idx+Math.max(0,Math.min(1,run.elapsed/duration)):flow?0:idx+1
    const parts=result?.parts.map((v,i)=>v==null?'':['팔','다리','몸통'][i]+' '+Math.round(v)).filter(Boolean)
    if(result?.upper)parts.unshift('상체만')
    text('parts',parts?.join(' · ')||'')
    let score='— 점'
    if(run?.suspended)score='잠시 멈춤'
    else if(countdown)score=Math.ceil(-run.elapsed/1000)+'초'
    else if(result)score=result.score+'점'
    else if(remaining)score=remaining+'초'
    else if(run&&!ref)score='기준 없음'
    text('score',score)
    let hint
    if(watching)hint='시범을 보며 따라 해요. 비교하려면 자세 연습을 눌러 주세요.'
    else if(run?.paused)hint='잠시 멈췄어요.'
    else if(run?.suspended)hint=(!live?'카메라를 켜 주세요. ':body==='upper'?'전신이 필요해요. ':'')+'다시 보이면 이어서 해요.'
    else if(!loading&&!hasTarget())hint=error?'기준 자세를 다시 불러와 주세요.':'교사 시범에서 기준 자세를 지정해 주세요.'
    else if(!live&&result)hint=feedback(result)
    else if(!live)hint=flow?'카메라에 몸이 보여야 연습을 시작해요.':'카메라를 켜면 자세를 비교해요.'
    else if(pending&&(!live.ready||body==='none'))hint='어깨와 팔이 보이면 3초 뒤에 시작해요.'
    else if(!eligible()&&(!run||countdown))hint=body==='upper'?'이 수업은 전신이 보여야 시작할 수 있어요.':'어깨와 팔이 보이게 자리를 잡아 주세요.'
    else if(countdown)hint=body==='upper'?'상체만 보여도 괜찮아요. 팔을 따라 움직여요.':'곧 시작해요. 시범을 따라 해요.'
    else if(!ref)hint='이 동작은 기준 자세가 없어요.'
    else if(run)hint=run.elapsed<steps[idx].motion?'시범을 따라 해요.':'마지막 자세를 잠시 유지해요.'
    else if(result)hint=feedback(result)
    else if(complete)hint='카메라를 보고 다시 해 보세요.'
    else if(body==='upper')hint='상체만 채점할 수 있어요. 준비하면 시작해요.'
    else hint=flow?'준비하면 연습 시작을 눌러 주세요.':'시범과 같은 방향으로 서 주세요.'
    if(guide()&&!run?.suspended)hint+=' 노란 점선에 맞춰 보세요.'
    text('hint',hint)
  }
  function schedule(){
    if(raf==null&&active&&(live?.ready||preview))raf=requestAnimationFrame(frame)
  }
  function suspend(){
    if(!moving())return
    run.suspended=true
    render()
  }
  function frame(now){
    raf=null
    if(!active)return
    if(live?.ready){
      if(live.track.readyState!=='live'||!live.stream.active||video.srcObject!==live.stream){
        off('카메라를 다시 연결해 주세요.')
      }else if(!live.track.enabled||live.track.muted||video.paused||video.readyState<2){
        lost()
      }else{
        if(video.currentTime===live.time&&now-live.last>600)lost()
        if(recognize(now))tick(now)
      }
    }
    if(preview){
      preview.elapsed=Math.max(0,now-preview.start)*.7
      if(preview.elapsed>=steps[idx].motion)stopPreview()
      else paintReference()
    }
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
    if(!active||run||watching||options.flow||steps[idx].start==null)return
    preview={start:performance.now(),elapsed:0}
    text('replay','멈추기')
    paintReference(true)
    schedule()
  }
  function pause(){
    stopPreview()
    if(!run||run.paused)return
    run.paused=true
    run.suspended=false
    render()
    focusRun()
  }
  function goto(n,review=false){
    if(!active||!form.moves[n])return
    if(live&&!live.ready)disconnect()
    pending=false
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
    const viewed=watching
    const reason=!steps.some(s=>s.canScore)?'reference':body==='upper'&&!options.allowUpper?'upper':
      misses.includes('absent')?'absent':failure||(!live?'off':body==='none'?'absent':'skipped')
    failure=reason
    preview=run=null
    player(false)
    disconnect()
    render()
    if(viewed){showViewingResult();return}
    showResult({scores,reason,missing:steps.map(s=>!s.canScore),summary:summary(scores,form.moves.length,options.pass)})
  }
  function next(){
    if(!active||run||(options.flow&&!watching))return
    if(idx===form.moves.length-1)finish()
    else goto(idx+1)
  }
  function setSpeed(value){
    if(!active||watching||!options.flow||slow===value||(moving()&&run.elapsed>=0))return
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
  function startRun(now){
    if(!active||loading||watching||!hasTarget()||!eligible()||document.querySelector('dialog[open]'))return
    pending=false
    preview=null
    if(options.flow){idx=0;resetScores()}
    complete=false
    run={last:now,elapsed:-countdownMs,paused:false,suspended:false,best:null}
    render()
    focusRun()
    schedule()
  }
  // Only a fresh, recognized video frame may advance the practice clock.
  // Never charge the countdown or movement for time spent out of view.
  function tick(now){
    if(!eligible()){suspend();return}
    if(!run){
      if(pending)startRun(now)
      return
    }
    if(run.paused)return
    if(run.suspended){
      run.suspended=false
      run.last=now
      render()
    }
    // A slow inference can deliver a fresh frame late. Don't skip a movement.
    const delta=Math.min(600,Math.max(0,now-run.last))
    run.last=now
    advance(delta)
    sample()
  }
  function timed(){
    if(!active||$('run').disabled||document.hidden)return
    if(run){
      if(run.suspended)return
      if(!run.paused){pause();return}
      if(!eligible())return
      run.last=performance.now()
      run.paused=false
      render()
      focusRun()
      schedule()
      return
    }
    if(watching){$('filmMode').click();return}
    if(!hasTarget()){
      if(error){loading=true;render();loadClip(form,++epoch)}
      else $('loadRef').click()
      return
    }
    if(!live){on();return}
    startRun(performance.now())
  }
  function advance(delta){
    if(run.elapsed<0&&run.elapsed+delta>=0)$('normal').disabled=$('slow').disabled=true
    run.elapsed+=delta
    if(!options.flow&&run.elapsed>=singleMs){
      saveStep()
      run=null
      complete=true
      render()
      focusRun()
      return
    }
    const previous=idx
    while(options.flow&&run.elapsed>=steps[idx].duration){
      saveStep()
      if(idx===steps.length-1){finish();return}
      run.elapsed-=steps[idx].duration
      run.best=null
      idx++
    }
    if(idx!==previous)render()
    else{
      paintReference()
      updateReading()
    }
  }
  function saveStep(){
    scores[idx]=run.best
    misses[idx]=run.best||!ref?null:'absent'
  }
  function sample(){
    if(!moving()||run.elapsed<0||!ref)return
    const reading=measure(me,ref,options.allowUpper)
    const motion=options.flow?steps[idx].motion:Math.min(2600,steps[idx].motion)
    run.best=pickReading(run.best,reading,run.elapsed,motion)
  }
  function setBody(value){
    body=value
    $('camState').dataset.frame=body
    text('camState',body==='full'?'전신이 보여요':body==='upper'?
      '다리가 안 보여요 · 뒤로 물러나요':'사람이 안 보여요')
    controls()
    updateReading()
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
    catch{off('자세 인식에 문제가 생겼어요. 카메라를 다시 켜 주세요.','model');return}
    paintLive()
    const state=framing(me)
    if(body!==state)setBody(state)
    return true
  }
  function lost(){
    if(me){
      me=null
      paintLive()
      setBody('none')
    }
    suspend()
  }
  function disconnect(message='팔과 어깨가 보이게 자리를 잡아 주세요.'){
    pending=false
    body='none'
    delete $('camState').dataset.frame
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
  function off(message,reason='off'){
    failure=reason
    disconnect(message)
    if(!active)return
    if(moving())suspend()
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
    if(!active||document.hidden||live||moving())return
    pending=options.flow&&!watching&&!run
    if(!navigator.mediaDevices?.getUserMedia){
      off('이 환경에서는 카메라를 지원하지 않아요. 보안 연결과 브라우저를 확인해 주세요.')
      return
    }
    failure=''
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
      current.track=track
      track.addEventListener('mute',()=>{if(live===current)lost()})
      track.addEventListener('ended',()=>{if(live===current)off('카메라를 다시 연결해 주세요.')},{once:true})
      video.srcObject=stream
      await video.play()
    }catch(e){
      if(live===current)off(cameraError(e.name))
      return
    }
    if(live!==current)return
    text('cameraInfo','자세 인식 모델을 불러오고 있어요.')
    try{current.model=await openTracker()}
    catch{
      if(live===current)off('자세 인식 모델을 불러오지 못했어요. 잠시 후 다시 켜 주세요.','model')
      return
    }
    if(live!==current){current.model.close();return}
    current.ready=true
    panel.classList.add('ready')
    $('camWait').hidden=true
    setBody('none')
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
    error=!clip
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
    if(options.flow&&!watch)on()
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
    pending=options.flow&&(loading||hasTarget())
    if(pending&&!live)on()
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
    if(!run||!options.flow||document.hidden||run.suspended)return
    startRun(performance.now())
  }
  $('filmMode').onclick=()=>{
    if(run)return
    preview=null
    if(live&&!live.ready)disconnect()
    pending=false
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
  return {open,stop,goto,pause,restart:()=>{if(active){resetScores();goto(0);if(hasTarget())on()}},index:()=>idx,enter:timed}
}
