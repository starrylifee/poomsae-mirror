import {openTracker,measure} from './analysis.js'
export function teacherFile($,custom,update){
  const file=$('file'),film=$('film'),index=$('markIndex'),modal=$('source')
  let url,chosen,form,busy=false,token=0
  const say=s=>{$('fileInfo').textContent=s}
  function release(){
    token++;busy=false
    film.pause();film.removeAttribute('src');film.load();film.hidden=true
    if(url)URL.revokeObjectURL(url)
    url=null;chosen=null;file.value='';$('mark').disabled=true
  }
  function info(){
    const n=custom.get(form.id)?.filter(Boolean).length||0
    $('clear').disabled=!n
    return form.name+' · '+n+'개 동작을 지정했어요.'
  }
  function open(f,i){
    form=f;release()
    index.replaceChildren(...f.moves.map((move,n)=>new Option((n+1)+'. '+move[2],n)))
    index.value=i;say(info());modal.showModal();file.focus()
  }
  file.onchange=()=>{
    const selected=file.files[0]
    if(!selected)return
    release();chosen=selected;url=URL.createObjectURL(selected)
    film.src=url;film.hidden=false;say('영상을 열고 있어요.')
  }
  film.onloadeddata=()=>{if(url){$('mark').disabled=false;say('동작을 고르고 마지막 자세에서 영상을 멈춰 주세요.')}}
  film.onerror=()=>{if(url){$('mark').disabled=true;say('열 수 있는 MP4 또는 WebM 파일을 골라 주세요.')}}
  $('mark').onclick=async()=>{
    if(busy||!url)return
    if(film.seeking||film.readyState<2){say('영상이 멈추면 다시 눌러 주세요.');return}
    film.pause()
    const n=+index.value, attempt=token,position=film.currentTime,selectedFile=chosen
    busy=true;$('mark').disabled=true
    const still=document.createElement('canvas')
    const scale=Math.min(1,1280/Math.max(film.videoWidth,film.videoHeight))
    still.width=Math.round(film.videoWidth*scale);still.height=Math.round(film.videoHeight*scale)
    still.getContext('2d').drawImage(film,0,0,still.width,still.height)
    Object.assign(still,{videoWidth:still.width,videoHeight:still.height})
    say('교사 시범에서 자세를 읽고 있어요.')
    let model
    try{
      model=await openTracker(false)
      if(token!==attempt)return
      const pose=model.detect(still)
      if(!measure(pose,pose,false)?.parts.every(Number.isFinite)){say('한 사람의 전신이 보이는 순간을 골라 다시 눌러 주세요.');return}
      const refs=custom.get(form.id)||[]
      refs[n]={...pose,file:selectedFile,time:position};custom.set(form.id,refs)
      index.value=Math.min(n+1,form.moves.length-1)
      say((n+1)+'번 자세를 지정했어요. '+info());update(n)
    }catch{if(attempt===token)say('자세 인식을 준비하지 못했어요. 다시 시도해 주세요.')}
    finally{
      model?.close();still.width=0
      if(token===attempt){busy=false;$('mark').disabled=false}
    }
  }
  $('clear').onclick=()=>{release();custom.delete(form.id);say(info());update()}
  $('sourceClose').onclick=$('done').onclick=()=>modal.close()
  modal.onclose=release
  return {open,release}
}
