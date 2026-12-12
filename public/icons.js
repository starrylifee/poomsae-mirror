const lines={
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.25Q12 12 12 14M12 17v.1',
  settings:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  arrow:'M3 12h18m-8-8 8 8-8 8',back:'M15 5l-7 7 7 7',close:'M5 5l14 14M5 19 19 5',
  play:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M10 8l6 4-6 4z',
  external:'M5 19 19 5M6 5h13v13',
  list:'M4 5h.3M9 5h12M4 12h.3M9 12h12M4 19h.3M9 19h12',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6',
  camera:'M4 6h4l2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  folder:'M2 7q0-3 3-3h5l2 3h7q3 0 3 3v8q0 2-2 2H4q-2 0-2-2zM2 10h20',
  link:'M9 15l6-6M7 11l-2 2a4 4 0 0 0 6 6l2-2M11 7l2-2a4 4 0 0 1 6 6l-2 2',
  up:'M12 21V3M4 11l8-8 8 8'
}
export const icon=(name,angle=0)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path transform="rotate('+angle+' 12 12)" d="'+lines[name]+'"/></svg>'
export function trigram(n) {
  const bits=['000','100','010','110','001','101','011','111'][n]
  return '<svg viewBox="0 0 40 28" fill="currentColor" aria-hidden="true">'+[...bits].map((b,i)=>
    '<path transform="translate(0 '+i*11+')" d="'+(b==='1'?'M0 0h17v6H0zM23 0h17v6H23z':'M0 0h40v6H0z')+'"/>').join('')+'</svg>'
}
export function direction(name){
  const angles={'왼쪽':-90,'오른쪽':90,'정면':0,'뒤쪽':180,'왼쪽 앞':-45,'오른쪽 앞':45,'왼쪽 뒤':-135,'오른쪽 뒤':135}
  return (Object.hasOwn(angles,name)?icon('up',angles[name]):icon('help'))+name
}
