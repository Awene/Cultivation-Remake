// 凡界舆图与山河人物志共用。缩放不改世界坐标，近景图、地名、命中检测由各入口维护。
const FanjieWater = (() => {
// 行卷仅供镜头变化期间使用。停稳后按旧版顺序分层复绘，题字、点击坐标、纸雾和水色始终独立。
function makeTravel(redraw,asset,warn) {
  const cache = new Map(), waiting = new Set()
  let last, moving=false, timer=0, disposed=false, zoomingIn=false, target=0, allowance=0
  const notify=()=>{if(!disposed)redraw()}
  // 精绘瓦片可能挤掉浏览器中原有的解码结果。只为运动时复用的三张大图保留位图。
  const plates=new Map()
  function plate(im){
    if(!im?.naturalWidth||disposed||typeof createImageBitmap!=='function')return im
    if(!plates.has(im)){
      plates.set(im,null)
      createImageBitmap(im).then(bitmap=>{
        if(disposed)bitmap.close()
        else plates.set(im,bitmap)
      },()=>{})
    }
    return plates.get(im)||im
  }
  function track(im){
    if(!im.complete)waiting.add(im)
  }
  function arrived(e){
    if(waiting.delete(e.target)&&!waiting.size&&!moving)notify()
  }
  function step(x,y,s,width,height,dpr) {
    if(!last||x!==last.x||y!==last.y||s!==last.s||width!==last.width||height!==last.height||dpr!==last.dpr){
      if(last)zoomingIn=s>last.s
      last={x,y,s,width,height,dpr}
      moving=true
      waiting.clear()
      clearTimeout(timer)
      const frame=last
      timer=setTimeout(()=>requestAnimationFrame(()=>{
        if(!disposed&&last===frame){moving=false;notify()}
      }),155)
    }
    return moving||waiting.size>0
  }
  function cells(sheet,x,y,s,dpr,W,H,z,load){
    const block=sheet.tile*s/z,bleed=4*s/z
    const left=Math.max(0,Math.floor(-x/block)),top=Math.max(0,Math.floor(-y/block))
    const endX=Math.min(Math.ceil((W-x)/block),Math.ceil(sheet.w*z/sheet.tile))
    const endY=Math.min(Math.ceil((H-y)/block),Math.ceil(sheet.h*z/sheet.tile))
    const parts=[]
    let ready=true
    for(let j=top;j<endY;j++)for(let i=left;i<endX;i++){
      const key=z+'-'+i+'-'+j
      let im=cache.get(key)
      if(!im&&load&&allowance>0){
        allowance--
        im=new Image()
        im.decoding='async'
        im.onerror=()=>{if(!disposed)warn()}
        // 解码就绪才替换低倍画面。预取结果不打断静止时的精绘。
        const done=()=>{im.ready=!!im.naturalWidth;if(!disposed&&target===z&&moving)notify()}
        im.onload=()=>{
          if(disposed||cache.get(key)!==im)return
          if(!window.createImageBitmap){done();return}
          createImageBitmap(im).then(bitmap=>{
            if(disposed||cache.get(key)!==im){bitmap.close();return}
            im.bitmap=bitmap
            done()
          },done)
        }
        im.src=asset('云水/行卷/凡界瓦片/'+key+'.webp')
      }
      if(!im){ready=false;continue}
      cache.delete(key);cache.set(key,im)
      if(!im.ready)ready=false
      parts.push([im,x+i*block,y+j*block])
    }

    return {parts,block,bleed,ready}
  }
  function draw(ctx,sheet,x,y,s,dpr,W,H,base){
    const ratio=s*Math.min(dpr,1.08)
    const z=ratio<=2.12?2:ratio<=4.25?4:8
    allowance=2
    target=z
    const layer=(n,load)=>cells(sheet,x,y,s,dpr,W,H,n,load)
    const level=z>2?layer(z,true):null
    const parent=z===8&&!level.ready?layer(4,false):null
    // 在到达下一档之前预取。只加载当前视窗，跨档时不丢掉上一档。
    if(zoomingIn&&ratio>=1.76&&z===2)layer(4,true)
    if(zoomingIn&&ratio>=3.52&&z===4)layer(8,true)
    if(!zoomingIn&&ratio<=5.1&&z===8)layer(4,true)
    // 缺片时只补该块，已在屏幕里的山川不跟着整屏退回 2 倍。
    if(!level?.ready&&!parent?.ready&&base?.naturalWidth)ctx.drawImage(plate(base),x,y,sheet.w*s,sheet.h*s)
    const round=u=>Math.round(u*dpr)/dpr
    function drawReady(chunk){
      if(!chunk)return
      const {block,bleed,parts}=chunk
      for(const [im,a,b] of parts){
        if(!im.ready)continue
        ctx.save()
        ctx.beginPath()
        ctx.rect(round(a),round(b),round(a+block)-round(a),round(b+block)-round(b))
        ctx.clip()
        ctx.drawImage(im.bitmap||im,a-bleed,b-bleed,block+2*bleed,block+2*bleed)
        ctx.restore()
      }
    }
    drawReady(parent)
    drawReady(level)
    // 预取与本帧相邻，必须等本帧取样完成才释放位图。
    const budget=Math.max(24,6+(level?.parts.length||0)+(parent?.parts.length||0))
    while(cache.size>budget){
      const key=cache.keys().next().value
      cache.get(key).bitmap?.close()
      cache.delete(key)
    }
  }
  return {step,draw,track,arrived,plate,get pending(){return waiting.size},get moving(){return moving},
    dispose(){
      disposed=true
      clearTimeout(timer)
      for(const im of cache.values())im.bitmap?.close()
      for(const bitmap of plates.values())bitmap?.close()
      plates.clear();cache.clear();waiting.clear()
    }}
}

// 远海浅染与纸雾。世界坐标只由调用方提供，视窗密度管取图，开卷相对倍率管渐变。
function createSeaWash(redraw,asset,travel,issue) {
  const recent=new Map()
  const url=name=>asset('云水/'+name+'.webp')
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
  const fade=(value,a,b)=>1-smooth(Math.log(value/a)/Math.log(b/a))
  let ended=false
  function image(name,preload=false){
    const im=new Image()
    im.decoding='async'
    im.onload=()=>{
      if(ended)return
      if(preload)travel?.plate(im)
      redraw()
    }
    im.onerror=()=>{ if(!ended)issue(name) }
    im.src=url(name)
    return im
  }
  const fog=image('纸雾',true),low=image('远海',true)
  const tile=name=>{
    let im=recent.get(name)
    if(!im)im=image('青潮/凡界瓦片/'+name)
    else recent.delete(name)
    recent.set(name,im)
    return im
  }
  // 画面已有原海和岸景；每一个像素最多叠一次青潮和一次纸雾。
  function paint(ctx,sheet,x,y,s,dpr,home,W,H,travelling){
    const factor=Math.max(1,s/home)
    const alpha=fade(factor,1.75,8),mist=fade(factor,1.02,3.35)
    if(ended||alpha<=0||!Number.isFinite(factor))return
    const width=sheet.w*s,height=sheet.h*s
    // 常规插件随包带两层卷底，不访问高清资源；拖动时使用相同的渐变曲线。
    if(!travel||travelling){
      if(!low.naturalWidth)return
      ctx.save()
      ctx.globalAlpha=alpha
      ctx.drawImage(travel?.plate(low)||low,x,y,width,height)
      if(mist>0&&fog.naturalWidth){
        ctx.globalAlpha=mist
        ctx.drawImage(travel?.plate(fog)||fog,x,y,width,height)
      }
      ctx.restore()
      return
    }
    const z=sheet.scales.find(n=>n>=s*dpr*.94)||sheet.scales.at(-1)
    const block=sheet.tile*s/z, bleed=4*s/z
    const maxI=Math.ceil(Math.min(width,W-x)/block),maxJ=Math.ceil(Math.min(height,H-y)/block)
    const round=u=>Math.round(u*dpr)/dpr
    const cells=[]
    for(let j=Math.max(0,Math.floor(-y/block));j<maxJ;j++)
      for(let i=Math.max(0,Math.floor(-x/block));i<maxI;i++){
        const im=tile([z,i,j].join('-'))
        cells.push([x+i*block,y+j*block,im])
      }
    ctx.save()
    ctx.globalAlpha=alpha
    ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip()
    if(cells.some(cell=>!cell[2].naturalWidth)&&low.naturalWidth){
      // 视口内整批图块就绪才替换低倍图，平移/变级时避免半幅亮暗或重复罩色。
      ctx.drawImage(low,x,y,width,height)
    }else{
      for(const [tx,ty,im] of cells){
        if(!im.naturalWidth)continue
        ctx.save()
        ctx.beginPath()
        ctx.rect(round(tx),round(ty),round(tx+block)-round(tx),round(ty+block)-round(ty))
        ctx.clip()
        ctx.drawImage(im,tx-bleed,ty-bleed,block+bleed*2,block+bleed*2)
        ctx.restore()
      }
    }
    if(mist>0&&fog.naturalWidth){
      ctx.globalAlpha=mist
      ctx.drawImage(fog,x,y,width,height)
    }
    ctx.restore()
    while(recent.size>Math.max(24,cells.length+4))recent.delete(recent.keys().next().value)
  }
  return {paint,dispose(){ended=true;recent.clear()}}
}

function create({redraw,asset,full=true,warn=()=>{}}){
  const travel=full?makeTravel(redraw,asset,warn):null
  const wash=createSeaWash(redraw,asset,travel,warn)
  function watch(im){
    // 原瓦片在同一视窗下成批就绪后只重绘一次。失败也须解除等待。
    im.onload=travel?travel.arrived:redraw
    im.onerror=e=>{travel?.arrived(e);warn()}
  }
  function draw(ctx,sheet,x,y,s,dpr,home,W,H,base,original){
    travel?.plate(base)
    const canUsePlate=s<=Math.max(8.5,home*8.01)
    const moving=travel?.step(x,y,s,W,H,dpr)&&canUsePlate
    if(!moving)original()
    if(moving||(canUsePlate&&travel?.pending))travel.draw(ctx,sheet,x,y,s,dpr,W,H,base)
    if(base?.naturalWidth)wash.paint(ctx,sheet,x,y,s,dpr,home,W,H,moving)
  }
  return {
    watch,track(im){travel?.track(im)},draw,
    get settling(){return !!(travel?.moving||travel?.pending)},
    dispose(){travel?.dispose();wash.dispose()}
  }
}

// 同一方向的滚轮刻度合并到一个目标，反转即止。触控板、双指与减少动态效果模式保持直接跟手。
function wheel({scale,min,max,zoom,rate,limit}){
  const reduced=matchMedia('(prefers-reduced-motion:reduce)')
  let raf=0,goal,anchor,start,from
  function stop(){
    if(raf)cancelAnimationFrame(raf)
    raf=0
  }
  function tick(now){
    raf=0
    const t=Math.min(1,Math.max(0,(now-start)/132))
    const next=t===1?goal:from*(goal/from)**(1-(1-t)**2.5)
    zoom(next/scale(),anchor)
    if(t<1)raf=requestAnimationFrame(tick)
  }
  function spin(e,p){
    e.preventDefault()
    const delta=Math.max(-limit,Math.min(limit,e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?limit:1)))
    if(!delta)return
    const f=Math.exp(-delta*rate)
    if(reduced.matches||Math.abs(delta)<40){
      stop()
      zoom(f,p)
      return
    }
    const s=scale()
    if(!(s>0))return
    const same=raf&&(goal-s)*(f-1)>0
    const to=Math.max(min(),Math.min(max,(same?goal:s)*f))
    stop()
    if(to===s)return
    goal=to
    from=s
    anchor=p
    start=performance.now()
    raf=requestAnimationFrame(tick)
  }
  return {spin,stop}
}
return {create,wheel}
})()
