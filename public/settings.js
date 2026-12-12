export const key='poomsae.class.v1'
export const empty=ids=>({ids,pass:80,flow:false})
export function readClass(ids,value){
  if(typeof value!=='string'||!/^[td][1-9](?:-[td][1-9])*\.(?:100|[1-9]\d?)\.[01]$/.test(value))return null
  const [allowed,pass,mode]=value.split('.')
  const active=ids.filter(id=>allowed.split('-').includes(id))
  return active.length&&Number.isInteger(+pass)&&+pass>0&&+pass<=100&&['1','0'].includes(mode)
    ?{ids:active,pass:+pass,flow:mode==='1'}:null
}
export const encodeClass=s=>[s.ids.join('-'),s.pass,s.flow?1:0].join('.')
