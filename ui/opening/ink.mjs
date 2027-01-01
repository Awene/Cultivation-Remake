// 落水 → 墨色沿纸纤维洇开 → 月下的画从流雾中显出。
// 遮罩放在 dialog 的顶层。下方仍是原画和实际开局，不做网页截图或第二份人物贴图。
const clamp=x=>Math.max(0,Math.min(1,x))
function soft(x){
  const u=clamp(x)
  return u*u*(3-2*u)
}

// 只在进场时算一次纸纹。不同尺度的噪声分别决定毛边、墨色和散雾方向。
function paper(){
  const grain=Float32Array.from({length:128*128},()=>Math.random()*2-1)
  return (x,y)=>{
    const i=Math.floor(x),j=Math.floor(y)
    const a=soft(x-i),b=soft(y-j)
    const l=i&127,r=(i+1)&127,t=(j&127)*128,d=((j+1)&127)*128
    return (grain[t+l]*(1-a)+grain[t+r]*a)*(1-b)+(grain[d+l]*(1-a)+grain[d+r]*a)*b
  }
}

// 先是淡淡的水渍，边沿沉积青墨，中心由松石绿逐渐透出月白。
function colors(){
  const ramp=new Uint8ClampedArray(1024*4)
  const keys=[
    [0,178,218,223,0],[25,194,228,226,68],[48,42,83,84,122],
    [78,12,37,44,224],[114,39,78,82,255],[165,84,130,128,255],
    [208,161,191,183,255],[273,215,226,211,255],[349,244,238,210,255],
    [431,219,230,219,255],[540,160,191,189,255],[652,230,232,212,255],
    [769,242,237,215,255],[911,186,210,205,255],[1023,227,233,218,255]
  ]
  for(let i=1;i<keys.length;i++){
    const a=keys[i-1],b=keys[i]
    for(let j=a[0];j<=b[0];j++){
      const t=soft((j-a[0])/(b[0]-a[0]))
      for(let k=0;k<4;k++)ramp[j*4+k]=a[k+1]+t*(b[k+1]-a[k+1])
    }
  }
  return new Uint32Array(ramp.buffer)
}

function makeWash(ctx,point){
  const {width:w,height:h}=ctx.canvas
  const cx=point.x*w/innerWidth,cy=point.y*h/innerHeight
  const far=Math.hypot(Math.max(cx,w-cx),Math.max(cy,h-cy))
  const field=ctx.createImageData(w,h),rgba=field.data
  const pixels=new Uint32Array(rgba.buffer),tones=colors(),noise=paper()
  const spread=new Int16Array(w*h),mist=new Int16Array(w*h),ink=new Int16Array(w*h)
  const scale=5/Math.min(w,h)
  let row=0
  function prepare(end){
    for(;row<end;row++){
      const y=row
      for(let x=0,k=row*w;x<w;x++,k++){
        const dx=x-cx,dy=y-cy
        const r=Math.sqrt(dx*dx+dy*dy)/far
        const u=x*scale,v=y*scale
        const a=noise(u,v),b=noise(u*2.5+a,v*2.5+a)
        const c=noise(u*6+b,v*6+a),f=noise(u*17+c,v*17+b)
        const tooth=Math.random()-.5
        const bleed=a*.48+b*.28+c*.15+f*.07+tooth*.04
        spread[k]=Math.round(555*r+Math.min(1,r*7)*bleed*130)
        const cloud=noise(u*.74+a,v*2.2+u*.55+b*.45)
        ink[k]=105*cloud+35*c+18*f+12*tooth
        mist[k]=Math.round(342*x/w+119*y/h+82*cloud+85*bleed)
      }
    }
  }
  // 延续树下的微光。只让少数金屑随湿润的墨缘浮起，雾散即隐。
  const flecks=Array.from({length:Math.min(125,Math.ceil(w*h/2300))},()=>{
    const x=Math.random()*w,y=Math.random()*h
    return {x,y,at:Math.floor(y)*w+Math.floor(x),r:.25+Math.random()**3*1.36}
  })
  return (t,reveal)=>{
    // 水波先行，用最初几帧分批铺好纸纹。
    if(row<h)prepare(Math.min(h,row+Math.ceil(h/8)))
    if(t<=.17){
      ctx.clearRect(0,0,w,h)
      return
    }
    if(row<h)prepare(h)
    const u=clamp((t-.17)/.93)
    const front=Math.round(830*u*(.38+.62*u))
    const wind=Math.round(reveal*1120)-180
    for(let k=0;k<pixels.length;k++){
      const depth=front-spread[k]
      if(depth<=0){pixels[k]=0;continue}
      const drift=ink[k]*clamp((depth-116)/170)
      const shade=Math.min(1023,depth+drift+reveal*76)|0
      pixels[k]=tones[shade]
      if(reveal>0)rgba[4*k+3]=255*soft(1+(mist[k]-wind)/300)
    }
    ctx.putImageData(field,0,0)
    ctx.save()
    ctx.fillStyle='#ffedb9'
    for(const p of flecks){
      const age=(front-spread[p.at]-46)/385
      if(age<=0 || age>=1)continue
      ctx.globalAlpha=.84*soft(age/.28)*soft((1-age)/.72)
      ctx.beginPath()
      ctx.arc(p.x+4*age,p.y-12*age*p.r,p.r,0,Math.PI*2)
      ctx.fill()
    }
    ctx.restore()
  }
}

// 与原画中水面折射共用波速，水纹过画框后余光仍然可见。
function wave(ctx,point,t){
  const gain=soft(t/.07)*(1-soft((t-.37)/.5))
  if(gain<=0)return
  ctx.save()
  ctx.scale(ctx.canvas.width/innerWidth,ctx.canvas.height/innerHeight)
  ctx.translate(point.x,point.y)
  const width=point.width,r=width*t*(.64+1.04*t)
  for(const [radius,strength] of [[r,1],[r-width*(.036+t*.086),.65],[r-width*(.075+t*.15),.28]]){
    if(radius<3)continue
    const band=Math.min(radius,width*.043)
    const g=ctx.createRadialGradient(0,0,radius-band,0,0,radius+band)
    g.addColorStop(0,'#d8fff800')
    g.addColorStop(.27,'#eefde83d')
    g.addColorStop(.45,'#1638396b')
    g.addColorStop(.53,'#fff8dfb8')
    g.addColorStop(.58,'#eaffff53')
    g.addColorStop(1,'#c9f0fe00')
    ctx.globalAlpha=gain*strength*.73
    ctx.fillStyle=g
    const bound=radius+band
    ctx.fillRect(-bound,-bound,2*bound,2*bound)
  }
  ctx.restore()
}

export function playInk(dialog,point,reduced,stopRain){
  const frame=dialog.querySelector('iframe')
  const layer=document.createElement('canvas')
  layer.className='remake-ink'
  layer.setAttribute('aria-hidden','true')
  const scale=Math.min(1.3,Math.sqrt(285000/Math.max(1,innerWidth*innerHeight)))
  layer.width=Math.max(1,Math.round(innerWidth*scale))
  layer.height=Math.max(1,Math.round(innerHeight*scale))
  // 逐帧写整块 ImageData，避免与径向渐变交替绘制时在 CPU / GPU 间来回复制。
  const ctx=layer.getContext('2d',{willReadFrequently:true})
  const style=document.createElement('style')
  style.textContent=`
    dialog.remake-inking,dialog.remake-inking::backdrop{background:transparent!important}
    dialog.remake-inking>button{visibility:hidden}
    dialog.remake-inking>iframe{opacity:0;will-change:transform}
    dialog.remake-inking>.remake-ink{position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:auto}
  `
  let raf,timeout,wash,ready=false,switched=false,finished=false,revealed=false
  let last=performance.now(),reveal=0
  function onReady(event){
    if(event.source===frame.contentWindow && event.data==='remake-cover-ready')ready=true
  }
  function showTitle(){
    if(revealed)return
    revealed=true
    const send=()=>frame.contentWindow?.postMessage('remake-reveal-cover','*')
    send()
    if(!ready)frame.addEventListener('load',send,{once:true})
  }
  function finish(){
    if(finished)return
    finished=true
    cancelAnimationFrame(raf)
    clearTimeout(timeout)
    window.removeEventListener('message',onReady)
    document.removeEventListener('visibilitychange',finish)
    reduced.removeEventListener('change',finish)
    dialog.classList.remove('remake-inking')
    layer.remove();style.remove()
    layer.width=layer.height=1
    wash=null
    frame.inert=false
    frame.style.removeProperty('transform')
    frame.style.removeProperty('opacity')
    if(!switched)stopRain()
    if(dialog.open){
      showTitle()
      frame.focus({preventScroll:true})
    }
  }
  function paint(now){
    if(!dialog.open || !dialog.isConnected){finish();return}
    // 解码或首次合成大图会占去几帧。限制步长，不能让第一圈波和雾散被跳过。
    const dt=Math.min(.055,Math.max(0,(now-last)/1000))
    last=now
    point.time+=dt
    const t=point.time
    if(switched && (ready || t>=2.6))reveal+=dt/.94
    if(reveal>=1){finish();return}
    if(!switched || reveal>0)wash(t,reveal)
    if(t<.88)wave(ctx,point,t)
    if(!switched && t>=1.1){
      switched=true
      stopRain()
    }
    if(switched && (ready || reveal>0)){
      frame.style.opacity='1'
      frame.style.transform='scale('+(1+.038*(1-reveal)**3)+')'
      if(reveal>=.24)showTitle()
    }
    raf=requestAnimationFrame(paint)
  }
  if(!ctx){finish();return}
  wash=makeWash(ctx,point)
  window.addEventListener('message',onReady)
  document.addEventListener('visibilitychange',finish)
  reduced.addEventListener('change',finish)
  dialog.classList.add('remake-inking')
  frame.inert=true
  dialog.append(style,layer)
  // 加载失败或绘制被系统挂起时也不能让遮罩卡住开局。
  timeout=setTimeout(finish,4000)
  raf=requestAnimationFrame(paint)
  return finish
}
