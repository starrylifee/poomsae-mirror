import {taegeuk} from './taegeuk.js'
import {dan} from './dan.js'
import {videos,motionSources} from './videos.js'
import {icon,trigram,direction} from './icons.js'
import {key,empty,readClass,encodeClass} from './settings.js'
import {practice,credit} from './practice.js'
import {demoViewer} from './viewer.js'
import {highlights} from './report.js'

const $=id=>document.getElementById(id)
const all=[...taegeuk,...dan],ids=all.map(f=>f.id)
const local=()=>{try{return localStorage.getItem(key)}catch{return null}}
const shared=readClass(ids,new URLSearchParams(location.hash.slice(1)).get('class'))
let options=shared||readClass(ids,local())||empty(ids), selected, draft, view
const external=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+icon('external')+'</a>'
const mode=s=>s.flow?'이어서':'한 동작씩'
const byId=id=>all.find(f=>f.id===id)
const focus=el=>el.focus({preventScroll:true})
const enabled=f=>options.ids.includes(f.id)
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const session=practice({$,mode,direction,showResult,showViewingResult,locked:!!shared})

$('viewerCredit').innerHTML=credit
const viewer=demoViewer($,direction,showViewingResult)

function screen(name){
  if(view==='viewer')viewer.stop()
  if(view==='practice')session.stop()
  view=name
  for(const section of document.querySelectorAll('main>section'))section.hidden=section.id!==name
  $('teacher').hidden=name==='settings'||!!shared
  scrollTo(0,0)
}
function choose(f,refocus=false){
  selected=f
  const isDan=f.id[0]==='d'
  for(const [button,items] of [[$('kup'),taegeuk],[$('dan'),dan]]){
    button.hidden=!items.some(enabled)
    button.setAttribute('aria-pressed',items.includes(f))
    button.onclick=()=>choose(items.find(enabled))
  }
  $('title').textContent=f.name
  $('meta').innerHTML=[f.moves.length+'개 동작',shared&&mode(options),'합격 기준 '+options.pass+'점'].filter(Boolean).join('<em></em>')
  $('whole').hidden=!!shared&&!shared.flow
  $('start').hidden=!!shared&&shared.flow
  $('demoOnly').hidden=isDan
  $('watch').onclick=()=>start(0,true)
  const choices=$('choices')
  choices.replaceChildren()
  for(const item of (isDan?dan:taegeuk).filter(enabled)){
    const button=document.createElement('button')
    button.innerHTML=(isDan?'<span class="blackbelt" aria-hidden="true"></span>':trigram(taegeuk.indexOf(item)))+item.name
    button.setAttribute('aria-pressed',item===f)
    button.onclick=()=>choose(item,true)
    choices.append(button)
    if(refocus&&item===f)focus(button)
  }
}
function home(){
  screen('home')
  choose(selected&&enabled(selected)?selected:all.find(enabled))
}
function start(index=0,watch=false,flow=options.flow){
  screen('practice')
  session.open(selected,index,{...options,flow:shared?.flow??flow},watch)
}

function modal(title,html) {
  $('dialogTitle').textContent=title
  $('content').innerHTML=html
  $('modal').showModal()
  $('content').scrollTop=0
}
$('close').onclick=()=>$('modal').close()
function list(){
  session.pause()
  modal(selected.name+' 동작 순서','<div class="links">'+external(selected.source,'동작 출처')+external(videos[selected.id],'공식 영상')+
    (motionSources[selected.id]?external(motionSources[selected.id],'공공누리 3D'):'')+'</div><p>화살표는 동작을 마칠 때 보는 방향이에요. 처음 바라본 쪽이 정면이에요.</p><div class="steps">'+
    selected.moves.map(([dir,stance,title],i)=>'<button data-index="'+i+'"><b>'+(i+1)+'</b><span>'+direction(dir)+'</span><span>'+stance+'</span><strong>'+title+'</strong></button>').join('')+'</div>')
  for(const b of $('content').querySelectorAll('button')){
    const n=+b.dataset.index
    b.onclick=()=>{$('modal').close();view==='practice'?session.goto(n):start(n)}
    if(view==='practice'&&session.index()===n){b.classList.add('current');b.scrollIntoView({block:'center'})}
  }
}
function showViewingResult(){
  modal('시범 보기','<div class="row resultTop"><h3>'+selected.name+' · 시범만 봤어요</h3>'+
    '<button id="viewerDone" class="primary">품새 다시 고르기</button></div>')
  $('viewerDone').onclick=()=>{$('modal').close();home()}
}
function showResult({scores,summary,reason,missing}){
  const {score,count,complete,passed}=summary
  const {best,retry}=highlights(scores)
  const upper=scores.filter(s=>s?.upper).length
  const messages={
    skipped:'아직 연습을 시작하지 않았어요. 자리를 잡고 연습을 시작해 보세요.',
    off:'카메라가 꺼져 있었어요. 카메라를 켜고 다시 해 보세요.',
    absent:'몸이 화면에 안 보였어요. 어깨와 팔이 화면에 들어오게 자리를 잡아 주세요.',
    upper:'상체만 보였어요. 이 수업에서는 전신이 보여야 점수를 매길 수 있어요.',
    reference:'기준 자세가 없어요. 교사 시범에서 자세를 지정해 주세요.',
    model:'자세 인식을 시작하지 못했어요. 카메라를 다시 켜 주세요.'
  }
  const status=!count?messages[reason]:!complete?'모든 동작을 측정하면 합격 여부를 알 수 있어요.':passed?'합격 기준에 도달했어요.':'조금 더 연습해 보세요.'
  function card(label,i){
    if(i===null)return ''
    return '<button data-index="'+i+'"><b>'+label+' · '+scores[i].score+'점</b><span>'+(i+1)+'번 '+selected.moves[i][2]+'</span></button>'
  }
  const title=count?'평균 '+score+'점':'미측정'
  const action=count?'처음부터 다시 연습':'자리 잡고 다시 하기'
  const detail='<p>측정한 동작 '+count+' / '+scores.length+'개 · 합격 기준 '+options.pass+'점</p>'+
    (upper?'<p class="scope">상체만 채점한 동작 '+upper+'개</p>':'')+
    '<p class="status">'+status+'</p>'+
    (count?'<div class="highlights">'+card('가장 잘한 동작',best)+card('다시 연습할 동작',retry)+'</div>':'')+
    '<div class="steps results">'+scores.map((r,i)=>{
      const label=r?(r.upper?'<small>상체만</small>':'')+r.score+'점':missing[i]?'기준 없음':'미측정'
      return '<button data-index="'+i+'"><b>'+(i+1)+'</b><span>'+selected.moves[i][2]+'</span><strong>'+label+'</strong></button>'
    }).join('')+'</div>'
  modal('연습 결과','<div class="row resultTop"><h3>'+selected.name+' · '+title+'</h3>'+
    '<button class="primary" id="restart">'+action+'</button></div>'+detail)
  $('restart').onclick=()=>{$('modal').close();session.restart()}
  for(const b of $('content').querySelectorAll('[data-index]'))b.onclick=()=>{$('modal').close();session.goto(+b.dataset.index,true)}
}
$('help').onclick=()=>{
  if(view==='viewer')viewer.pause()
  else session.pause()
  modal('이용 방법',`<div class="helpText">
    <h3>1. 연습 방식을 골라요</h3>
    <p>품새를 고르고 ‘처음부터 끝까지’나 ‘한 동작씩’을 눌러요. 한 동작씩 연습할 때는 ‘동작 순서’에서 원하는 동작으로 바로 갈 수 있어요.</p>
    <p>홈에서 스페이스바(Space)나 Enter를 누르면 설정한 방식으로 시작해요. 연습 중에는 같은 키로 잠시 멈추거나 이어서 할 수 있어요.</p>
    <h3>2. 파란 선을 내 왼쪽으로 따라 해요</h3>
    <p>파란 선은 왼팔과 왼다리예요. 시범에서 파란 팔을 들면 내 왼팔을 들어요. 처음 바라본 곳이 정면이에요. 화살표는 그 정면을 기준으로 동작을 마칠 때 내가 볼 방향이에요.</p>
    <p>거울 모드를 켜면 내 카메라 영상과 관절선, 기준 자세와 교사 시범이 모두 좌우로 바뀌어요. YouTube 시범 영상은 그대로예요. 거울 모드는 점수에 영향을 주지 않아요.</p>
    <h3>3. 마지막 자세를 잠시 유지해요</h3>
    <p>‘처음부터 끝까지’를 누르면 카메라를 요청해요. 몸이 보이면 3초 뒤에 연습을 시작해요. 책상 앞에서는 상체만 보여도 괜찮아요. 선생님이 상체 채점을 끄면 전신이 보여야 해요. 카메라 없이 순서를 익히려면 첫 화면에서 ‘시범만 보기’를 눌러요.</p>
    <p>주변에 움직일 공간을 확보해 주세요. ‘시범 겹쳐 보기’를 켜면 마지막 자세가 노란 점선으로 보여요. 주황색으로 표시된 팔과 다리의 방향을 맞춰 보세요.</p>
    <p>화면에서 벗어나면 연습을 잠시 멈춰요. 다시 보이면 이어서 해요. 카메라를 껐다면 먼저 켜 주세요. ‘처음부터 끝까지’에서는 시범 길이에 맞춰 다음 동작으로 넘어가요. ‘느리게’를 누르면 동작마다 연습 시간이 1.5배로 늘어나요. ‘한 동작씩’에서는 남은 시간 안에 마지막 자세를 잡아 주세요.</p>
    <p>동작을 하는 동안 시범의 끝 자세에 가깝고 관절이 잘 보이는 순간을 골라요. 다리가 안 보이면 팔과 몸통만 비교해요. 모든 동작을 측정해야 합격 여부를 알 수 있어요. 점수는 화면 속 팔과 다리, 몸통의 방향을 비교한 연습용이에요.</p>
    <h3>선생님과 같이 연습할 때</h3>
    <p>수업 링크를 열면 선생님이 정한 품새와 연습 방식, 채점 기준으로 연습해요. 혼자 연습할 때는 동작 번호 옆에서 연습 방식을 바꿀 수 있어요.</p>
    <p>교사 시범은 기기마다 따로 불러와요. 마지막 자세에서 영상을 멈추고 ‘이 자세 지정’을 누르면 그 동작은 선생님이 정한 자세로 비교해요.</p>
  </div>`)
}
function draftView(){
  $('allowed').innerHTML=[taegeuk,dan].map(group=>'<div>'+group.map(f=>'<button data-form="'+f.id+'" aria-pressed="'+draft.ids.includes(f.id)+'">'+f.name+'</button>').join('')+'</div>').join('')
  $('allowed').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const id=b.dataset.form
    draft.ids=draft.ids.includes(id)?draft.ids.filter(x=>x!==id):[...draft.ids,id]
    b.setAttribute('aria-pressed',draft.ids.includes(id))
    updateSettings()
  })
  updateSettings()
}
function updateSettings(){
  $('all').textContent=draft.ids.length===ids.length?'모두 해제':'모두 선택'
  $('one').setAttribute('aria-pressed',!draft.flow)
  $('flow').setAttribute('aria-pressed',draft.flow)
  $('modeInfo').textContent=draft.flow?'시범 속도에 맞춰 처음부터 끝까지 이어서 연습해요.':'원하는 때에 다음 동작으로 넘어가요.'
  $('allowUpper').checked=draft.allowUpper
  $('settingInfo').textContent=draft.ids.length?draft.ids.length+'개 선택 · 링크에는 수업 설정만 담아요.':'품새를 하나 이상 골라 주세요.'
  $('save').disabled=$('copy').disabled=!draft.ids.length
}
$('teacher').onclick=()=>{
  screen('settings');draft={...options};$('pass').value=draft.pass;draftView();$('pass').focus();$('pass').select()
}
$('one').onclick=()=>{draft.flow=false;updateSettings()}
$('flow').onclick=()=>{draft.flow=true;updateSettings()}
$('all').onclick=()=>{draft.ids=draft.ids.length===ids.length?[]:ids;draftView()}
$('allowUpper').onchange=()=>{draft.allowUpper=$('allowUpper').checked}
$('pass').oninput=updateSettings
function valid(){
  draft.pass=$('pass').valueAsNumber
  if(!$('pass').checkValidity()){$('settingInfo').textContent='합격 기준을 1~100 사이의 정수로 입력해 주세요.';$('pass').focus();return false}
  return !!draft.ids.length
}
$('copy').onclick=async()=>{
  if(!valid())return
  const link=location.origin+location.pathname+'#class='+encodeClass(draft)
  try{await navigator.clipboard.writeText(link);$('settingInfo').textContent='현재 설정으로 수업 링크를 복사했어요.'}
  catch{modal('수업 링크 복사','<p>선택한 링크를 복사해 주세요.</p><input id="share" readonly aria-label="수업 링크">');$('share').value=link;$('share').select()}
}
$('save').onclick=()=>{
  if(!valid())return
  options=draft
  try{localStorage.setItem(key,encodeClass(options))}catch{modal('이 탭에 적용했어요','<p>브라우저에서 저장을 허용하면 다음에도 이 설정을 쓸 수 있어요.</p>')}
  home()
}
$('brand').onclick=$('back').onclick=$('discard').onclick=home
$('sequence').onclick=$('steps').onclick=list
$('viewerBack').onclick=home
$('demoOnly').onclick=()=>{screen('viewer');viewer.open(selected)}
$('whole').onclick=()=>start(0,false,true)
$('start').onclick=()=>start(0,false,false)
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'&&view!=='home'){home();return}
  if((e.key!=='Enter'&&e.key!==' ')||e.altKey||e.ctrlKey||e.metaKey)return
  const target=e.target
  if(e.repeat){
    if(!target.closest('input,textarea,select,video,[contenteditable]'))e.preventDefault()
    return
  }
  if(view==='settings'){
    if(e.key==='Enter'&&target===$('pass')){e.preventDefault();$('save').click()}
    return
  }
  if(target.closest('a,input,textarea,select,video,[contenteditable]'))return
  const button=target.closest('button')
  if(button&&button!==$('run')&&!button.matches('#choices [aria-pressed=true]'))return
  e.preventDefault()
  if(view==='home')start()
  else if(view==='viewer')$('viewerToggle').click()
  else if(view==='practice'&&!$('run').disabled)session.enter()
})
window.addEventListener('hashchange',()=>location.reload())
home()
