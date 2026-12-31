// 相对取景位置按可拖动的余量保存，原图和大图都不裁切。
function cropStyle(pos){
  return '--fx:'+pos.x+'%;--fy:'+pos.y+'%;--fz:'+pos.z
}
function cropDefaults(face,ally=false){
  const card={x:50,y:ally?50:face?.custom?35:6,z:1}
  const avatar={x:50,y:ally?50:30,z:1}
  if(face&&!face.custom&&face.zoom>1){
    avatar.z=face.zoom
    avatar.x=(face.zoom*face.x-50)/(face.zoom-1)
    avatar.y=(face.zoom*1.25*face.y-45)/(face.zoom*1.25-1)
  }
  return {card,avatar}
}
// 试画只引用画位。与上传图共用两套取景，原图不写入人物资料。
function cropImage(face,mode){
  const style=' style="'+cropStyle(face.crop[mode])+'"'
  return face.src?'<img'+style+' width="256" height="256" draggable="false" alt="" src="'+face.src+'">':
    '<span class="artSample" data-print="'+face.sample+'"'+style+'></span>'
}
const illustrations=(()=>{
  const defaults={...valley.portraits},panel=document.querySelector('#inspect')
  // 《随行四景》各自的头像起始取景。新上传的图从正中开始。
  const sampleHeads=[{x:86,y:40,z:2.7},{x:73,y:0,z:2.7},{x:73,y:0,z:3},{x:81,y:1,z:3}]
  const companions=new Map(trialStock.escorts(true).map(u=>[u.id,sampleHeads[u.画位]?u.画位:null]))
  const formats=['image/png','image/jpeg','image/webp','image/avif']
  let db, draft=null
  function show(id,record){
    const old=valley.portraits[id]
    if(old?.blob)URL.revokeObjectURL(old.src)
    // 兼容早期仅保存 Blob 的换图记录。调整内置图时只存取景参数。
    const blob=record instanceof Blob?record:record?.blob
    const src=blob?URL.createObjectURL(blob):defaults[id]?.src
    if(record?.sample!=null&&record.sample===companions.get(id)&&!blob){
      valley.portraits[id]={sample:record.sample,crop:record.crop,custom:true}
    }else if(record&&src){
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
        const ids=new Set(companions.keys())
        for(const p of valley.sample('walk',false,true)){
          ids.add(p.id)
          for(const u of p.entourage||[])if(u.id)ids.add(u.id)
        }
        cursor.onsuccess=()=>{
          const c=cursor.result
          if(!c)return
          const blob=c.value instanceof Blob?c.value:c.value?.blob
          if((ids.has(c.key)||/^guest\d+$/.test(c.key))&&(blob instanceof Blob?formats.includes(blob.type):!!c.value?.crop))show(c.key,c.value)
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
  function origin(face,ally){
    const ratio=panel.ownerDocument.querySelector('.likeness')
    return {src:face?.src,blob:face?.blob,sample:face?.sample,crop:structuredClone(face?.crop||cropDefaults(face,ally)),
      ratio:ally?1:ratio?.clientHeight?ratio.clientWidth*1.06/ratio.clientHeight:.94}
  }
  function form(p,fallback='',frame='',onChange){
    release()
    const face=publicFace(p),ally=!!fallback
    draft={id:p.id,ally,frame,onChange,hiddenLook:p.hiddenLook,fallback:fallback||imageTag(valley.shadow(p),'默认剪影','shadowPreview'),
      url:'',pending:false,changed:false,reading:false,mode:'card',...origin(face,ally)}
    return '<div class="artPicker'+(ally?' allyPicker':'')+'"><div class="artPreview">'+picker()+'</div>'+
      '<div class="artSource"><label for="localArt">'+(face?'更换':'上传')+'立绘</label>'+
      '<input id="localArt" name="portraitFile" autocomplete="off" type="file" accept="'+formats.join(',')+'">'+
      '<small id="artHelp" role="status">支持 PNG、JPG、WebP、AVIF。放大查看时保留原图。</small>'+
      '<div class="artActions">'+(ally&&Number.isInteger(companions.get(p.id))?button('sampleArt','试用示例画'):'')+
      (face?.custom?button('defaultArt',defaults[p.id]&&!p.hiddenLook?'恢复原图':'移除立绘'):'')+
      button('cancelArt','撤销调整','hidden')+'</div></div></div>'
  }
  function picker(){
    const a=draft
    if(!a.src&&a.sample==null)return a.fallback
    const pic=mode=>cropImage(a,mode)+(mode==='avatar'?a.frame:'')
    const mode=(id,name)=>'<button type="button" data-view="'+id+'" '+isOn(a.mode===id)+'><span class="miniCrop '+id+'">'+pic(id)+'</span>'+name+'</button>'
    return '<div class="composer" style="--frame-ratio:'+a.ratio+'">'+
      '<div class="framing '+a.mode+'" tabindex="0" role="group" aria-label="拖动图片或用方向键调整取景">'+pic(a.mode)+'</div>'+
      '<div class="adjust"><div class="cropSwitch" role="group" aria-label="选择取景位置">'+mode('card',a.ally?'随行立绘':'人物卡')+mode('avatar',a.ally?'方形头像':'圆形头像')+'</div>'+
      '<p>拖动图片调整位置，分别设置两处取景。</p>'+
      '<label for="cropZoom">缩放 <output for="cropZoom">'+num(Math.round(a.crop[a.mode].z*100))+'%</output></label>'+
      '<input type="range" id="cropZoom" name="cropZoom" autocomplete="off" min="100" max="500" step="1" value="'+Math.round(a.crop[a.mode].z*100)+'">'+
      '<button type="button" data-crop-reset>重置当前取景</button></div></div>'
  }
  function refresh(text,changed){
    panel.querySelector('.artPreview').innerHTML=picker()
    panel.querySelector('#artHelp').textContent=text
    panel.querySelector('[data-key="cancelArt"]').hidden=!changed
    panel.querySelector('[type="submit"]').disabled=false
    draft.reading=false
    draft.changed=changed
    draft.onChange?.()
  }
  function update(){
    const {crop,mode}=draft,pos=crop[mode]
    for(const im of panel.querySelectorAll('.framing > :first-child,.miniCrop.'+mode+' > :first-child'))im.style.cssText=cropStyle(pos)
    panel.querySelector('[type="submit"]').disabled=false
    panel.querySelector('#cropZoom').value=Math.round(pos.z*100)
    panel.querySelector('.adjust output').value=num(Math.round(pos.z*100))+'%'
    panel.querySelector('[data-key="cancelArt"]').hidden=false
    if(!draft.changed){draft.changed=true;draft.onChange?.()}
    draft.restore=false
  }
  // cover 后的图片可移动范围。缩放时固定取景框中心，拖动时不露底。
  function adjust(z,dx=0,dy=0){
    const area=panel.querySelector('.framing'),img=area?.querySelector('img:first-child')
    const iw=img?.naturalWidth??1,ih=img?.naturalHeight??1
    if(!area?.clientWidth||!iw||!ih||draft.pending||draft.reading)return
    const p=draft.crop[draft.mode],w=area.clientWidth,h=area.clientHeight
    const r=Math.max(w/iw,h/ih)
    z=fit(z,1,5)
    function axis(pos,size,span,drag){
      const full=size*r,space=full*z-span
      if(space<.001)return 50
      const center=(pos/100*(full*p.z-span)+span/2)/p.z
      return fit((center*z-span/2-drag)/space*100,0,100)
    }
    const x=axis(p.x,iw,w,dx),y=axis(p.y,ih,h,dy)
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
      draft.crop[draft.mode]=cropDefaults({custom:true},draft.ally)[draft.mode];update()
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
  function reset(original=false,sample=false){
    if(historical()||!draft||draft.pending)return
    const id=draft.id
    if(sample&&(!draft.ally||!Number.isInteger(companions.get(id))))return
    if(draft.url)URL.revokeObjectURL(draft.url)
    const print=companions.get(id)
    const face=sample?{sample:print,crop:{...cropDefaults(null,true),avatar:sampleHeads[print]}}:
      original?(draft.hiddenLook?null:defaults[id]):publicFace(draft)
    Object.assign(draft,origin(face,draft.ally),{url:'',restore:original,drag:null,mode:'card'})
    panel.querySelector('#localArt').value=''
    refresh(sample?'已载入示例画，可分别调整立绘和头像。':original?
      (draft.ally?'保存后恢复剪影和名册图标。':'保存后恢复最初的立绘设置。'):'保留当前立绘及取景。',original||sample)
  }
  async function choose(file){
    if(historical()||!draft||draft.pending||!file)return
    const active=draft
    if(active.url)URL.revokeObjectURL(active.url)
    const candidate=active.url=URL.createObjectURL(file)
    active.blob=null;active.changed=false;active.reading=true
    active.onChange?.()
    panel.querySelector('[type="submit"]').disabled=true
    panel.querySelector('[data-key="cancelArt"]').hidden=false
    panel.querySelector('.artPreview').textContent='读取中…'
    const image=new Image()
    try{
      if(!formats.includes(file.type))throw Error()
      image.src=candidate
      await image.decode()
      if(active!==draft||candidate!==active.url)return
      Object.assign(active,origin({src:candidate,blob:file,custom:true},active.ally),{mode:'card',restore:false})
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
    for(const c of panel.querySelectorAll('button,input,textarea,select'))c.disabled=true
    const record=active.restore?null:{blob:active.blob,sample:active.sample,crop:active.crop}
    const stored=await store(active.id,record)
    show(active.id,record)
    return stored?'立绘已更新。':'浏览器未开放图片存储，换图仅在本页生效。'
  }
  return {ready,form,choose,reset,save,pending:()=>draft?.pending,reading:()=>draft?.reading,release,changed:()=>draft?.changed}
})()
