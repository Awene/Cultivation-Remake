// 原图等比浮在人物页上，保留图片自带的背景，透明区域只用于返回。
const gallery=(()=>{
  const shell=document.querySelector('#gallery')
  const control=(key,title,content)=>`<button type="button" data-tool="${key}" title="${title}" aria-label="${title}">${content}</button>`
  shell.innerHTML=`<div class="canvas"><img width="800" height="1000" draggable="false" alt=""></div>
    <footer><h2></h2>${control('less','缩小',icon('minus'))}<output>100%</output>
    ${control('more','放大',icon('plus'))}
    ${control('return','返回人物',icon('close'))}</footer>`
  const frame=shell.querySelector('.canvas'), image=frame.querySelector('img')
  let pic=image
  const ctl=k=>shell.querySelector('[data-tool="'+k+'"]')
  const points=new Map()
  let scale=1, x=0, y=0, fitWidth=0, fitHeight=0, box, lastTap, moved=false
  const clamp=(v,m)=>Math.max(-m,Math.min(m,v))
  function paint(){
    if(!box)return
    x=clamp(x,Math.max(0,(fitWidth*scale-box.width)/2))
    y=clamp(y,Math.max(0,(fitHeight*scale-box.height)/2))
    pic.style.transform=`translate(${x}px,${y}px) scale(${scale})`
    shell.querySelector('output').value=num(Math.round(scale*100))+'%'
    ctl('less').disabled=scale<=1
    ctl('more').disabled=scale>=8
    frame.classList.toggle('zoomed',scale>1)
  }
  let motion=null,closing=false,entering=false
  // 还原卡面 cover 缩放、偏移和裁边。只动画同一张原图，不改变长宽比。
  function travel(back,done){
    const source=document.querySelector('.likeness .painting')
    const window=source?.closest('.paintingWindow')||source
    if(!box||!window||source.src!==pic.src||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return}
    const r=window.getBoundingClientRect()
    if(!r.width||!r.height){done();return}
    const css=getComputedStyle(source)
    const [u,v]=css.objectPosition.split(' ').map(n=>parseFloat(n)/100)
    const z=Math.max(r.width/box.width,r.height/box.height)*(Number(css.getPropertyValue('--fz'))||1)
    const w=box.width-r.width/z,h=box.height-r.height/z
    const dx=r.left-box.left-w*u*z,dy=r.top-box.top-h*v*z
    const start={transform:'translate('+dx+'px,'+dy+'px) scale('+z+')',
      clipPath:'inset('+[h*v,w*(1-u),h*(1-v),w*u].map(n=>Math.max(0,n)+'px').join(' ')+')',opacity:.68}
    const end={transform:'none',clipPath:'inset(0px)',opacity:1}
    const timing={duration:back?220:285,easing:back?'cubic-bezier(.45,0,.48,1)':'cubic-bezier(.2,.75,.26,1)'}
    const path=frame.animate(back?[end,start]:[start,end],timing)
    const toolbar=shell.querySelector('footer').animate({opacity:back?[1,0,0]:[0,0,1]},timing)
    const animations=[path,toolbar]
    if(back&&scale>1)animations.push(pic.animate([{transform:pic.style.transform},{transform:'none'}],timing))
    motion={path,animations}
    path.onfinish=()=>{motion=null;done()}
  }
  function finishMotion(){
    if(!motion||closing)return
    motion.path.onfinish=null
    for(const a of motion.animations)a.cancel()
    motion=null
  }
  function measure(){
    if(!shell.open||motion||closing)return
    // 随行剪影与试画由独立方形画位组成，上传的图片保留原始宽高比。
    const width=pic===image?image.naturalWidth:1,height=pic===image?image.naturalHeight:1
    if(!width||!height)return
    shell.style.setProperty('--aspect',width/height)
    box=frame.getBoundingClientRect()
    const a=Math.min(box.width/width,box.height/height)
    fitWidth=a*width;fitHeight=a*height
    pic.style.width=fitWidth+'px';pic.style.height=fitHeight+'px'
    paint()
    if(entering){
      entering=false
      travel(false,measure)
    }
  }
  function zoom(level,dx=0,dy=0){
    if(closing)return
    finishMotion()
    const next=Math.min(8,Math.max(1,level))
    x=dx+(x-dx)*next/scale
    y=dy+(y-dy)*next/scale
    scale=next
    paint()
  }
  function show(p,plate=''){
    if(shell.open||(!plate&&!publicFace(p)?.src))return
    closing=false;entering=true
    lastTap=null;scale=1;x=y=0;box=null
    shell.querySelector('h2').textContent=p.rawName
    const label=p.rawName+'立绘'
    const back=view.tab==='随行'?'返回随行':'返回人物'
    ctl('return').title=back
    ctl('return').setAttribute('aria-label',back)
    if(plate){
      pic=document.createElement('div')
      pic.className='galleryPlate'
      pic.setAttribute('role','img')
      pic.setAttribute('aria-label',label)
      pic.innerHTML=plate
      frame.replaceChildren(pic)
    }else{
      image.alt=label
      image.src=publicFace(p).src
    }
    shell.showModal()
    measure()
    ctl('return').focus({preventScroll:true})
  }
  function hide(){
    if(!shell.open||closing)return
    points.clear()
    entering=false
    function close(){
      motion=null;closing=false
      shell.close()
      if(pic!==image){frame.replaceChildren(image);pic=image}
      image.removeAttribute('src')
      document.querySelector('[data-key="portrait"],[data-key="allyZoom"]')?.focus({preventScroll:true})
    }
    closing=true
    if(motion){
      motion.path.onfinish=close
      for(const animation of motion.animations)animation.reverse()
    }else travel(true,close)
  }
  function exit(){
    if(closing)return
    if(history.state?.artPage){history.back();return}
    view.portrait=false;hide();reflect()
  }
  shell.addEventListener('cancel',event=>{event.preventDefault();exit()})
  shell.addEventListener('click',event=>{
    const tool=event.target.closest('button')?.dataset.tool
    if(tool==='return'||event.target===shell)exit()
    if(tool==='more')zoom(scale*1.5)
    if(tool==='less')zoom(scale/1.5)
  })
  shell.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return
    switch(event.key){
      case '+':case '=':zoom(scale*1.5);break
      case '-':zoom(scale/1.5);break
      case '0':zoom(1);break
      case 'ArrowLeft':x+=60;break
      case 'ArrowRight':x-=60;break
      case 'ArrowUp':y+=60;break
      case 'ArrowDown':y-=60;break
      default:return
    }
    event.preventDefault();paint()
  })
  const local=e=>({x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2})
  frame.addEventListener('wheel',e=>{
    e.preventDefault()
    if(!box)return
    const at=local(e)
    zoom(scale*Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),180)*.0025),at.x,at.y)
  },{passive:false})
  function center(){
    const [a,b]=points.values()
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:{...a,d:0}
  }
  frame.addEventListener('pointerdown',e=>{
    if(e.button!==0||!box||points.size===2||closing)return
    finishMotion()
    frame.setPointerCapture(e.pointerId)
    points.set(e.pointerId,local(e))
    moved=points.size>1
    if(moved)lastTap=null
  })
  frame.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId))return
    const a=center()
    points.set(e.pointerId,local(e))
    const b=center()
    if(a.d&&b.d)zoom(scale*b.d/a.d,a.x,a.y)
    x+=b.x-a.x;y+=b.y-a.y
    moved ||= Math.hypot(b.x-a.x,b.y-a.y)>1
    paint()
  })
  frame.addEventListener('pointerup',e=>{
    if(!points.delete(e.pointerId)||moved)return
    const at=local(e)
    if(lastTap&&e.timeStamp-lastTap.t<340&&Math.hypot(at.x-lastTap.x,at.y-lastTap.y)<30){
      zoom(scale>1?1:2.5,at.x,at.y);lastTap=null
    }else lastTap={...at,t:e.timeStamp}
  })
  frame.addEventListener('lostpointercapture',e=>points.delete(e.pointerId))
  new ResizeObserver(measure).observe(frame)
  image.addEventListener('load',measure)
  return {show,hide,active:()=>shell.open,open(){
    view.portrait=true
    const url=new URL(location.href), params=new URLSearchParams(url.hash.slice(1))
    params.set('portrait','1');url.hash=params.toString()
    try{history.pushState({artPage:true},'',url)}catch{}
    show(valley.cast(view.scene,view.local).find(p=>p.id===view.person))
  }}
})()
