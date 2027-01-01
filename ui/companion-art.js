// 同一张画分作头像和立绘。业务图标与五行、品阶边框仍交给图鉴。
;(()=>{
'use strict'
const places=new WeakMap()
const files={companion:'山河人物志/随行剪影.png',mechanism:'山河人物志/机关与蛟龙剪影.png',fox:'遭遇妖兽/画稿/青丘狐.webp',crow:'遭遇妖兽/画稿/火鸦.webp',
  tiger:'遭遇妖兽/画稿/白额虎.webp',crossing:'交锋战报/画稿/藏雪与双剑.png'}
let media=key=>'../'+files[key]
let shapes=new Map([['傀儡/千机剑匣','剑匣'],['傀儡/藏锋匣','剑匣']])
// 人物志的两张剪影图集按左上、右上、左下、右下编号。
const silhouettes=new Map([
  ['飞禽',['companion',0]],['狐',['companion',1]],['鹿马',['companion',2]],['人形机关',['companion',3]],
  ['飞行机关',['mechanism',0]],['机关兽',['mechanism',1]],['剑匣',['mechanism',2]],['蛟龙',['mechanism',3]]
])
const animals=new Map([
  ['青丘狐',['fox',73,34,3.5]],['火鸦',['crow',55,28,3.5]],['白额虎',['tiger',63,43,2.6]]
])
function illustration({kind,prototypeName,name,owner}){
  if(kind==='灵兽'){
    const plate=animals.get(prototypeName)
    if(plate){
      const [key,x,y,zoom]=plate
      return {src:media(key),x,y,zoom}
    }
  }
  // 战报原稿的左半幅是藏雪。不要把另一半双剑或其他同名傀儡当作它的立绘。
  if(kind==='傀儡'&&prototypeName==='藏锋匣'&&name==='藏雪'&&owner==='厉无常')
    return {src:media('crossing'),x:21,y:32,zoom:3.2,half:true}
  const silhouette=silhouettes.get(shapes.get(kind+'/'+prototypeName))
  if(silhouette){
    const [key,tile]=silhouette
    return {src:media(key),tile}
  }
}
const styles=`
:host{display:block;position:relative;aspect-ratio:1;margin-inline:auto;flex:none}
button{font:inherit;cursor:pointer;touch-action:manipulation}
button:focus-visible{outline:2px solid var(--gold,#b78248);outline-offset:2px}
button.face{position:absolute;inset:0;overflow:hidden;background:#eae2d1;border:none;padding:0;width:100%;height:100%;border-radius:10%;cursor:zoom-in}
.face:hover{filter:brightness(1.08)}
img{display:block;pointer-events:none}
.face img{position:absolute;width:100%;height:100%;top:0;left:0;object-fit:cover}
.face [data-portrait-frame]{width:100%;height:100%}
dialog{width:min(670px,88vw);max-width:96vw;padding:0;background:#faf9f5;color:#272e45;border:1px solid var(--gold,#b78248);box-shadow:0 9px 48px #1118}
:host-context([data-theme=night]) dialog{background:#202f43;color:#f0ede8}
:host-context([data-theme=night]) figure{background:#c3cbd3}
dialog::backdrop{background:#0e1425ad}
header{display:flex;justify-content:space-between;align-items:center;padding:3px 8px 3px 18px;gap:8px;font:23px/1.3 var(--kai,KaiTi,serif);overflow-wrap:anywhere}
header button{background:none;border:none;color:inherit;min-width:44px;min-height:44px;font-size:25px}
figure{display:grid;justify-items:center;overflow:hidden;margin:0;background:#f3eedf}
figure img{max-width:100%;max-height:70vh}
dialog:has(.half){width:min(88vw,70vh)}
figure.half{display:block;justify-items:start}
figure.half img{max-width:none;width:200%;justify-self:start}
figure.tile{aspect-ratio:1;position:relative}
figure.tile img{position:absolute;max-height:none}
.face img.tile{width:200%;height:200%}
`
function load(img,plate,fail){
  const url=plate.blob?URL.createObjectURL(plate.blob):plate.src
  const release=()=>{if(plate.blob)URL.revokeObjectURL(url)}
  img.alt=''
  if(plate.tile!=null){
    img.className='tile'
    img.style.left=-(plate.tile%2)*100+'%'
    img.style.top=-Math.floor(plate.tile/2)*100+'%'
  }
  img.onerror=()=>{release();fail()}
  img.onload=release
  img.src=url
}
function show(root,plate,name){
  const dialog=document.createElement('dialog')
  dialog.setAttribute('aria-label',name+'立绘')
  dialog.innerHTML='<header><span></span><button type="button" aria-label="关闭立绘" autofocus>×</button></header><figure></figure>'
  dialog.querySelector('span').textContent=name+(plate.tile!=null?' · 剪影':'')
  const fig=dialog.querySelector('figure'),img=new Image()
  if(plate.half)fig.className='half'
  if(plate.tile!=null)fig.className='half tile'
  fig.append(img)
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.onclick=e=>{e.stopPropagation();if(e.target===dialog)dialog.close()}
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.onclose=()=>dialog.remove()
  root.append(dialog)
  dialog.showModal()
  load(img,plate,()=>dialog.close())
}
function draw(holder,plate){
  const entry=places.get(holder)
  if(!entry||!plate)return
  const {ref,width,icon}=entry
  const box=document.createElement('span')
  box.className='companion-portrait'
  box.style.width=width
  const root=box.attachShadow({mode:'open'})
  root.innerHTML='<style>'+styles+'</style><button type="button" class="face" aria-haspopup="dialog"></button>'
  const button=root.querySelector('button')
  button.setAttribute('aria-label','查看'+ref.name+'立绘')
  button.onclick=e=>{e.stopPropagation();show(root,plate,ref.name)}
  button.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation()}
  const img=new Image()
  if(plate.zoom)Object.assign(img.style,{width:plate.zoom*100+'%',height:'auto',left:'50%',top:'48%',
    transform:'translate('+(-plate.x)+'%,'+(-plate.y)+'%)'})
  if(plate.crop){
    const {x,y,z}=plate.crop,pos=x+'% '+y+'%'
    Object.assign(img.style,{objectPosition:pos,transformOrigin:pos,transform:'scale('+z+')'})
  }
  button.append(img)
  button.insertAdjacentHTML('beforeend',RemakeIcons.icon(ref,{portraitFrame:true}))
  const original=entry.box
  entry.box=box
  if(original)original.replaceWith(box)
  else holder.append(box)
  holder.removeAttribute('aria-hidden')
  icon.style.display='none'
  load(img,plate,()=>{
    if(places.get(holder)!==entry||entry.box!==box)return
    box.remove()
    entry.box=null
    icon.style.removeProperty('display')
    if(plate.blob)draw(holder,illustration(ref))
  })
}
// 只在指定的头像位调用，不替换物品清单、招式或阵法图标。
function mount(holder,info,width='80%'){
  const icon=holder.querySelector('img[data-icon-ref]')
  if(!icon)return
  const ref={...RemakeIcons.ref(info),owner:info.owner,origin:info.origin}
  if(!['灵兽','傀儡'].includes(ref.kind)||!ref.name)return
  holder.dataset.companionFrame=''
  places.set(holder,{ref,width,icon})
  draw(holder,illustration(ref))
}
function restore(holder,prototypeName,record){
  const entry=places.get(holder)
  if(!entry)return
  if(!entry.ref.prototypeName&&prototypeName){
    entry.ref.prototypeName=prototypeName
    draw(holder,illustration(entry.ref))
  }
  const blob=record instanceof Blob?record:record?.blob
  if(blob instanceof Blob&&['image/png','image/jpeg','image/webp','image/avif'].includes(blob.type))
    draw(holder,{blob,crop:record?.crop?.avatar})
}
globalThis.RemakeCompanionArt=Object.freeze({mount,restore,reference:holder=>places.get(holder)?.ref,setMedia:(fn,forms)=>{media=fn;shapes=forms}})
})()
