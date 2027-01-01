import '../npc-draft.js'
import '../icons/relics.mjs'
import {bundled} from '../../src/bundled.mjs'
import {validatePortrait} from '../opening/portrait.mjs'
import {portrait,painting} from '../opening/paintings.mjs'
import {images,fullMap} from './media.mjs'
import {selected} from './read.mjs'

const url=path=>new URL(path,import.meta.url).href
const resource=name=>url(bundled?'book/media/'+name:'../../../art/'+images[name])
const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="theme-color">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<link rel="stylesheet" href="'+url('book/volume.css')+'"></head><body>'+
  '<main id="scroll" aria-label="楼层状态栏" tabindex="-1"></main><p class="assist" role="status" id="notice"></p>'+
  '<dialog id="gallery" aria-label="立绘鉴赏"></dialog><dialog id="inspect" aria-labelledby="panelTitle"></dialog>'+
  '<script src="'+url('book/volume.js')+'"></script></body></html>'

function openingImage(id,art){
  const path='ui/opening/media/'+id+'.webp'
  return bundled?(art?.url(path,url('../../'+path))??url('../../'+path)):url('../../../art/'+painting[id])
}
function heroImage(p,custom,art){
  if(custom){
    try{
      validatePortrait(custom)
      return {src:custom.image,x:custom.x/custom.w*100,y:custom.y/custom.h*100,zoom:1.8}
    }catch{ /* 遇到损坏附件则回退种族画像。 */ }
  }
  const {id,x,y,zoom}=portrait(p.race||'人族',Number(p.sex==='女'))
  return {src:openingImage(id,art),x,y,zoom}
}
function appendCommand(command,previous,orders){
  const input=document.querySelector('#send_textarea')
  if(!input||input.disabled||input.readOnly)throw Error('输入框暂不可用。')
  const levels=orders?.filter(x=>x[2]).map(x=>x[1])
  const choices=levels?.includes(command)?levels:[command,...(previous?[previous]:[])]
  globalThis.RemakeNpcDraft.revise(input,choices.map(command=>({command})),command)
  input.focus()
  input.setSelectionRange(input.value.length,input.value.length)
  input.scrollTop=input.scrollHeight
}
// 全图只能感知内框的 100dvh。展开时保留楼层占位，将原内框提到宿主可见层，
// 不搬动 iframe 节点，避免重载人物志、丢失焦点或被聊天滚动容器裁切。
function expandAtlas(frame,space){
  const css=frame.style.cssText
  space.style.height=frame.style.height
  space.setAttribute('aria-hidden','true')
  frame.before(space)
  const viewport=window.visualViewport
  const fit=()=>{
    const bounds=space.getBoundingClientRect()
    const width=viewport?.width??document.documentElement.clientWidth
    const height=viewport?.height??window.innerHeight
    const left=viewport?.offsetLeft??0
    const top=viewport?.offsetTop??0
    // 窄屏酒馆的头像、楼层边距会把正文压至约 200px。全图可借用两侧空白，
    // 至少留出 304px 给搜索和两行工具栏，始终以实际可见宽度为上限。
    const w=Math.min(Math.max(304,bounds.width||width),width)
    const x=bounds.width<w?left+(width-w)/2:bounds.left
    // 视口先于 resize 回调收窄时，CSS 仍保留原左右余量，防止首帧工具栏出界。
    const gap=Math.max(0,window.innerWidth-w)
    Object.assign(frame.style,{width:w+'px',height:height+'px',top:top+'px',
      maxWidth:'min(100dvw, max(304px, 100dvw - '+gap+'px))',
      left:Math.max(left,Math.min(x,left+width-w))+'px'})
  }
  Object.assign(frame.style,{position:'fixed',inset:'auto',zIndex:'2147483647',
    margin:'0',padding:'0',maxHeight:'100dvh'})
  if(frame.showPopover){
    frame.popover='manual'
    frame.showPopover()
  }
  fit()
  const observer=new ResizeObserver(fit)
  observer.observe(space)
  const events=new AbortController()
  const options={signal:events.signal}
  window.addEventListener('resize',fit,options)
  viewport?.addEventListener('resize',fit,options)
  viewport?.addEventListener('scroll',fit,options)
  function restore(){
    events.abort()
    observer.disconnect()
    frame.removeAttribute('popover')
    frame.style.cssText=css
    frame.style.height=space.style.height
    space.remove()
  }
  frame.contentWindow.addEventListener('pagehide',restore,options)
  return restore
}
// 同一正文、同一数值摘要也可以是两个候选。槽位改号、重封或同值修订均使旧页面失效。
export function volumeRevision({floor,swipe,candidateId,revision,commitVersion,bindingHash,statHash}){
  return JSON.stringify([floor,swipe,candidateId,revision,commitVersion,bindingHash,statHash])
}
export function displayVolume(item,{model,state,i,old,st,art,controller,scope,chatId,bound,refresh,close,focus,photo}){
  const {slot,host,box}=item
  const owner=scope?.()??chatId
  const chat=st.chat,expectedHash=slot.remake_meta.statHash
  const expectedRevision=volumeRevision(slot.remake_meta)
  const {candidateId,revision,commitVersion,swipe}=slot.remake_meta
  const frame=document.createElement('iframe')
  const space=document.createElement('div')
  frame.title='第 '+i+' 楼 · 山河人物志'
  frame.style.cssText='display:block;width:100%;height:640px;border:0;color-scheme:normal'
  const readonly=old||model.dead
  function guard(){
    if(readonly||!frame.isConnected||!bound()||(scope?.()??chatId)!==owner||chat!==st.chat||i!==chat.length-1||
       SillyTavern.getContext().getCurrentChatId()!==chatId||selected(chat,i)!==slot||
       expectedHash!==slot.remake_meta.statHash)throw Error('请回最新已结算的候选操作。')
    if(st.isGenerating?.()||controller.isRunning()||controller.hasPendingDraft())throw Error('请先完成当前回合。')
  }
  // 预览和提交均绑定创建这本人物志时的楼层、聊天、槽位与修订。预览完成时再查一次。
  function guardDelete(){
    guard()
    if(frame!==item.frame||!expectedHash||slot.remake_expired||volumeRevision(slot.remake_meta)!==expectedRevision)
      throw Error('候选已变化，请重新打开人物志。')
    if(model.battle)throw Error('战斗中不能删除。')
    if(st.swipeState==='swiping')throw Error('请等候选切换完成。')
    const status=controller.recoveryStatus?.()
    if(status?.readOnly||status?.canExport)throw Error(status.message||'请先处理待核回合或解除只读状态。')
    if(typeof controller.previewFolioDelete!=='function'||typeof controller.deleteFolio!=='function')
      throw Error('当前版本不支持删除。')
  }
  const deletion={
    reason(){
      try{guardDelete();return ''}
      catch(e){return e.message||'当前不能删除。'}
    },
    async preview(targets){
      guardDelete()
      const result=await controller.previewFolioDelete({chatId,slot,expectedHash,targets:structuredClone(targets)})
      guardDelete()
      return result
    },
    async submit(targets,expectedPlanHash){
      guardDelete()
      if(!expectedPlanHash)throw Error('请先核对删除清单。')
      const result=await controller.deleteFolio({chatId,slot,expectedHash,targets:structuredClone(targets),expectedPlanHash})
      if(!result?.ok)throw Error(result?.error||result?.message||'未收到保存回执，请重新打开人物志核对。')
      const updated=selected(chat,i),meta=updated?.remake_meta
      if(!bound()||chat!==st.chat||i!==chat.length-1||(scope?.()??chatId)!==owner||
        SillyTavern.getContext().getCurrentChatId()!==chatId||!meta||updated!==result.slot||
        !result.hash||result.hash!==meta.statHash||result.hash===expectedHash||result.planHash!==expectedPlanHash||
        meta.swipe!==swipe||meta.candidateId!==candidateId||meta.commitVersion!==commitVersion||
        (revision!=null&&meta.revision!==revision+1))
        throw Error('未确认原候选的保存结果，请重新打开人物志核对。')
      state.focus='edit'
      state.deleted={revision:volumeRevision(meta),count:targets.length}
      refresh()
      return result
    }
  }
  const atlas={}
  if(bundled)for(const [path,file] of [['合卷/卷底.webp','world.webp'],['州界/舒体.webp','states.webp']]){
    const key='ui/opening/media/'+file
    atlas[path]=art?.url(key,url('../../'+key))??url('../../'+key)
  }
  frame.folioPort={
    model,theme:globalThis.RemakeTheme,icons:globalThis.RemakeIcons,scope:owner,deletion,
    deletionNotice(){
      const result=state.deleted
      if(!result||old||selected(st.chat,i)!==slot)return ''
      delete state.deleted
      return result.revision===expectedRevision?'已删除 '+result.count+' 项，当前候选已保存。':''
    },
    local:state.local,old,readonly,previous:state.book,focus,
    portrait:heroImage(model.people[0],photo,art),media:resource,images:Object.keys(images),
    mapRoot:url(bundled?'book/map/':'../../../../map/'),atlas,fullMap,
    relicArt(kind){
      const id='relic-'+kind
      return {portrait:openingImage(id,art),wide:painting[id+'-wide']?openingImage(id+'-wide',art):null}
    },
    resize(height){(space.isConnected?space:frame).style.height=height+'px'},
    expandAtlas(){return expandAtlas(frame,space)},
    remember(view){
      state.book=Object.fromEntries(['person','group','tab','world','slot','move','ally','kind','craft','filter','goods','find','order','design','newsKind']
        .map(k=>[k,view[k]]))
    },
    fold(){state.closed=true;state.focus='fold';close(slot);refresh()},
    switchLocal(local){state.local=local;state.focus=local?'local':'live';refresh()},
    draft(command,previous){
      guard()
      const orders=model.people.find(x=>x.orders.some(y=>y[1]===command))?.orders
      appendCommand(command,previous,orders)
    },
    async run(person,operation){
      guard()
      const id=model.people.find(x=>x.id===person)?.actor
      if(!id)throw Error('当前候选找不到此人。')
      const args={chatId,slot,id,expectedHash}
      if(operation.type==='follow')await controller.setNpcFollow({...args,follow:operation.follow})
      else await controller.setFolio({...args,operation})
      refresh()
    },
    error(e){
      if(frame!==item.frame)return
      frame.remove()
      box.style.removeProperty('display')
      console.warn('[Cultivation-Remake] 人物志加载失败',e)
      item.panel.innerHTML='<p role="alert">人物志加载失败，请收起后重试。</p><button data-action="fold">收起</button>'
    }
  }
  frame.srcdoc=html
  frame.onload=()=>{if(!frame.contentWindow?.syncTheme)frame.folioPort.error(Error('无法载入人物志脚本。'))}
  box.style.display='none'
  item.frame?.remove()
  item.frame=frame
  host.shadowRoot.append(frame)
}
