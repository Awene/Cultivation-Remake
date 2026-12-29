// 相对取景位置按可拖动的余量保存，原图和大图都不裁切。
function cropStyle(pos){
  return '--fx:'+pos.x+'%;--fy:'+pos.y+'%;--fz:'+pos.z
}
function cropDefaults(face){
  const card={x:50,y:face?.custom?35:6,z:1}
  const avatar={x:50,y:30,z:1}
  if(face&&!face.custom&&face.zoom>1){
    avatar.z=face.zoom
    avatar.x=(face.zoom*face.x-50)/(face.zoom-1)
    avatar.y=(face.zoom*1.25*face.y-45)/(face.zoom*1.25-1)
  }
  return {card,avatar}
}
const illustrations=(()=>{
  const defaults={...valley.portraits},panel=document.querySelector('#inspect')
  const formats=['image/png','image/jpeg','image/webp','image/avif']
  let db, draft=null
  function show(id,record){
    const old=valley.portraits[id]
    if(old?.blob)URL.revokeObjectURL(old.src)
    // 兼容早期仅保存 Blob 的换图记录。调整内置图时只存取景参数。
    const blob=record instanceof Blob?record:record?.blob
    const src=blob?URL.createObjectURL(blob):defaults[id]?.src
    if(record&&src){
      const crop=record.crop||cropDefaults({custom:true})
      valley.portraits[id]={src,blob,crop,custom:true}
    }else if(defaults[id])valley.portraits[id]=defaults[id]
    else delete valley.portraits[id]
  }
  const ready=new Promise(resolve=>{
    try{
      const request=indexedDB.open('山河人物志·立绘',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('portraits')
      request.onblocked=request.onerror=()=>resolve()
      request.onsuccess=()=>{
        db=request.result
        db.onversionchange=()=>{db.close();db=null}
        const tx=db.transaction('portraits'),cursor=tx.objectStore('portraits').openCursor()
        const ids=valley.sample('walk',false,true).map(p=>p.id)
        cursor.onsuccess=()=>{
          const c=cursor.result
          if(!c)return
          const blob=c.value instanceof Blob?c.value:c.value?.blob
          if(ids.includes(c.key)&&(blob instanceof Blob?formats.includes(blob.type):!!c.value?.crop&&!!defaults[c.key]))show(c.key,c.value)
          c.continue()
        }
        tx.oncomplete=tx.onabort=()=>resolve()
      }
    }catch{resolve()}
  })
  function store(id,blob){
    if(!db)return Promise.resolve(false)
    return new Promise(resolve=>{
      try{
        const tx=db.transaction('portraits','readwrite'),s=tx.objectStore('portraits')
        tx.oncomplete=()=>resolve(true)
        tx.onabort=()=>resolve(false)
        if(blob)s.put(blob,id)
        else s.delete(id)
      }catch{resolve(false)}
    })
  }
  function release(){
    if(draft?.url)URL.revokeObjectURL(draft.url)
    draft=null
  }
  const fit=(n,a,b)=>Math.max(a,Math.min(n,b))
  function origin(face){
    const ratio=panel.ownerDocument.querySelector('.likeness')
    return {src:face?.src,blob:face?.blob,crop:structuredClone(face?.crop||cropDefaults(face)),
      ratio:ratio?.clientHeight?ratio.clientWidth*1.06/ratio.clientHeight:.94}
  }
  function form(p){
    release()
    const face=valley.portraits[p.id]
    draft={id:p.id,shadow:valley.shadow(p),url:'',pending:false,changed:false,reading:false,mode:'card',...origin(face)}
    return '<div class="artPicker"><div class="artPreview">'+picker()+'</div>'+
      '<div class="artSource"><label for="localArt">更换立绘</label>'+
      '<input id="localArt" name="portraitFile" autocomplete="off" type="file" accept="'+formats.join(',')+'">'+
      '<small id="artHelp" role="status">支持 PNG、JPG、WebP、AVIF。放大查看时保留原图。</small>'+
      '<div class="artActions">'+(face?.custom?button('defaultArt',defaults[p.id]?'恢复原图':'移除立绘'):'')+
      button('cancelArt','撤销调整','hidden')+'</div></div></div>'
  }
  function picker(){
    const a=draft
    if(!a.src)return imageTag(a.shadow,'默认剪影','shadowPreview')
    const pic=mode=>'<img style="'+cropStyle(a.crop[mode])+'" draggable="false" alt="" src="'+a.src+'">'
    const mode=(id,name)=>'<button type="button" data-view="'+id+'" '+isOn(a.mode===id)+'><span class="miniCrop '+id+'">'+pic(id)+'</span>'+name+'</button>'
    return '<div class="composer" style="--frame-ratio:'+a.ratio+'">'+
      '<div class="framing '+a.mode+'" tabindex="0" role="group" aria-label="拖动图片或用方向键调整取景">'+pic(a.mode)+'</div>'+
      '<div class="adjust"><div class="cropSwitch" role="group" aria-label="选择取景位置">'+mode('card','人物卡')+mode('avatar','圆形头像')+'</div>'+
      '<p>拖动图片调整位置，分别设置两处取景。</p>'+
      '<label for="cropZoom">缩放 <output for="cropZoom">'+num(Math.round(a.crop[a.mode].z*100))+'%</output></label>'+
      '<input type="range" id="cropZoom" min="100" max="500" step="1" value="'+Math.round(a.crop[a.mode].z*100)+'">'+
      '<button type="button" data-crop-reset>重置当前取景</button></div></div>'
  }
  function refresh(text,changed){
    panel.querySelector('.artPreview').innerHTML=picker()
    panel.querySelector('#artHelp').textContent=text
    panel.querySelector('[data-key="cancelArt"]').hidden=!changed
    panel.querySelector('[type="submit"]').disabled=false
    draft.reading=false
    draft.changed=changed
  }
  function update(){
    const {crop,mode}=draft,pos=crop[mode]
    for(const im of panel.querySelectorAll('.framing img,.miniCrop.'+mode+' img'))im.style.cssText=cropStyle(pos)
    panel.querySelector('#cropZoom').value=Math.round(pos.z*100)
    panel.querySelector('.adjust output').value=num(Math.round(pos.z*100))+'%'
    panel.querySelector('[data-key="cancelArt"]').hidden=false
    draft.changed=true
    draft.restore=false
  }
  // cover 后的图片可移动范围。缩放时固定取景框中心，拖动时不露底。
  function adjust(z,dx=0,dy=0){
    const area=panel.querySelector('.framing'),img=area?.querySelector('img')
    if(!img?.naturalWidth||!area.clientWidth||draft.pending)return
    const p=draft.crop[draft.mode],w=area.clientWidth,h=area.clientHeight
    const r=Math.max(w/img.naturalWidth,h/img.naturalHeight)
    z=fit(z,1,5)
    function axis(pos,size,span,drag){
      const full=size*r,space=full*z-span
      if(space<.001)return 50
      const center=(pos/100*(full*p.z-span)+span/2)/p.z
      return fit((center*z-span/2-drag)/space*100,0,100)
    }
    const x=axis(p.x,img.naturalWidth,w,dx),y=axis(p.y,img.naturalHeight,h,dy)
    if(x===p.x&&y===p.y&&z===p.z)return
    Object.assign(p,{x,y,z});update()
  }
  panel.addEventListener('click',e=>{
    const mode=e.target.closest('[data-view]')?.dataset.view
    if(!draft||draft.pending)return
    if(mode){
      draft.mode=mode
      panel.querySelector('.artPreview').innerHTML=picker()
      panel.querySelector('[data-view="'+mode+'"]').focus({preventScroll:true})
    }else if(e.target.closest('[data-crop-reset]')){
      draft.crop[draft.mode]=cropDefaults({custom:true})[draft.mode];update()
    }
  })
  panel.addEventListener('input',e=>{if(e.target.id==='cropZoom')adjust(+e.target.value/100)})
  panel.addEventListener('keydown',e=>{
    if(!e.target.matches('.framing'))return
    const step=e.shiftKey?16:4
    const delta={ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]}[e.key]
    if(delta){e.preventDefault();adjust(draft.crop[draft.mode].z,...delta)}
  })
  panel.addEventListener('pointerdown',e=>{
    if(!e.target.matches('.framing')||e.button!==0||!e.isPrimary)return
    e.target.setPointerCapture(e.pointerId)
    draft.drag={x:e.clientX,y:e.clientY}
  })
  // 阻止拖动取景后浏览器的惯性滚动吞掉紧接着的保存点击。
  panel.addEventListener('touchmove',e=>{
    if(e.cancelable&&e.target.matches('.framing'))e.preventDefault()
  },{passive:false})
  panel.addEventListener('pointermove',e=>{
    if(!draft?.drag||!e.target.hasPointerCapture(e.pointerId))return
    const d=draft.drag
    adjust(draft.crop[draft.mode].z,e.clientX-d.x,e.clientY-d.y)
    d.x=e.clientX;d.y=e.clientY
  })
  panel.addEventListener('lostpointercapture',()=>{if(draft)draft.drag=null})
  function reset(original=false){
    if(historical()||!draft||draft.pending)return
    if(draft.url)URL.revokeObjectURL(draft.url)
    const id=draft.id
    Object.assign(draft,origin(original?defaults[id]:valley.portraits[id]),{url:'',restore:original,drag:null})
    panel.querySelector('#localArt').value=''
    refresh(original?'保存后恢复最初的立绘设置。':'保留当前立绘及取景。',original)
  }
  async function choose(file){
    if(historical()||!draft||draft.pending||!file)return
    const active=draft
    if(active.url)URL.revokeObjectURL(active.url)
    const candidate=active.url=URL.createObjectURL(file)
    active.blob=null;active.changed=false;active.reading=true
    panel.querySelector('[type="submit"]').disabled=true
    panel.querySelector('[data-key="cancelArt"]').hidden=false
    panel.querySelector('.artPreview').textContent='读取中…'
    const image=new Image()
    try{
      if(!formats.includes(file.type))throw Error()
      image.src=candidate
      await image.decode()
      if(active!==draft||candidate!==active.url)return
      Object.assign(active,origin({src:candidate,blob:file,custom:true}),{mode:'card',restore:false})
      refresh('图片尺寸 '+image.naturalWidth+' × '+image.naturalHeight+'。保存后更新本机试阅。',true)
    }catch{
      if(active!==draft||candidate!==active.url)return
      reset()
      panel.querySelector('#artHelp').textContent='图片无法读取，已保留原图。请重新选择 PNG、JPG、WebP 或 AVIF。'
    }
  }
  async function save(){
    if(historical()||!draft?.changed||draft.pending)return ''
    const active=draft
    active.pending=true
    panel.querySelector('#editHelp').textContent='正在保存立绘…'
    for(const c of panel.querySelectorAll('button,input,textarea'))c.disabled=true
    const record=active.restore?null:{blob:active.blob,crop:active.crop}
    const stored=await store(active.id,record)
    show(active.id,record)
    return stored?'立绘已更新。':'浏览器未开放图片存储，换图仅在本页生效。'
  }
  return {ready,form,choose,reset,save,pending:()=>draft?.pending,reading:()=>draft?.reading,release,changed:()=>draft?.changed}
})()
