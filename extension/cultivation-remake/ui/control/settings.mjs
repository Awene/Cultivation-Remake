import {approved,readPreset,compatibility,applyCompatibility,analysisRoute,prepareAnalysis,analyzeOnce} from '../../src/compatibility.mjs'
import {displayName,setupReference} from '../../src/onboarding.mjs'
import {connections,onboarding} from './onboarding.mjs'
import {add,button,field,fold,note,pretty} from './dom.mjs'

import {getCharacterKey,isBoundSingleChat} from '../../src/host-tt.mjs'

function toggle(env,parent,id,title,hint,checked,save){
  const line=add(parent,'div',null,'pref-line')
  const desc=add(line,'label')
  desc.htmlFor='pref-'+id
  add(desc,'strong',title)
  const help=add(desc,'small',hint,'pref-note')
  help.id='pref-note-'+id
  const box=field(line,'',checked(),'checkbox')
  box.id=desc.htmlFor
  box.name=id
  box.autocomplete='off'
  box.setAttribute('aria-label',title)
  box.setAttribute('aria-describedby',help.id)
  box.disabled=env.controller.isRunning()
  box.onchange=async()=>{
    try{
      env.guard()
      if(env.controller.isRunning())throw Error('请等当前回合结束后再操作。')
      save(box.checked)
      env.refresh()
      if(id==='bind_char')await env.go('game')
    }catch(error){box.checked=checked();env.notice(error.message,true)}
  }
}
export function setup(env){onboarding(env)}
export function game(env){
  const {root,cfg,preferences,controller}=env
  root.classList.add('pref-page')
  const scale=field(root,'面板字号',cfg.controlScale??100,'range')
  Object.assign(scale,{name:'controlScale',min:85,max:125,step:5,value:cfg.controlScale??100})
  const out=add(root,'output',scale.value+'%')
  scale.oninput=()=>{out.textContent=scale.value+'%';preferences({controlScale:Number(scale.value)})}
  const motion=field(root,'界面动效',cfg.controlMotion!==false,'checkbox')
  motion.name='controlMotion'
  motion.onchange=()=>preferences({controlMotion:motion.checked})
  button(root,'环境检测与角色卡导入',()=>env.go('home',true))
  add(root,'h2','所有绑定卡共用')
  toggle(env,root,'auto_chapters','自动章节总结与封卷','回合保存后按需整理记忆，可能额外调用一次 Agent 模型。',
    ()=>cfg.autoChapters!==false,value=>{
      preferences({autoChapters:value})
      if(!value)controller.cancelChapters()
    })
  toggle(env,root,'allow_nsfw','发送私密档案','仅在亲密场景向正文模型发送本轮指定成年虚构角色的私密档案。关闭后保留已有存档和聊天记录。',
    ()=>cfg.allowNsfw===true,value=>preferences({allowNsfw:value}))
  const advanced=fold(root,'高级设置')
  note(advanced,'官方入口卡会自动绑定。已有存档沿用原版本。')
  const key=getCharacterKey(env.ctx)
  if(!key)return note(advanced,'打开单人角色卡后可手动调整绑定。')
  toggle(env,advanced,'bind_char','手动绑定当前单人卡','仅影响这张卡。绑定后可在聊天输入框上方使用「本格行动」。',
    ()=>isBoundSingleChat(env.getCtx()),value=>{
      if(getCharacterKey(env.getCtx())!==key)throw Error('角色卡已变化，请刷新。')
      preferences({boundCharacters:{...cfg.boundCharacters,[key]:value}})
      if(!value){controller.cancel();controller.cancelChapters()}
      controller.syncOwner?.()
    })
}
export function models(env){
  connections(env,env.root,()=>env.go('models'))
  preset(env)
}
function preset(env){
  const {root,snapshot:s,cfg,ctx,getCtx,preferences,guard,signal}=env
  const hostVersion=env.st?.displayVersion
  const state=()=>s?.bound?compatibility(getCtx(),s.ref,approved,{hostVersion}):
    compatibility(getCtx(),setupReference(env.controller.releases,s,env.session.releaseId||env.selectedRelease||undefined),approved,{includeCharacter:false,hostVersion})
  const {preset,rule,warnings}=state(),a=ctx.remakeCompatibility?.adapter
  add(root,'h2','预设与插件兼容')
  if(!approved.plugins.length)note(root,'暂无已核实的插件冲突记录，其他插件的兼容性仍未验证。')
  for(const x of warnings)add(root,'p',x.name+' · '+x.reason+'　'+x.action,'danger')
  if(!preset)return note(root,'无法核对。请在酒馆聊天补全的提示词管理器、正则扩展里检查启用状态。')
  note(root,displayName(preset.name)+' · '+preset.version+(rule?' · 已收录':' · 暂无完全匹配的作者记录'))
  if(rule){
    if(rule.scope)note(root,rule.scope)
    if(rule.manualOnly){
      const enabled=rule.targets.filter(t=>preset.rows.some(r=>r.id===t.id&&r.active&&!t.required))
      if(enabled.length)note(root,'建议在专用副本关闭这些额外格式及回顾项 · '+enabled.map(t=>t.name).join('、'))
      return
    }
    for(const t of rule.targets)note(root,(t.required?'必关 · ':'建议 · ')+t.name+'　'+t.reason+'　'+t.action)
    if(!s?.bound)return note(root,'请先绑定单人卡，再核对本卡的适配操作。')
    if(a?.cardOnly){
      const run=async restore=>{
        guard()
        if(env.controller.isRunning()||!confirm(restore?'还原本卡由适配关闭的项目？':'在当前卡关闭本版已核实的必关项？'))return
        const previous=cfg.controlRestore
        const rec=await applyCompatibility(state,a,restore?previous:null)
        preferences({controlRestore:restore?null:rec})
        env.refresh()
        await env.go('models')
      }
      if(!cfg.controlRestore)button(root,'应用本版适配',()=>run(false))
      else button(root,'还原上次适配',()=>run(true))
    }else note(root,'酒馆未提供单卡开关，请按说明手动核对。')
    return
  }
  if(!s?.bound)return note(root,'请先绑定单人卡，再按需发起预设分析。')
  const box=fold(root,'分析当前预设')
  note(box,'仅供建议。只选要发送的提示词条目与正则，可裁剪为原文中的一段。资料会交给 Agent 模型，可能计费。不附带聊天、人物或存档。')
  try{note(box,'使用 Agent 模型 · '+displayName(analysisRoute(ctx,cfg.profileId).label))}
  catch{return note(box,'请先核对上方 Agent 模型插头。')}
  const list=fold(box,'选择已启用项目')
  const edits=preset.rows.filter(r=>r.active&&r.body.trim()).map(r=>{
    const check=field(list,r.scope+' · '+r.name,false,'checkbox')
    const body=field(list,'待分析文字',r.body,'area')
    return {check,body,id:r.id}
  })
  const preview=add(box,'div')
  let revision=0
  function clear(){revision++;preview.replaceChildren()}
  list.oninput=clear
  button(box,'预览发往模型的内容',()=>{
    guard()
    clear()
    const token=revision
    if(readPreset(getCtx())?.revision!==preset.revision)throw Error('预设已变动，请刷新')
    const id=cfg.profileId
    const items=edits.filter(x=>x.check.checked).map(x=>({id:x.id,body:x.body.value}))
    const plan=prepareAnalysis(getCtx(),id,items)
    note(preview,plan.route.label+'　仅检查 '+items.length+' 项，未检查 '+(edits.length-items.length)+' 项。请检查是否包含隐私。')
    add(preview,'pre',pretty(plan.messages))
    button(preview,'确认付费风险并仅分析一次',async b=>{
      guard()
      if(env.controller.isRunning())throw Error('请等待当前回合结束。')
      if(cfg.profileId!==plan.route.id)throw Error('插头已变化，请重新预览。')
      b.remove()
      // 一次性按钮已移除，通用错误处理找不到它原来的面板。
      let result
      try{result=await analyzeOnce(getCtx,plan,signal)}
      catch(error){
        if(!signal.aborted&&revision===token)env.notice(error.message,true)
        return
      }
      if(revision!==token)return
      guard()
      const output=add(preview,'div')
      note(output,'模型建议仅供手动核对，不会应用或形成警告。')
      for(const r of result)add(output,'p',[preset.rows.find(p=>p.id===r.id)?.name,r.建议,r.理由,r.影响].join('　'))
    })
  })
  box.append(preview)
  const timer=setInterval(()=>{if(preview.childElementCount&&readPreset(getCtx())?.revision!==preset.revision)clear()},1200)
  signal.addEventListener('abort',()=>clearInterval(timer),{once:true})
}
