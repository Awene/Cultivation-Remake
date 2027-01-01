// TT 2.5.1 保存时用 skipUpdate 避免 updateList 重放整份预设和切换模型。
// 对当前宿主的已存预设与生效配置仅同步核实过的布尔开关，绝不执行建议文本。
import {hashText} from '../lib/settlement/mvu-commit.mjs'
import {assertAnalysis,compatibility,approved} from './compatibility.mjs'
const digest=x=>hashText(JSON.stringify(x))
const snapshots=new WeakMap(),history=new Map()
let saving=false
const fn='setting/function_calling'
const stale=()=>{throw Error('预设、模型或聊天已变化，请刷新后重新核对。')}
const manual='请在酒馆的聊天补全预设中手动调整。'
const activeOrder=o=>{
  const groups=o?.prompt_order?.filter(g=>Number(g.character_id)===100001)
  return groups?.length===1?groups[0].order:null
}
function pointer(o,id){
  if(id===fn)return typeof o.function_calling==='boolean'?[o,'function_calling']:null
  if(!id.startsWith('prompt/'))return
  const key=id.slice(7)
  const order=activeOrder(o)?.filter(x=>x.identifier===key)
  const prompts=o.prompts?.filter(p=>p.identifier===key)
  if(order?.length!==1||prompts?.length!==1||prompts[0].marker||typeof order[0].enabled!=='boolean')return
  return [order[0],'enabled',prompts[0].content]
}
function canEdit(saved,live,id,from=true){
  const a=pointer(saved,id),b=pointer(live,id)
  return a&&b&&a[0][a[1]]===from&&b[0][b[1]]===from&&a[2]===b[2]
}
function inspect(ctx,ref,options){
  const {preset,rule,warnings}=compatibility(ctx,ref,approved,options)
  if(!preset)return {}
  const manager=ctx.getPresetManager('openai'),live=ctx.chatCompletionSettings
  const name=preset.name
  let saved
  try{saved=manager?.getCompletionPresetByName?.(name)}catch{}
  const writable=!!(saved&&typeof manager.savePreset==='function'&&activeOrder(saved)&&activeOrder(live)&&
    manager.getSelectedPresetName()===name&&(!live.preset_settings_openai||live.preset_settings_openai===name))
  const key=digest([name,preset.revision,saved,live.prompts,live.prompt_order,live.function_calling,
    live.chat_completion_source,live.custom_url,live.custom_api_format,ctx.getChatCompletionModel?.(live)??live.custom_model,
    live.temp_openai,live.top_p_openai,live.show_thoughts,live.reasoning_effort,live.openai_max_tokens,
    ctx.characterId,ctx.getCurrentChatId?.(),ref?.releaseId,rule?.revision])
  return {key,name,manager,saved,live,writable,preset,rule,warnings}
}

export function presetReview(ctx,ref,options={},analysis){
  const state=inspect(ctx,ref,options)
  const {preset,rule,warnings,writable,saved,live,name,key}=state
  if(!preset)return {rows:[]}
  const active=id=>preset.rows.find(x=>x.id===id&&x.active)
  const rows=[]
  if(rule?.promptSwitches){
    for(const item of [...rule.targets,...warnings.filter(w=>w.id===fn)]){
      if(item.infoOnly||item.id!==fn&&!active(item.id))continue
      rows.push({id:item.id,name:item.name,reason:item.reason,required:item.required,off:true})
    }
  }else if(analysis){
    assertAnalysis(ctx,analysis,ctx.extensionSettings.cultivationRemakePlanD?.profileId)
    for(const r of analysis){
      const row=active(r.id)
      if(!row)stale()
      rows.push({id:r.id,name:row.name,reason:r.理由+'　影响 · '+r.影响,advice:r.建议,off:r.建议==='建议关闭'})
    }
  }
  for(const r of rows){
    r.editable=!!(r.off&&writable&&canEdit(saved,live,r.id))
    Object.freeze(r)
  }
  const undo=history.get(name)?.at(-1)
  const review=Object.freeze({key,preset,rule,rows:Object.freeze(rows),writable,undo:!!undo&&undo.key===key})
  snapshots.set(review,{ref,options,analysis,undo})
  return review
}

function setSwitch(o,id,value){
  const [target,key]=pointer(o,id)
  target[key]=value
}
async function refreshControls(ctx,changed){
  ctx.saveSettingsDebounced?.()
  if(globalThis.location?.hostname!=='tauri.localhost')return
  const host=await import('/scripts/openai.js')
  if(changed.includes(fn)){
    const selector=host.settingsToUpdate?.function_calling?.[0]
    const input=selector&&document.querySelector(selector)
    if(input)input.checked=ctx.chatCompletionSettings.function_calling
  }
  await host.promptManager?.render?.(false)
}

export async function saveSwitches(getCtx,review,ids,{undo=false,guard=()=>{}}={}){
  const current=snapshots.get(review)
  if(!current||saving)throw Error('请先刷新，或等待本次保存结束。')
  const {ref,options,analysis}=current
  const check=()=>{
    guard()
    const ctx=getCtx(),state=inspect(ctx,ref,options)
    if(!state.writable)throw Error('无法安全保存当前版本。'+manual)
    if(state.key!==review.key)stale()
    if(analysis)assertAnalysis(ctx,analysis,ctx.extensionSettings.cultivationRemakePlanD?.profileId)
    return state
  }
  const {name,manager,saved,live}=check()
  const stack=history.get(name)??[]
  if(undo){
    if(!review.undo||current.undo!==stack.at(-1))stale()
    ids=current.undo.ids
  }
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||
    ids.some(id=>(!undo&&!review.rows.some(r=>r.id===id&&r.editable))||!canEdit(saved,live,id,!undo)))
    throw Error('只能调整本次核对过的开关。'+manual)
  const selected=[...ids]
  const before=structuredClone(saved),next=structuredClone(saved)
  for(const id of selected)setSwitch(next,id,undo)
  saving=true
  try{
    try{await manager.savePreset(name,next,{skipUpdate:true})}
    catch{throw Error('酒馆未确认保存，请刷新检查当前预设。没有自动重试。')}
    try{
      const after=check()
      if(after.saved!==saved||after.live!==live)stale()
    }catch(error){
      // 保存等待中切换了页面或预设，只允许还原刚写过且没有第三方更新的同一份原件。
      if(digest(manager.getCompletionPresetByName?.(name))===digest(before)){
        try{await manager.savePreset(name,before,{skipUpdate:true})}
        catch{throw Error('保存期间发生变化且还原失败，请在酒馆核对原预设。')}
      }else throw Error('保存期间预设另有改动，已停止同步，请在酒馆核对。')
      throw error
    }
    for(const id of selected){
      setSwitch(saved,id,undo)
      setSwitch(live,id,undo)
    }
    const now=inspect(getCtx(),ref,options)
    if(!selected.every(id=>canEdit(now.saved,now.live,id,undo)))throw Error('保存后未能核实开关，请在酒馆检查。')
    if(undo)stack.pop()
    else stack.push({key:now.key,ids:selected})
    history.set(name,stack)
    try{await refreshControls(getCtx(),selected)}
    catch{throw Error('预设已保存。酒馆界面刷新失败，请重新打开提示词管理器。')}
  }finally{saving=false}
}
