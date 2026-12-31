import {readPreset,compatibility,applyCompatibility,analysisRoute,prepareAnalysis,analyzeOnce} from '../../src/compatibility.mjs'
import {inspectProfileBadge} from '../../src/transport.mjs'
import {add,button,field,select,fold,row,note,glyph,pretty} from './dom.mjs'

function mirror(env,id,value){
  env.guard()
  const target=env.settingsBox?.querySelector('#remake_d_'+id)
  if(!target||target.disabled)throw Error('请先在酒馆扩展设置中核对当前角色与连接。')
  if(typeof value==='boolean')target.checked=value
  else{
    target.value=value
    if(target.value!==value)throw Error('插头已变化，请刷新。')
  }
  target.dispatchEvent(new Event('change',{bubbles:true}))
}
function toggle(env,id,title,hint){
  const source=env.settingsBox?.querySelector('#remake_d_'+id)
  const line=add(env.root,'div',null,'pref-line')
  const desc=add(line,'div')
  add(desc,'strong',title)
  const note=add(desc,'small',hint,'pref-note')
  note.id='pref-note-'+id
  const box=field(line,'',source?.checked,'checkbox')
  box.setAttribute('aria-label',title)
  box.setAttribute('aria-describedby',note.id)
  box.disabled=!source||source.disabled||env.controller.isRunning()
  box.onchange=async()=>{
    try{
      mirror(env,id,box.checked)
      box.checked=source.checked
      if(id==='bind_char')await env.go('game')
    }catch(e){box.checked=!!source?.checked;env.notice(e.message,true)}
  }
}
export function game(env){
  const {root,cfg,preferences,signal}=env
  root.classList.add('pref-page')
  const themes=add(root,'div',null,'pref-themes')
  for(const [value,title,key] of [['light','日间','sun'],['dark','夜间','moon']]){
    const b=button(themes,title,()=>RemakeTheme.set(value),'pref-theme pref-'+value)
    glyph(b,key)
    glyph(add(b,'span'),'check')
    const off=RemakeTheme.subscribe(()=>b.setAttribute('aria-pressed',String(RemakeTheme.value===value)))
    signal.addEventListener('abort',off,{once:true})
  }
  const scale=field(root,'面板字号',cfg.controlScale??100,'range')
  Object.assign(scale,{min:85,max:125,step:5,value:cfg.controlScale??100})
  const out=add(root,'output',scale.value+'%')
  scale.oninput=()=>{out.textContent=scale.value+'%';preferences({controlScale:Number(scale.value)})}
  const motion=field(root,'界面动效',cfg.controlMotion!==false,'checkbox')
  motion.onchange=()=>preferences({controlMotion:motion.checked})
  add(root,'h2','游戏偏好')
  toggle(env,'bind_char','绑定当前角色卡','在这张单人卡的聊天输入框上方显示「本格行动」。')
  toggle(env,'auto_chapters','自动章节总结与封卷','回合保存后按需整理记忆，可能额外调用一次规划连接。')
  const source=env.settingsBox?.querySelector('#remake_d_allow_nsfw')
  if(source)toggle(env,'allow_nsfw',source.labels[0].textContent.trim(),env.settingsBox.querySelector('#remake_d_nsfw_note').textContent)
}
export function models(env){
  const {root,cfg,ctx}=env
  const profiles=ctx.extensionSettings.connectionManager?.profiles??[]
  const o=ctx.chatCompletionSettings,api=o?.chat_completion_source
  note(root,'正文由酒馆的连接和预设生成。当前来源　'+(ctx.mainApi==='openai'?api??'未提供':ctx.mainApi??'未提供'))
  const sel=select(root,'规划与结算共用插头',[['','请选择'],...profiles.map(p=>[p.id,p.name+' · '+p.api])],cfg.profileId??'')
  sel.disabled=!env.settingsBox||env.controller.isRunning()
  const badge=note(root,inspectProfileBadge(profiles.find(p=>p.id===sel.value)).text)
  sel.onchange=()=>{
    try{mirror(env,'profile_sel',sel.value);badge.textContent=inspectProfileBadge(profiles.find(p=>p.id===sel.value)).text}
    catch(e){env.notice(e.message,true);sel.value=cfg.profileId??''}
  }
  toggle(env,'disable_think','DeepSeek 自动关闭思考','沿用酒馆规划和核验连接的思考选项。')
  preset(env,profiles)
}
function preset(env,profiles){
  const {root,snapshot:s,cfg,ctx,getCtx,preferences,guard,signal}=env
  const state=()=>compatibility(getCtx(),s?.ref)
  const {preset,rule,warnings}=state(),a=ctx.remakeCompatibility?.adapter
  add(root,'h2','预设与插件兼容')
  for(const x of warnings)add(root,'p',x.name+' · '+x.reason+'　'+x.action,'danger')
  if(!s?.bound)return note(root,'请先在单人卡绑定本插件。')
  if(!preset)return note(root,'无法核对。请在酒馆聊天补全的提示词管理器、正则扩展里检查启用状态。')
  note(root,preset.name+' · '+preset.version+(rule?' · 已收录':' · 暂无完全匹配的作者记录'))
  if(rule){
    for(const t of rule.targets)note(root,(t.required?'必关 · ':'建议 · ')+t.name+'　'+t.reason+'　'+t.action)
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
  const box=fold(root,'分析当前预设')
  note(box,'仅供建议。只选要发送的提示词条目与正则，可裁剪为原文中的一段。资料会交给选定服务，可能计费。不附带聊天、人物或存档。')
  const options=[['','请选择插头']],choices=[]
  for(const p of profiles){
    try{
      const route=analysisRoute(ctx,p.id)
      options.push([p.id,(p.name??'酒馆')+' · '+route.label])
      choices.push(p)
    }catch{note(box,(p.name??'插头')+' 暂不可用。请核对聊天补全、模型、代理和当前认证。')}
  }
  for(const [key,name,test] of [['ds','DeepSeek',/deepseek/i],['gemini','Gemini',/gemini|makersuite/i]]){
    const available=choices.filter(p=>test.test(p.api+' '+p.model))
    const id=cfg.analysisProfiles?.[key]
    if(available.some(p=>p.id===id))options.push(['@'+key,'插件保存 · '+name])
    const pick=select(box,'插件保存的 '+name+' 插头',[['','未保存'],...available.map(p=>[p.id,p.name])],id??'')
    pick.onchange=()=>{preferences({analysisProfiles:{...cfg.analysisProfiles,[key]:pick.value}});env.go('models')}
  }
  note(box,'插件仅保存插头引用。实际认证由酒馆管理。')
  const route=select(box,'本次分析连接',options)
  const list=fold(box,'选择已启用项目')
  const edits=preset.rows.filter(r=>r.active&&r.body.trim()).map(r=>{
    const check=field(list,r.scope+' · '+r.name,false,'checkbox')
    const body=field(list,'待分析文字',r.body,'area')
    return {check,body,id:r.id}
  })
  const preview=add(box,'div')
  let revision=0
  function clear(){revision++;preview.replaceChildren()}
  list.oninput=route.onchange=clear
  button(box,'预览发往模型的内容',()=>{
    guard()
    clear()
    const token=revision
    if(readPreset(getCtx())?.revision!==preset.revision)throw Error('预设已变动，请刷新')
    const id=route.value.startsWith('@')?cfg.analysisProfiles[route.value.slice(1)]:route.value
    const items=edits.filter(x=>x.check.checked).map(x=>({id:x.id,body:x.body.value}))
    const plan=prepareAnalysis(getCtx(),id,items)
    note(preview,plan.route.label+'　仅检查 '+items.length+' 项，未检查 '+(edits.length-items.length)+' 项。请检查是否包含隐私。')
    add(preview,'pre',pretty(plan.messages))
    button(preview,'确认付费风险并仅分析一次',async b=>{
      guard()
      if(env.controller.isRunning())throw Error('请等待当前回合结束。')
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
