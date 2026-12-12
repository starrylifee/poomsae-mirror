import {taegeuk} from './taegeuk.js'
import {dan} from './dan.js'
import {videos,motionSources} from './videos.js'
import {icon,trigram,direction} from './icons.js'
import {key,empty,readClass,encodeClass} from './settings.js'
import {practice} from './practice.js'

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
const session=practice({$,mode,direction,showResult,locked:!!shared})

function screen(name){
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
  $('meta').innerHTML=[f.moves.length+'개 동작',mode(options),'합격 기준 '+options.pass+'점'].join('<em></em>')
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
function start(index=0,watch=false){
  screen('practice')
  session.open(selected,index,options,watch)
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
function showResult({scores,summary}){
  const {score,count,complete,passed}=summary
  const status=!count?'동작을 둘러봤어요':!complete?'일부 동작만 비교했어요':passed?'합격 기준에 도달했어요':'조금 더 연습해 보세요'
  modal('연습 결과','<h3>'+selected.name+' · '+status+'</h3><p>비교한 동작 '+count+' / '+scores.length+'개'+
    (count?' · 평균 '+score+'점':'')+' · 합격 기준 '+options.pass+'점</p><div class="steps results">'+scores.map((r,i)=>'<button data-index="'+i+'"><b>'+(i+1)+'</b><span>'+selected.moves[i][2]+'</span><strong>'+(r?r.score+'점':'미측정')+'</strong></button>').join('')+'</div><button class="primary" id="restart">처음부터 다시 연습</button>')
  $('restart').onclick=()=>{$('modal').close();session.restart()}
  for(const b of $('content').querySelectorAll('[data-index]'))b.onclick=()=>{$('modal').close();session.goto(+b.dataset.index)}
}
$('help').onclick=()=>{
  session.pause()
  modal('이용 방법','<div class="helpText"><h3>1. 품새 고르기</h3><p>품새를 고르고 Enter를 눌러요. 동작 순서에서 연습할 동작을 바로 고를 수도 있어요. 시범 영상은 YouTube 플레이어로 열려요. 영상을 보며 내 자세를 나란히 살펴보세요. 비교하려면 자세 연습을 눌러요.</p><h3>2. 기준 자세 살펴보기</h3><p>태극 품새는 다시 보기로 시범의 관절 움직임을 천천히 볼 수 있어요. 파란 선은 수련자의 왼쪽이에요. 좌우를 반전하지 않으니 수련자의 왼손을 따라 할 때는 내 왼손을 써요.</p><p>기준이 없는 동작은 선생님이 직접 찍은 시범 영상을 불러와요. 동작마다 원하는 순간에 멈추고 이 자세 지정을 누르세요.</p><h3>3. 자세 비교하기</h3><p>주변을 비우고 전신이 보이게 한 명씩 서 주세요. 시범과 같은 방향으로 카메라를 맞춰요. 비교 시작을 누르면 3초 후에 시작해요. 5초 안에 마지막 자세를 잠시 유지해 보세요. 이어서 모드에서는 5초마다 동작이 바뀌어요. 미측정 동작이 있으면 전체 합격 판정을 보류해요.</p><p>화면에 보이는 팔과 다리, 몸통 방향을 비교해요. 거리와 깊이, 힘과 속도는 판단하기 어려워요. 점수는 연습에만 활용해 주세요.</p><h3>수업 링크</h3><p>혼자 연습할 때는 동작 번호 옆에서 연습 방식을 바꿀 수 있어요. 교사 설정에서 고른 품새와 합격 점수, 연습 방식만 링크에 담아요. 교사 영상은 각 기기에서 따로 열어 주세요.</p></div>')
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
  $('modeInfo').textContent=draft.flow?'5초마다 다음 동작으로 넘어가요.':'원하는 때에 다음 동작으로 넘어가요.'
  $('settingInfo').textContent=draft.ids.length?draft.ids.length+'개 선택 · 링크에는 수업 설정만 담아요.':'품새를 하나 이상 골라 주세요.'
  $('save').disabled=$('copy').disabled=!draft.ids.length
}
$('teacher').onclick=()=>{
  screen('settings');draft={...options};$('pass').value=draft.pass;draftView();$('pass').focus();$('pass').select()
}
$('one').onclick=()=>{draft.flow=false;updateSettings()}
$('flow').onclick=()=>{draft.flow=true;updateSettings()}
$('all').onclick=()=>{draft.ids=draft.ids.length===ids.length?[]:ids;draftView()}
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
$('start').onclick=()=>start()
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'&&view!=='home'){home();return}
  if(e.key!=='Enter'||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.target.closest('a,select,video')||e.target.closest('button')&&!e.target.closest('#choices [aria-pressed=true]'))return
  e.preventDefault()
  if(view==='home')start()
  else if(view==='settings')$('save').click()
  else session.enter()
})
window.addEventListener('hashchange',()=>location.reload())
home()
