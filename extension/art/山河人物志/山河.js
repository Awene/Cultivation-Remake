const worldPages={舆图:worldAtlas.page,历练:questBook.page,消息:newsView.page,制造:craftDesk.page,战况:battleView.page}
function worldMenu(){
  return '<nav aria-label="山河见闻" class="world">'+Object.keys(worldPages).map(k=>
    button('world:'+k,icon(k)+k,expanded(view.world===k),view.scene==='fight'&&k==='战况'?'lit':'')
  ).join('')+'</nav>'
}
function region(list){
  if(view.world==='战况')return '<section class="interior region battleRegion" aria-label="战况">'+battleView.page(list)+'</section>'
  return `<section class="interior region" aria-label="${view.world}">${worldPages[view.world](list)}
    <div class="back">${button('back',icon('up')+'收起'+view.world+'，返回人物')}</div></section>`
}
// 两个方向共用收卷的时间曲线。展开时反向播放，旧人物页留在纸面之下。
const rollTiming={duration:280,easing:'cubic-bezier(.36,.05,.42,1)'}
function prepareWorldRoll(opening,name){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!book.animate)return
  const first=book.querySelector(opening?':scope > .personNav':':scope > .region')
  if(!first)return
  // 连点同一页签时，从当前帧折返。
  const previous=book.querySelector('.worldOpening,.worldRoll>.region')?.getAnimations()[0]
  const resume=previous?.id===name?rollTiming.duration-previous.currentTime:0
  previous?.cancel()
  const top=first.offsetTop
  const labels=[...book.querySelectorAll('.location>*')].map(el=>({x:el.offsetLeft,y:el.offsetTop,h:el.offsetHeight}))
  const pages=opening?[...book.querySelectorAll(':scope > :is(.personNav,.stage,.sheetNav)')]:null
  const height=book.clientHeight-top
  return ()=>{
    const menu=book.querySelector('nav.world')
    const nextTop=menu.offsetTop+menu.offsetHeight
    const section=opening?book.querySelector(':scope > .region'):first
    const personHeight=opening?height:book.clientHeight-nextTop
    const layer=document.createElement('div')
    if(opening){
      layer.className='worldUnder'
      layer.inert=true
      layer.append(...pages)
      section.classList.add('worldOpening')
    }else{
      layer.className='worldRoll'
      layer.style.height=personHeight+'px'
      section.inert=true
      layer.append(section)
    }
    menu.after(layer)
    section.style.animation='none'
    const timing={...rollTiming,direction:opening?'reverse':'normal'}
    const play=(el,frames)=>{
      const motion=el.animate(frames,!opening&&el===section?{...timing,fill:'forwards'}:timing)
      if(resume>0)motion.currentTime=resume
      return motion
    }
    if(Math.abs(top-nextTop)>1)rollHeading(top,nextTop,labels,opening,play)
    // 纸面滑过页签边缘时裁掉上半截。卷尾按两页实际高度的差值一起移动。
    const shown={transform:'translateY(0)',clipPath:'inset(0 0 0)'}
    const hidden={transform:'translateY(-100%)',clipPath:'inset(100% 0 0)'}
    const difference=personHeight-section.offsetHeight
    if(Math.abs(difference)>1){
      if(opening){
        shown.marginBottom='0px'
        hidden.marginBottom=difference+'px'
      }else{
        const foot=book.lastElementChild
        const gap=parseFloat(getComputedStyle(foot).marginBottom)
        play(foot,[{marginBottom:gap-difference+'px'},{marginBottom:gap+'px'}])
      }
    }
    const roll=play(section,[shown,hidden])
    roll.id=name
    roll.onfinish=roll.oncancel=()=>{
      layer.remove()
      section.classList.remove('worldOpening')
    }
  }
}
// 短窗口的交锋页使用紧凑卷首，页签与时地随纸面一起移动。
function rollHeading(top,nextTop,labels,opening,animate){
  const banner=book.querySelector('.landscape')
  const change=top-nextTop
  const play=(el,frames)=>animate(el,opening?frames.reverse():frames)
  play(banner,[{height:banner.offsetHeight+change+'px'},{height:banner.offsetHeight+'px'}])
  banner.querySelectorAll('.location>*').forEach((el,i)=>{
    const x=labels[i].x-el.offsetLeft,y=labels[i].y-el.offsetTop,scale=labels[i].h/el.offsetHeight
    const before={transform:'translate('+x+'px,'+y+'px) scale('+scale+')',transformOrigin:'top left'}
    const after={transform:'none',transformOrigin:'top left'}
    if(el.matches('span')){
      const [compact,normal]=opening?[after,before]:[before,after]
      animate(el,[{...compact,opacity:1},{...compact,offset:.18,opacity:0},
        {...normal,offset:.68,opacity:0},{...normal,opacity:1}])
    }else play(el,[before,after])
  })
}
