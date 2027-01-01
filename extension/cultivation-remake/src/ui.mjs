// 只在已绑定的单人卡显示本局操作，不接管原生发送键。
import '../ui/theme.js'
import { compatibility,approved } from './compatibility.mjs'
import { mountBackup } from './backup-ui.mjs'
import { mountReleases } from './release-ui.mjs'
import '../ui/npc-draft.js'
import { openProfileEditor } from '../ui/profile-editor.mjs'
import { icon } from '../ui/opening/icons.mjs'
import { actionTools, mountReader } from '../ui/reader/index.mjs'
import { ensureExtensionSettings, getCharacterKey, isBoundSingleChat, recoveryIdentity } from './host-tt.mjs'
import { shellVersion } from './release-context.mjs'
import { stages } from './turn-progress.mjs'
import { savedProfiles, displayName, planningStatus, storyStatus } from './onboarding.mjs'
import { frameAvatar, validatePortrait } from '../ui/opening/portrait.mjs'
import { peekStat, readStat } from './history.mjs'
import { canStartOpening, mountEntrance } from './entrance.mjs'
import { managementOptions } from '../lib/npc/importance.mjs'
import { gradeFields, hashText } from '../lib/settlement/mvu-commit.mjs'

function downloadFile(bytes,type,filename) {
  const url=URL.createObjectURL(new Blob([bytes],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=filename
  try { link.click() } finally { setTimeout(()=>URL.revokeObjectURL(url),30000) }
}

function openCreator(ctx,controller,chat,animate=false) {
  if(document.getElementById('remake-opening'))return
  const source=ctx.getCurrentChatId?.()
  if (!source || !isBoundSingleChat(ctx) || controller.isRunning() || controller.hasPendingDraft()) return
  const dialog=document.createElement('dialog')
  dialog.id='remake-opening'
  dialog.remakeSource=recoveryIdentity(ctx)
  dialog.setAttribute('aria-label','月下问道 · 自定义开局')
  const frame=document.createElement('iframe')
  frame.title='本格修仙 · 月下问道'
  const close=document.createElement('button')
  close.type='button'
  close.textContent='×'
  close.setAttribute('aria-label','关闭自定义开局')
  const mayClose=()=>!close.disabled&&frame.remakeOpening?.mayClose?.()!==false
  close.onclick=()=>{if(mayClose())dialog.close()}
  dialog.oncancel=e=>{if(!mayClose())e.preventDefault()}
  dialog.onclose=()=>{
    frame.remakeOpening.releaseTheme?.()
    dialog.remove()
  }
  // 仅本次打开的同源页面持有回调。不会从聊天正文监听建档消息。
  let sourceRelease
  try{
    if(controller.releases)sourceRelease=controller.openingSource()
    else controller.cardRelease?.()
  }catch(e){alert(e.message);return}
  frame.remakeOpening={
    preview:sourceRelease?.preview,
    artURL:(path,fallback)=>controller.art?.url(path,fallback)??fallback,
    theme:RemakeTheme,
    card:ctx.characters[ctx.characterId].name,
    previewOnly:controller.recoveryStatus?.().readOnly || !canStartOpening(ctx,chat),
    async start(choices) {
      if (!dialog.open || close.disabled || dialog.remakeSource!==recoveryIdentity(SillyTavern.getContext())) throw Error('原聊天已切换，请重新打开开局。')
      close.disabled=true
      try {
        await controller.startOpening(choices,source,()=>dialog.close(),sourceRelease?.ref)
      } finally { close.disabled=false }
    }
  }
  frame.src=new URL('../ui/opening/index.html?tt'+(animate?'#rain':''),import.meta.url).href
  dialog.append(frame,close)
  if(controller.releases) {
    const menu=document.createElement('details'),summary=document.createElement('summary')
    menu.className='remake-opening-resources'
    summary.textContent='版本、图包与备份'
    const tip=document.createElement('div')
    tip.textContent='图包可跳过。更换版本或图包后，请先封存选择，再重开此页。'
    menu.append(summary,tip)
    const refresh=mountReleases(menu,controller,downloadFile,()=>{})
    const backups=document.createElement('div')
    menu.append(backups)
    const review=mountBackup({root:backups,controller,save:downloadFile,refresh:()=>{
      if (controller.currentRelease()) dialog.close()
    }})
    menu.ontoggle=()=>{review();if(menu.open)refresh()}
    dialog.append(menu)
  }
  document.body.append(dialog)
  dialog.showModal()
  // 过场会禁用 iframe，先让弹窗接收 Esc。水墨散尽后由 playInk 把焦点交给开局页。
  if(animate)dialog.focus({preventScroll:true})
  else frame.focus()
  return dialog
}

export function fillManagementCommand(input,command,actions=[]) {
  if (!input || !command || input.disabled || input.readOnly) return
  const levels=actions.filter(a=>a.target)
  const choices=levels.some(a=>a.command===command) ? levels : [{command}]
  globalThis.RemakeNpcDraft.revise(input,choices,command)
  input.focus()
}

// 只读最后一楼已选候选的 MVU。旧楼面板没有修改当前人物的权限。
function selectedRosterSlot(chat) {
  const msg=chat?.at(-1)
  if (!msg || msg.is_user || msg.is_system) return
  const swipe=msg.swipe_id ?? 0
  const vars=msg.variables?.[swipe]
  const meta=vars?.remake_meta, input=chat.at(-2)
  if (!meta?.commitVersion || meta.swipe!==swipe || vars.remake_pending || vars.remake_expired ||
      (meta.floor!=null && meta.floor!==chat.length-1) ||
      (meta.textHash && (typeof msg.mes!=='string' || meta.textHash!==hashText(msg.mes))) ||
      (meta.inputHash && (!input?.is_user || input.is_system || typeof input.mes!=='string' ||
        meta.inputHash!==hashText(input.mes)))) return
  return vars
}

export function currentRoster(chat) {
  const save=peekStat(selectedRosterSlot(chat))
  if (!save) return []
  const list=managementOptions(save)
  // 自定义雪谷开局只看见绿衫修士。与楼层状态栏同口径，不用内部姓名拼指令。
  if (save.开局?.雪谷同行 && !save.人物.厉无常?.npc信息?.称呼) {
    const stranger=list.find(x=>x.id==='npc_enemy_li')
    if (stranger) Object.assign(stranger,{label:'绿衫修士',anonymous:true,actions:[]})
  }
  return list
}

// 只取所选候选已经公开的文字。重要性不授权显示人物书或内部背景。
export function rosterBackground(info) {
  if (!info) return []
  return [
    ['关系',info.道侣?'道侣':info.关系],
    ['外貌',info.隐藏预设外貌?undefined:info.外貌],
    ['着装',info.着装],
    ...Object.values(gradeFields).map(key=>[key,info.公开档案?.[key]])
  ].filter(([,v])=>typeof v==='string' && v.trim())
}

// 只读取酒馆已有配置。模型设置与实际发送使用同一套连接检测。
function connectionIssue(ctx,cfg,phase){
  const issue=planningStatus(ctx,cfg.profileId).issue
  if(issue)return cfg.profileId?{code:'ROUTE_INVALID',text:'Agent 模型 · '+issue}:
    {code:'ROUTE_NOT_SELECTED',text:'未选择 Agent 模型，请在模型设置中选择连接。'}
  if(phase!=='settle'){
    const story=storyStatus(ctx).issue
    if(story)return {code:'STORY_CONNECTION',text:'正文模型 · '+story}
  }
}
export function checkConnections(ctx,cfg,phase){
  const issue=connectionIssue(ctx,cfg,phase)
  if(issue)throw Object.assign(Error(issue.text),{code:issue.code})
}

function contextView(ctx,chat,controller){
  const card=ctx.characters?.[ctx.characterId],bound=isBoundSingleChat(ctx)
  const chatId=ctx.getCurrentChatId?.(),name=displayName(card?.name,'未选角色')
  const sameName=card&&Array.isArray(ctx.characters)&&ctx.characters.some((c,i)=>String(i)!==String(ctx.characterId)&&c?.name===card.name)
  const title=ctx.groupId?'群聊不接管':(sameName?'#'+ctx.characterId+' ':'')+name+
    (sameName&&card.avatar?'（'+displayName(card.avatar)+'）':'')
  const status=ctx.groupId?'仅支持单人聊天':!card?'请选择角色卡':bound?'已绑定':'未绑定'
  let release='未选择',floor=bound?'未开局':'无本局'
  if(bound){
    try{
      const current=controller.currentRelease?.()
      const ref=current??controller.cardRelease?.()??controller.releases?.defaultId()
      const id=typeof ref==='string'?ref:ref?.releaseId
      const version=String(current?.rulesVersion??'').replace(/^plan-d-/i,'')
      const mark=id?.startsWith('official/')?id.slice(9,17):
        !id||id.startsWith('remake-dev/')?'开发版 '+(version||'v'+shellVersion):displayName(id)
      release=(current?'本局 ':'新局 ')+mark
    }catch{release='发行不可用'}
    if(chatId&&!canStartOpening(ctx,chat)&&chat.length){
      const tail=chat.at(-1),pending=tail?.is_user
      const i=chat.length-1-Number(!!pending)
      floor=(i<0?'无已选候选':'楼 '+i+' · 候选 '+((chat[i]?.swipe_id??0)+1))+(pending?' · 待回复':'')
    }
  }
  return {title,status,details:['卡 '+title,'聊天 '+(card&&!ctx.groupId?displayName(chatId,'未打开'):'未打开'),
    '发行 '+release,floor]}
}

// 旧版控制面板通过原控件的 change 事件保存设置。仅在打开面板时提供离线兼容，
// 不在酒馆设置中创建第二份下拉框、勾选项或配置。
function settingsSource(ctx,controller,refresh,current){
  const cfg=ensureExtensionSettings(ctx),key=getCharacterKey(ctx)
  const fields=document.createDocumentFragment()
  function source(id,value,apply){
    const field=document.createElement('input')
    field.id='remake_d_'+id
    if(typeof value==='boolean'){field.type='checkbox';field.checked=value}
    else field.value=value
    field.onchange=()=>{
      if(controller.isRunning()||!current()){
        if(typeof value==='boolean')field.checked=value
        else field.value=value
        return
      }
      value=field.type==='checkbox'?field.checked:field.value
      apply(value)
      ctx.saveSettingsDebounced?.()
      refresh()
    }
    fields.append(field)
    return field
  }
  source('profile_sel',cfg.profileId||'',value=>{
    if(value&&!savedProfiles(ctx).some(p=>p.id===value))return
    controller.cancelChapters()
    cfg.profileId=value
  })
  source('bind_char',isBoundSingleChat(ctx),value=>{
    if(!key||key!==getCharacterKey(ctx))return
    cfg.boundCharacters??={}
    cfg.boundCharacters[key]=value
    if(!value)controller.cancelChapters()
  }).disabled=!key
  source('auto_chapters',cfg.autoChapters!==false,value=>{
    cfg.autoChapters=value
    if(!value)controller.cancelChapters()
  })
  source('disable_think',cfg.disableThinking!==false,value=>{cfg.disableThinking=value})
  const label=document.createElement('label'),note=document.createElement('small')
  label.append(source('allow_nsfw',cfg.allowNsfw===true,value=>{cfg.allowNsfw=value}),'发送私密档案（NSFW）')
  note.id='remake_d_nsfw_note'
  note.textContent='所有绑定卡共用。仅在亲密场景向正文模型发送本轮指定成年人物的私密档案。'
  fields.append(label,note)
  return fields
}

export function mountPlanDUI({ st, controller }) {
  const getCtx = () => SillyTavern.getContext()
  let message='',lastContext,checkInput
  const settingsHost=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings')
  const entry=document.createElement('section')
  entry.id='remake_plan_d_settings'
  entry.className='remake-d-settings'
  entry.innerHTML=`
    <div class="remake-d-title">本格修仙 · 重构引擎 <small>v${shellVersion}</small></div>
    <div class="remake-d-card"><span></span><strong></strong></div>
    <button id="remake_d_control_settings" type="button" aria-haspopup="dialog">控制面板 · 环境检测</button>`
  settingsHost?.append(entry)
  const sendForm=document.querySelector('#send_form')||document.querySelector('#form_sheld')
  const actionBar=document.createElement('div')
  actionBar.id='remake_plan_d_bar'
  actionBar.className='remake-d-bar hidden'
  actionBar.innerHTML=actionTools
  sendForm?.before(actionBar)
  // 与聊天滚动区并列。TT 重绘楼层时不会移除提示，也不会挡住原生顶部抽屉。
  const top=document.createElement('section')
  top.id='remake-turn'
  top.hidden=true
  top.innerHTML=`<div class="remake-context" aria-label="本局"></div>
    <div class="remake-progress">
      <span id="remake_d_status_text" role="status" aria-atomic="true"></span>
      <div class="remake-steps"></div>
      <button type="button" id="remake_d_compat" hidden></button>
    </div>`
  const chatArea=document.getElementById('chat')
  if(chatArea?.parentNode)chatArea.before(top)
  else actionBar.before(top)
  const status=top.querySelector('[role=status]'),buttons=top.querySelector('.remake-steps')
  const context=top.querySelector('.remake-context')
  const contextItems=Array.from({length:4},()=>context.appendChild(document.createElement('span')))
  const themeButton=actionBar.querySelector('#remake_d_theme')
  themeButton.onclick=RemakeTheme.toggle
  RemakeTheme.subscribe(dark=>{
    const label='切换至'+(dark?'日间':'夜间')+'模式'
    themeButton.title=label
    themeButton.setAttribute('aria-label',label)
    themeButton.innerHTML=icon(dark?'day':'night')
  })
  const syncEntrance=mountEntrance({st,context:getCtx,bound:isBoundSingleChat,actionBar,
    enter:(ctx,animate)=>openCreator(ctx,controller,st.chat,animate)})
  const syncReader=mountReader(actionBar,{st,controller,getCtx,bound:isBoundSingleChat,
    identify:getCharacterKey,settings:ensureExtensionSettings,selectedRosterSlot,currentRoster})
  function mountRoster({root,signal,close,current:valid}){
    const roster=document.createElement('div')
    roster.className='remake-roster'
    roster.innerHTML=`<h2>已建档人物<span class="remake-follow-count"></span></h2>
      <div class="remake-d-row">
        <select aria-label="选择已建档人物" class="text_pole"></select>
        <button type="button" class="remake-d-btn remake-follow" hidden></button>
        <button type="button" class="remake-d-btn remake-edit-profile" aria-haspopup="dialog" hidden>校录性征</button>
        <span class="remake-roster-actions"></span>
      </div>
      <details class="remake-background" hidden><summary>已知档案</summary><dl tabindex="0" aria-label="已知档案"></dl></details>
      <small role="status"></small>`
    root.append(roster)
    const select=roster.querySelector('select')
    const star=roster.querySelector('.remake-follow')
    const edit=roster.querySelector('.remake-edit-profile')
    const count=roster.querySelector('.remake-follow-count')
    const archive=roster.querySelector('.remake-background')
    const note=roster.querySelector('small')
    function refreshRoster(notice='') {
      const chatId=getCtx().getCurrentChatId?.()
      const readOnly=!!controller.recoveryStatus?.().readOnly
      const msg=st.chat.at(-1), slot=msg?.variables?.[msg.swipe_id??0]
      const current=()=>!signal.aborted&&roster.isConnected&&valid()&&getCtx().getCurrentChatId?.()===chatId && st.chat.at(-1)===msg &&
        msg?.variables?.[msg.swipe_id??0]===slot
      const actions=roster.querySelector('.remake-roster-actions')
      actions.replaceChildren()
      count.textContent=''
      edit.hidden=star.hidden=archive.hidden=true
      edit.onclick=null
      star.onclick=null
      if(slot?.remake_gzip && !slot.remake_pending && !peekStat(slot)){
        select.hidden=true
        note.textContent='正在读取本楼人物…'
        readStat(slot).then(()=>{
          if(roster.isConnected && current() && peekStat(slot))refreshRoster()
        }).catch(()=>{if(current())note.textContent='本楼存档无法读取，请切换候选。'})
        return
      }
      const list=currentRoster(st.chat)
      const selected=list.find(x=>x.id===select.value) ?? list[0]
      const totals=new Map(), seen=new Map()
      for (const x of list) totals.set(x.label,(totals.get(x.label)??0)+1)
      select.replaceChildren(...list.map(x=>{
        const n=(seen.get(x.label)??0)+1
        seen.set(x.label,n)
        const label=x.label+(totals.get(x.label)>1?'（'+n+'）':'')
        return new Option((x.followed?'★ ':'')+label+' · '+(x.level || '待定级')+(x.locked?' · 已锁定':''),x.id)
      }))
      select.hidden=!selected
      const save=peekStat(slot)
      const hero=save?.玩家名??'沈青舟'
      if(save?.人物?.[hero]&&slot.remake_meta?.statHash&&!slot.remake_pending&&!slot.remake_expired){
        edit.hidden=false
        edit.disabled=readOnly||controller.isRunning()||controller.hasPendingDraft()
        edit.onclick=()=>{
          if(!current()||edit.disabled)return refreshRoster()
          const people=[{id:'player',label:hero+' · 主角'},...list.map((p,i)=>({id:p.id,label:select.options[i].text}))]
          openProfileEditor({controller,people,selected:selected?.id,chatId,slot,current,saved:()=>refreshRoster('已保存人物资料。')})
        }
      }
      if (!selected) {
        note.textContent=slot?.remake_pending?'请先完成当前候选的结算。':!edit.hidden?notice||'可校录主角资料。':'本轮结算后可查看已建档人物。'
        return
      }
      select.value=selected.id
      count.textContent=' · 关注 '+list.filter(x=>x.followed).length
      if (list.filter(x=>x.id===selected.id).length!==1) {
        note.textContent='人物编号重复，暂不能操作。'
        return
      }
      const npc=Object.values(peekStat(slot).人物).find(p=>p.人物ID===selected.id)
      const info=npc?.npc信息
      const rows=rosterBackground(selected.anonymous?{公开档案:info?.公开档案}:info)
      archive.hidden=!rows.length
      archive.querySelector('dl').replaceChildren(...rows.flatMap(([key,value])=>{
        const dt=document.createElement('dt'), dd=document.createElement('dd')
        dt.textContent=key
        dd.textContent=value
        return [dt,dd]
      }))
      const pending=controller.hasPendingDraft()
      const follow=!selected.followed
      star.hidden=false
      star.textContent=follow?'☆ 关注':'★ 取消关注'
      star.setAttribute('aria-pressed',String(selected.followed))
      const verified=slot.remake_meta.statHash && slot.remake_meta.textHash && slot.remake_meta.floor===st.chat.length-1
      star.disabled=readOnly || controller.isRunning() || pending || !verified
      star.onclick=async()=>{
        if (!current() || select.value!==selected.id || star.disabled) return refreshRoster()
        star.disabled=true
        let result
        try {
          await controller.setNpcFollow({chatId,slot,id:selected.id,follow})
          result=follow?'已特别关注。':'已取消关注。'
        } catch (err) {
          result='关注未保存，请核对当前候选后重试。'
        }
        if (valid() && !signal.aborted && getCtx().getCurrentChatId?.()===chatId && st.chat.at(-1)===msg &&
            (msg.swipe_id??0)===slot.remake_meta.swipe && select.value===selected.id && roster.isConnected) {
          refreshRoster(result)
          if (document.activeElement===document.body) star.focus({preventScroll:true})
        }
      }
      // 兼容玩家手写的旧指令。人物志只将调级和锁定写入草稿，重名时仍可按 ID 关注。
      for (const a of selected.actions) {
        if (a.follow!=null) continue
        const btn=document.createElement('button')
        btn.className='remake-d-btn'
        btn.type='button'
        btn.textContent=a.title
        btn.disabled=controller.isRunning()
        btn.onclick=()=>{
          const live=currentRoster(st.chat).find(x=>x.id===selected.id)
          if (!current() || !isBoundSingleChat(getCtx()) || controller.isRunning() || !live?.actions.some(x=>x.command===a.command)) return refreshRoster()
          close()
          fillManagementCommand(document.querySelector('#send_textarea'),a.command,live.actions)
        }
        actions.append(btn)
      }
      note.textContent=notice || (pending?'请先完成当前候选的结算。'
        :!verified?'本楼缺少存档校验，请在下一楼结算后关注。'
        :!selected.level?'旧档将在下次结算时补齐等级。'
        :!selected.actions.length?'可直接关注。称呼无法唯一识别，暂不能调级。'
        :'关注直接保存到当前候选，优先查看离场近况。调级和锁定需发送指令。')
    }
    select.onchange=()=>refreshRoster()
    refreshRoster()
  }

  function refreshUI(update){
    const ctx=getCtx(),bound=isBoundSingleChat(ctx)
    const view=contextView(ctx,st.chat,controller)
    entry.querySelector('.remake-d-card span').textContent=view.title
    entry.querySelector('.remake-d-card strong').textContent=message||view.status
    controller.syncOwner?.()
    syncEntrance()
    syncReader()
    top.hidden=!bound
    if(!bound){
      lastContext=checkInput=undefined
      status.textContent=message=''
      buttons.replaceChildren()
      contextItems.forEach(el=>{el.textContent=''})
      return
    }
    const key=recoveryIdentity(ctx)
    if(lastContext!==key)message=''
    lastContext=key
    view.details.forEach((text,i)=>{
      contextItems[i].textContent=text
      contextItems[i].title=text
    })
    warnings()
    // 立绘只随首楼保存一次，不写入每轮角色数值，也不改动 TT 的全局头像。
    const avatar=actionBar.querySelector('.remake-hero-avatar')
    const photo=st.chat[0]?.extra?.remakePortrait
    if(avatar.photo!==photo){
      avatar.photo=photo
      const img=avatar.querySelector('img')
      avatar.hidden=true
      img.removeAttribute('src')
      if(photo){
        try{
          validatePortrait(photo)
          frameAvatar(img,photo)
          avatar.hidden=false
        }catch{ /* 无效的旧聊天附件不影响行动栏 */ }
      }
    }
    const running=controller.isRunning(),hasDraft=!running&&controller.hasPendingDraft()
    const recovery=running?{}:controller.recoveryStatus?.()??{}
    const blocked=running||hasDraft||!!recovery.readOnly
    const opening=actionBar.querySelector('#remake_d_opening')
    opening.hidden=!canStartOpening(ctx,st.chat)
    opening.disabled=blocked||!ctx.getCurrentChatId?.()
    const run=actionBar.querySelector('#remake_d_run_btn')
    run.disabled=blocked
    const state=controller.turnStatus?.(recovery)??{}
    const phase=state.phase??(hasDraft?'settle':undefined)
    const saved=recovery.stage==='PENDING_SAVE'||recovery.acknowledged
    const issue=running||saved||recovery.readOnly?null:connectionIssue(ctx,ensureExtensionSettings(ctx),hasDraft?'settle':undefined)
    const matchesInput=()=>!state.matchesInput||state.matchesInput(document.querySelector('#send_textarea')?.value?.trim())
    const pending=st.chat.at(-1)?.is_user
    if(state.running||update?.running)message=''
    const matched=matchesInput()
    checkInput=state.matchesInput?()=>matched!==matchesInput():undefined
    const hint=state.running?'':recovery.message||(!matched?
      '输入框已有其他行动。保留新草稿并清空输入框后，才可重试原行动。':
      pending?(st.chat.length===2&&st.chat[0]?.variables?.[0]?.remake_meta?'开局已保存。':'已保留玩家行动。')+
        '可留空点「本格行动」补回复。':
      state.failed&&phase==='write'&&!state.retry?'本页无法安全续写。请先核对末楼，保留原文后删除残缺回复，再从原行动补回复。':'')
    const caption=phase?stages[phase]+(state.failed?state.connection?'暂停':'失败':''):''
    const reason=state.connection?(issue?.text??(state.retry?'连接设置已更新，请重试原行动。':state.text)):state.text
    const details=[caption,reason,hint,state.connection?'':issue?.text,message].filter(Boolean)
    status.textContent=details.join(' ')
    top.classList.toggle('failed',!!(state.failed||issue||recovery.message))
    buttons.replaceChildren()
    const addButton=(id,title,action)=>{
      const b=document.createElement('button')
      b.id='remake_d_'+id+'_btn'
      b.type='button'
      b.textContent=title
      b.onclick=async()=>{
        if(!b.isConnected||b.disabled||!bound||!isBoundSingleChat(getCtx())||key!==recoveryIdentity(getCtx()))return
        b.disabled=true
        try{await action()}
        catch{ /* 控制器仅公开经过归类的错误。 */ }
        finally{refreshUI()}
      }
      buttons.append(b)
    }
    if(state.running&&!state.stopping)addButton('stop','停止',()=>controller.cancel())
    if(!running&&(issue||state.failed&&!state.connection&&!saved&&state.modelIssue))addButton('models','前往模型设置',()=>control('models'))
    if(!running&&state.retry&&!issue&&matched){
      const label=phase==='settle'?(recovery.acknowledged?'核对已存回执':recovery.interrupted?'确认重新核验':saved?'核对并补存':'重试结算'):
        phase==='write'?'重试正文':'重试规划'
      addButton('retry_'+phase,label,async()=>{
        if(recovery.interrupted&&!window.confirm('未找回上次核验结果。请先核对原聊天和备份。确认重新请求核验吗？'))return
        if(!matchesInput())return
        await state.retry({restartInterrupted:recovery.interrupted})
      })
    }
    if(!running&&recovery.canExport)addButton('export','导出草稿',()=>{
      let backup
      try{backup=controller.exportPending()}
      catch{message='草稿未通过校验，请保留当前页面并检查浏览器存储。';return}
      if(!window.confirm('草稿含玩家输入、正文与人物私密资料，请妥善保存。它不能直接导入为完整存档。确认下载吗？'))return
      downloadFile(JSON.stringify(backup),'application/json','Remake-草稿-'+backup.draft.targetFloor+'-'+Date.now()+'.json')
    })
  }

  async function control(start,setup=false,selectedRelease){
    const ctx=getCtx(),key=recoveryIdentity(ctx),chat=st.chat,tail=chat.at(-1),swipe=tail?.swipe_id,card=ctx.characterId
    const current=()=>card===getCtx().characterId&&key===recoveryIdentity(getCtx())&&st.chat===chat&&chat.at(-1)===tail&&tail?.swipe_id===swipe
    try{
      const {openControl}=await import('../ui/control/index.mjs')
      if(!current())return
      await openControl({st,getCtx,cfg:ensureExtensionSettings(ctx),settingsBox:settingsSource(ctx,controller,refreshUI,current),
        actionBar:top,controller,save:downloadFile,mountRoster,current,
        describe:()=>contextView(getCtx(),st.chat,controller).details,
        refresh:()=>refreshUI(),reopen:id=>control('home',true,id),start,setup,selectedRelease})
    }catch{
      if(current()){
        message='控制面板未能打开，请重新加载扩展。'
        refreshUI()
      }
    }
  }
  const badge=top.querySelector('#remake_d_compat')
  function warnings(){
    if(!approved.presets.length&&!approved.plugins.length)return
    const ctx=getCtx()
    const count=isBoundSingleChat(ctx)?compatibility(ctx,controller.currentRelease()).warnings.length:0
    badge.hidden=!count
    badge.textContent=count?'冲突 '+count+' 项 · 查看原因':''
  }
  if(approved.presets.length||approved.plugins.length)setInterval(warnings,2500)
  badge.onclick=()=>control('models')
  actionBar.querySelector('#remake_d_control').onclick=()=>control('home')
  entry.querySelector('button').onclick=()=>{message='';control('home',true)}
  document.querySelector('#send_textarea')?.addEventListener('input',()=>{
    if(checkInput?.())refreshUI()
  })
  actionBar.querySelector('#remake_d_opening').onclick=()=>openCreator(getCtx(),controller,st.chat)
  actionBar.querySelector('#remake_d_run_btn').onclick=async event=>{
    if(!isBoundSingleChat(getCtx())||controller.isRunning())return
    event.currentTarget.disabled=true
    const input=document.querySelector('#send_textarea')?.value||''
    const state=controller.turnStatus?.()
    try{
      // 玩家也可能在失败后再次点原按钮。同一行动仍复用已接受的规划。
      if(state?.phase==='write'&&state.retry&&state.matchesInput?.(input.trim())&&(input.trim()||st.chat.at(-1)?.is_user))
        await state.retry()
      else await controller.runFullTurn(input)
    }
    catch{ /* 失败阶段与恢复动作由 turnStatus 提供，避免回显服务原文。 */ }
    finally{refreshUI()}
  }
  for(const key of ['CHAT_CHANGED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_DELETED','MESSAGE_EDITED']){
    if(st.event_types[key])st.eventSource.on(st.event_types[key],()=>{
      if(key==='CHAT_CHANGED'){
        const dialog=document.getElementById('remake-opening')
        if(dialog?.open&&dialog.remakeSource!==recoveryIdentity(getCtx()))dialog.close()
      }
      message=''
      refreshUI()
    })
  }
  for(const key of ['GENERATION_ENDED','CONNECTION_PROFILE_LOADED','ONLINE_STATUS_CHANGED','API_CONNECTION_CHANGED','SETTINGS_UPDATED']){
    if(st.event_types[key])st.eventSource.on(st.event_types[key],()=>refreshUI())
  }
  refreshUI()
  return { refreshUI }
}
