import { createActor } from './actor.mjs'
import { playInk } from './ink.mjs'

// 树下听雨。人物、火光与雨水共用画稿像素坐标和同一条时间轴。
const W=2264,H=3248
const pools=[
  [84,2780,47,5],[211,2811,22,4],[274,3039,34,4],[316,3071,24,4],
  [432,3027,37,6],[538,3155,64,8]
]

// 远雨在树干、人物和坐石之后，近处只留稀疏的几道。树冠边缘另有落水。
function rainField(){
  const mask=new Path2D()
  mask.rect(0,0,W,H)
  mask.addPath(new Path2D(
    'M0 0H2264V183Q2015 202 1710 94Q1590 140 1480 117L1350 304Q1170 289 1092 249'+
    'Q1000 352 814 391Q571 465 486 667L295 1048L170 1575L0 1780V593L328 478L409 270L419 102L598 60L610 183L546 358L868 270L1044 70L1250 94L1254 0Z'))
  mask.addPath(new Path2D(
    'M0 1860Q300 1512 502 1320Q700 1180 923 1063L961 841L1020 752L988 644L1078 567'+
    'L1190 695L1220 623L1260 719Q1510 836 1363 1110L1466 1156L1460 1422L1581 1549'+
    'L1544 1666L1812 1956L1970 2310L2051 2401L1954 2604L2182 2859L2167 2927L1924 2881'+
    'L1640 3093L1270 3248H0Z'))
  return mask
}

// 雨丝的头部接光，尾端逐渐变细。三层分别用不同焦距、落速和曝光长度。
function streak(soft){
  const c=document.createElement('canvas')
  c.width=24;c.height=128
  const g=c.getContext('2d'),light=g.createLinearGradient(0,0,0,128)
  light.addColorStop(0,'rgba(204,231,238,0)')
  light.addColorStop(.69,'rgba(218,242,247,.73)')
  light.addColorStop(.98,'#f7ffff')
  if(soft)g.filter='blur(2.5px)'
  g.fillStyle=light
  g.beginPath()
  g.moveTo(12,0);g.lineTo(17,121);g.quadraticCurveTo(12,132,7,121);g.fill()
  return c
}

function makeRain(ctx){
  const mask=rainField(),fine=streak(false),near=streak(true)
  const rand=(a,b)=>a+Math.random()*(b-a)
  const layers=[
    {count:232,speed:1540,width:3.5,length:53,opacity:.56},
    {count:108,speed:2820,width:4.6,length:96,opacity:.57},
    {count:21,speed:4660,width:7.4,length:153,opacity:.39}
  ]
  function reset(p){
    p.x=rand(-180,W+180);p.y=rand(-220,-10)
    p.scale=rand(.68,1.26);p.light=rand(.32,1);p.wind=rand(-.017,.017)
  }
  for(const layer of layers)layer.drops=Array.from({length:layer.count},()=>{
    const p={};reset(p);p.y=rand(0,H);return p
  })
  const splashes=pools.map(([x,y,rx,ry])=>({x,y,rx,ry,age:rand(-.9,.4)}))
  const branches=[[785,371],[933,341],[1432,301],[146,1571],[229,2292],[1111,2622],[1855,2627]]
    .map(([x,y])=>({x,y,age:rand(-2,.44)}))

  function impact(p,dt){
    p.age+=dt
    if(p.age>.58 || p.hitX===undefined){
      p.age=rand(-1.4,-.05)
      p.hitX=p.x+rand(-p.rx,p.rx);p.hitY=p.y+rand(-p.ry,p.ry)
      p.size=rand(.7,1.18)
    }
    const t=p.age
    if(t<0)return
    const x=p.hitX,y=p.hitY
    ctx.strokeStyle='#e4faff'
    if(t<.07){
      ctx.lineWidth=3.1;ctx.globalAlpha=.65
      ctx.beginPath();ctx.moveTo(x,y-295+3200*t);ctx.lineTo(x,y-224+3200*t);ctx.stroke()
      return
    }
    const a=(t-.07)/.51
    ctx.lineWidth=2.8;ctx.globalAlpha=.76*(1-a)**2
    for(let i=0;i<2;i++){
      const r=(1-(1-a)**2)*(51-i*18)*p.size
      ctx.beginPath();ctx.ellipse(x,y,r,r*.19,-.04,.26+i*2,5.85+i*2);ctx.stroke()
    }
    if(a>.4)return
    ctx.fillStyle='#fffbe9'
    for(let i=-2;i<=2;i++){
      const lift=(27+15*Math.cos(i*4+p.x))*p.size
      ctx.beginPath()
      ctx.arc(x+i*47*a,y-lift*4*a*(1-a*2.5),3.7-6*a,0,Math.PI*2);ctx.fill()
    }
  }

  return (time,dt)=>{
    const gust=-.037+.042*Math.sin(time*.83)+.012*Math.sin(time*1.83)
    for(const [i,layer] of layers.entries()){
      ctx.save()
      if(i===0)ctx.clip(mask,'evenodd')
      for(const p of layer.drops){
        const dy=dt*layer.speed*p.scale
        const angle=(p.x/W-.55)*.21+gust+p.wind
        p.y+=dy;p.x+=dy*angle
        if(p.y>H+190)reset(p)
        // 树下雨势稍疏，脸和眼睛前尽量保持清透。
        const distance=((p.x-1215)/380)**2+((p.y-969)/370)**2
        const shelter=.22+.78*Math.min(1,distance)
        const len=p.scale*layer.length
        const w=p.scale*layer.width
        ctx.globalAlpha=p.light*layer.opacity*shelter
        ctx.save()
        ctx.translate(p.x,p.y);ctx.transform(1,0,angle,1,0,0)
        ctx.drawImage(i===2?near:fine,-w,-len,w*2,len)
        ctx.restore()
      }
      ctx.restore()
    }
    ctx.fillStyle='#eaffff';ctx.strokeStyle='#d3e9ed'
    for(const p of branches){
      p.age+=dt
      if(p.age>.53)p.age=rand(-3.3,-.55)
      if(p.age<0)continue
      const t=p.age,y=p.y+3260*t*t
      ctx.globalAlpha=.65*(1-t/.53)
      ctx.lineWidth=3
      ctx.beginPath();ctx.moveTo(p.x,y-t*134);ctx.lineTo(p.x,y);ctx.stroke()
      ctx.beginPath();ctx.ellipse(p.x,y,4,5+t*11,0,0,2*Math.PI);ctx.fill()
    }
    for(const p of splashes)impact(p,dt)
    ctx.globalAlpha=1
  }
}

const css=`
:host{display:block;margin:0 auto;isolation:isolate;max-width:100%;width:min(100%,var(--cover-width,58dvh),69.7044dvh);line-height:0}
button{all:unset;display:block;position:relative;width:100%;aspect-ratio:2264/3248;overflow:hidden;
  background:#192726;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-tap-highlight-color:transparent}
button:disabled{cursor:default}
button:focus-visible{outline:2px solid #fff4ce;outline-offset:-4px}
img,canvas,button::after{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.weather{z-index:1}
button::after{content:"";background:linear-gradient(0deg,rgba(7,16,17,.66),rgba(11,19,18,.23) 7%,transparent 16%)}
span{position:absolute;z-index:2;left:50%;top:94.4%;width:max-content;text-align:center;pointer-events:none;
  transform:scale(.5) translate(-50%,-100%);transform-origin:0 0;
  font:400 clamp(26px,3.48dvh,34px)/1.55 "KaiTi","楷体","Kaiti SC","STKaiti","FangSong",serif;
  letter-spacing:.26em;text-indent:.26em;color:#f7f3e8;white-space:nowrap;
  text-shadow:0 2px 6px #0a0d0b,0 0 12px #0a100ed9}
@media(hover:hover) and (pointer:fine){
  button:not([data-touch]):not([data-pointing]):not(:focus-visible) span{opacity:0}
  button:not([data-touch])::after{opacity:.48}
}
button[data-pointing] span{
  left:0;top:0;transform:translate3d(var(--tip-x),var(--tip-y),0) scale(.5);
  text-shadow:0 1px 3px #12140d,0 2px 7px #071311,0 0 15px #0c1512;
}
button:focus-visible span{color:#fff}
button[data-washing] span{opacity:0}
`

export function createRainCover({src,eyelids,backdrop,footwear,enter,failed}){
  const host=document.createElement('div')
  host.className='remake-rain-cover'
  const root=host.attachShadow({mode:'open'})
  const sheet=document.createElement('style')
  sheet.textContent=css
  const button=document.createElement('button')
  button.type='button'
  button.setAttribute('aria-label','点击以进入自定义开局')
  button.setAttribute('aria-haspopup','dialog')
  button.innerHTML='<img alt="" width="2264" height="3248" draggable="false"><canvas class="weather" aria-hidden="true"></canvas><canvas class="actor" hidden aria-hidden="true"></canvas><span>点击以进入</span>'
  root.append(sheet,button)
  const image=button.querySelector('img'),canvas=button.querySelector('canvas')
  const ctx=canvas.getContext('2d')
  const actor=createActor(button.querySelector('.actor'),image,eyelids,backdrop,footwear)
  const hint=button.querySelector('span')
  let width=0,height=0,hintWidth=0,hintHeight=0
  function metrics(){
    width=button.clientWidth;height=button.clientHeight
    hintWidth=hint.offsetWidth/2;hintHeight=hint.offsetHeight/2
  }
  function leave(){
    actor.pointer.x=actor.pointer.y=0
    actor.wake.leave()
    button.removeAttribute('data-pointing')
  }
  function point(e){
    if(covered || disposed)return
    if(e.pointerType==='touch'){
      leave()
      button.setAttribute('data-touch','')
      return
    }
    if(!width)metrics()
    if(!width || !height)return
    button.removeAttribute('data-touch')
    const x=e.offsetX,y=e.offsetY
    const left=x+hintWidth+23<width?x+16:x-hintWidth-16
    const top=y+hintHeight+27<height?y+19:y-hintHeight-12
    hint.style.setProperty('--tip-x',Math.max(5,Math.min(width-hintWidth-5,left))+'px')
    hint.style.setProperty('--tip-y',Math.max(5,Math.min(height-hintHeight-5,top))+'px')
    button.setAttribute('data-pointing','')
    if(!frame)return
    actor.pointer.x=Math.max(-1,Math.min(1,2*(x/width-.54)))
    actor.pointer.y=Math.max(-1,Math.min(1,2*(y/height-.3)))
    actor.wake.touch(x/width,y/height)
  }
  button.onpointerenter=button.onpointermove=point
  button.onpointerleave=button.onpointercancel=leave
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let washing=false,cancelInk
  let paint,frame=0,last=0,seconds=0,visible=false,covered=false,loaded=false,disposed=false
  function tick(now){
    frame=requestAnimationFrame(tick)
    if(last && now-last<20)return
    const dt=last?Math.min(.05,(now-last)/1000):0
    last=now;seconds+=dt
    ctx.clearRect(0,0,W,H)
    actor.paint(ctx,seconds,dt)
    paint(seconds,dt)
  }
  function resize(){
    const width=Math.max(1,Math.min(1200,Math.round(button.clientWidth*Math.max(1.5,Math.min(devicePixelRatio||1,2)))))
    if(canvas.width===width)return
    canvas.width=width
    canvas.height=Math.round(width*H/W)
    ctx?.setTransform(width/W,0,0,canvas.height/H,0,0)
  }
  function update(){
    let enabled=true
    try{enabled=localStorage.getItem('remake-opening-effects')!=='off'}catch{}
    const play=ctx && enabled && !reduced.matches && loaded && visible && (!covered || washing) && !document.hidden && !disposed
    button.toggleAttribute('data-rain',Boolean(play))
    if(play && !frame){
      resize()
      paint??=makeRain(ctx)
      frame=requestAnimationFrame(tick)
    }else if(!play && frame){
      cancelAnimationFrame(frame)
      actor.release()
      last=frame=0
      ctx.clearRect(0,0,W,H)
    }
  }
  const size=new ResizeObserver(()=>{
    metrics()
    resize()
  })
  size.observe(button);size.observe(hint)
  const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update()})
  intersection.observe(host)
  document.addEventListener('visibilitychange',update)
  reduced.addEventListener('change',update)
  image.onload=()=>{loaded=true;update()}
  image.onerror=()=>{if(!disposed)failed?.()}
  image.src=src
  button.onclick=e=>{
    e.stopPropagation()
    if(covered || disposed)return
    const box=button.getBoundingClientRect()
    const x=e.detail?e.clientX:box.left+box.width/2
    const y=e.detail?e.clientY:box.top+box.height/2
    const animate=Boolean(frame && !reduced.matches && box.width)
    const dialog=enter(animate)
    if(!dialog)return
    covered=true;leave()
    if(animate){
      washing=true
      const drop={x,y,width:box.width,time:0}
      button.toggleAttribute('data-washing',true)
      actor.wake.strike((x-box.left)/box.width,(y-box.top)/box.height,drop)
      cancelInk=playInk(dialog,drop,reduced,()=>{
        button.removeAttribute('data-washing')
        washing=false
        update()
      })
    }
    update()
    dialog.addEventListener('close',()=>{
      cancelInk?.();cancelInk=null
      covered=false
      if(!disposed){update();button.focus({preventScroll:true})}
    },{once:true})
  }
  return {host,button,destroy(){
    disposed=true;cancelInk?.();update()
    size.disconnect();intersection.disconnect()
    document.removeEventListener('visibilitychange',update)
    reduced.removeEventListener('change',update)
    host.remove()
  }}
}
