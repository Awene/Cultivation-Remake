window.syncTheme=dark=>{
  view.night=dark
  draw(document.activeElement?.dataset.key==='night'?'night':'')
}
for(const name of port.images){
  document.documentElement.style.setProperty('--art-'+name.split('.')[0],'url("'+port.media(name)+'")')
}
function resize(){
  port.resize(Math.max(440,Math.ceil(book.getBoundingClientRect().height)+4))
}
new ResizeObserver(resize).observe(book)
illustrations.ready.then(()=>{
  view.night=RemakeTheme.dark
  const notice=port.deletionNotice?.()||''
  draw(port.focus||'',notice)
  if(notice)showFeedback()
  resize()
}).catch(port.error)
