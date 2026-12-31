// 每个视口只缓存当前和刚刚划过的瓦片。题名独立于底图，瓦片到达不重建按钮。
function createFolioPainter(canvas,camera,near,atlas,asset,fullMap){
  // 两种人物志都从调用者传入地址。旧楼、独立页和安装包不依赖当前文档地址。
  const water=near?null:FanjieWater.create({
    redraw:refresh,asset,full:fullMap,warn:()=>{canvas.dataset.washError='true'}
  })
  const ctx=canvas.getContext('2d'),cache=new Map(),{sheet,volumes,tides,borders}=atlas
  let raf=0,disposed=false,frame=0
  function refresh(){
    if(!disposed&&!raf)raf=requestAnimationFrame(draw)
  }
  function image(path){
    let im=cache.get(path)
    if(!im){
      im=new Image()
      if(water&&path!=='合卷/卷底.webp')water.watch(im)
      else im.onload=refresh
      im.src=asset(path)
    }else cache.delete(path)
    cache.set(path,im)
    if(path!=='合卷/卷底.webp')water?.track(im)
    return im.naturalWidth?im:null
  }
  function draw(){
    raf=0
    const {x,y,s,W,H,dpr}=camera
    if(!W||!H)return
    const dx=W/2-x*s,dy=H/2-y*s,ratio=s*dpr
    const round=n=>Math.round(n*dpr)/dpr
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,W,H)
    frame=0
    function visible({l,t,w,h}){
      return dx+l*s<W&&dy+t*s<H&&dx+(l+w)*s>0&&dy+(t+h)*s>0
    }
    function place(path,{l,t,w,h}){
      const im=image(path)
      frame++
      if(im)ctx.drawImage(im,dx+l*s,dy+t*s,w*s,h*s)
    }
    function tiles(book,dir,z){
      if(!visible(book))return
      const left=dx+book.l*s,top=dy+book.t*s,size=sheet.tile*s/z,bleed=4*s/z
      const endX=Math.ceil(Math.min(W-left,book.w*s)/size),endY=Math.ceil(Math.min(H-top,book.h*s)/size)
      ctx.save()
      ctx.beginPath()
      ctx.rect(left,top,book.w*s,book.h*s)
      ctx.clip()
      for(let j=Math.max(0,Math.floor(-top/size));j<endY;j++)for(let i=Math.max(0,Math.floor(-left/size));i<endX;i++){
        const im=image(dir+'/凡界瓦片/'+z+'-'+i+'-'+j+'.webp')
        frame++
        if(!im)continue
        const a=left+i*size,b=top+j*size
        ctx.save()
        ctx.beginPath()
        ctx.rect(round(a),round(b),round(a+size)-round(a),round(b+size)-round(b))
        ctx.clip()
        ctx.drawImage(im,a-bleed,b-bleed,size+2*bleed,size+2*bleed)
        ctx.restore()
      }
      ctx.restore()
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(dx+sheet.l*s,dy+sheet.t*s,sheet.w*s,sheet.h*s)
    ctx.clip()
    const left=dx+sheet.l*s,top=dy+sheet.t*s,base=image('合卷/卷底.webp')
    frame++
    function original(){
      if(base)ctx.drawImage(base,left,top,sheet.w*s,sheet.h*s)
      // 卷底是现行各卷 2 px/G 的合成。近景按正式发布顺序从同一组带出血瓦片合卷。
      if(fullMap&&(near||ratio>2)){
        const z=sheet.scales.find(n=>n>=ratio*.94)||sheet.scales.at(-1)
        ctx.save()
        ctx.beginPath()
        ctx.rect(0,0,W,H)
        for(const [i,[a,b]] of volumes.at(-1)[0].interior.entries()){
          if(!i)ctx.moveTo(dx+a*s,dy+b*s)
          else ctx.lineTo(dx+a*s,dy+b*s)
        }
        ctx.closePath()
        ctx.clip('evenodd')
        tiles(sheet,'全图',z)
        ctx.restore()
        for(const [book,dir] of volumes){
          tiles(book,dir,near?book.mid:ratio>17?book.z:ratio>8.5?book.mid:z)
          if(book.wash)tiles(book.wash,book.wash.dir,z)
        }
        for(const before of [true,false]){
          if(!before)tiles(sheet,'潮海',z)
          for(const part of tides.patches)if(!!part.before===before&&visible(part))place('潮海/'+part.id+'.webp',part)
        }
      }
    }
    if(water)water.draw(ctx,sheet,left,top,s,dpr,Math.min((W-10)/sheet.w,(H-10)/sheet.h),W,H,base,original)
    else original()
    if(camera.borders){
      ctx.translate(dx+sheet.l*s,dy+sheet.t*s)
      ctx.scale(s,s)
      for(const [i,path] of borders.entries()){
        if(i)ctx.setLineDash([4/s,4/s])
        ctx.lineWidth=3/s;ctx.strokeStyle='#633d2c85';ctx.stroke(path)
        ctx.lineWidth=1.4/s;ctx.strokeStyle='#fff1cc';ctx.stroke(path)
      }
    }
    ctx.restore()
    // 只画行卷时先保留上一视窗，超近景滚动中也须持续回收不再使用的精绘瓦片。
    if(frame>1||!water?.settling){
      const limit=Math.max(near?12:40,frame)
      while(cache.size>limit)cache.delete(cache.keys().next().value)
    }
  }
  return {now(){if(!disposed){cancelAnimationFrame(raf);draw()}},destroy(){
    water?.dispose()
    disposed=true;cancelAnimationFrame(raf)
    for(const im of cache.values())im.onload=im.onerror=null
    cache.clear()
  }}
}
