import '../theme.js'
import {theme} from './library.mjs'
import {controls} from './styles.mjs'
import {art,openingArt} from '../prose/media.mjs'
import {mountReleases} from '../../src/release-ui.mjs'
import {mountBackup,downloadPoint} from '../../src/backup-ui.mjs'
import {hashText} from '../../lib/settlement/mvu-commit.mjs'
import {add,glyph,note,select,button,row} from './dom.mjs'
import {lore,memory} from './editor.mjs'
import {presets} from './presets.mjs'
import {game,models,setup} from './settings.mjs'
import {records,diagnostics,prompts,phases,caption} from './records.mjs'
import {feedback} from './feedback.mjs'

const pages={home:['运行概览',home],trace:['回合记录',records],prompts:['提示词预演',prompts],lore:['世界书',lore],
  memory:['记忆管理',memory],roster:['人物志',roster],saves:['当前局与恢复',saves],versions:['版本管理',versions],models:['模型设置',models],presets:['预设处理',presets],
  game:['游戏设置',game],diagnostics:['诊断日志',diagnostics],feedback:['异常反馈',feedback]}
async function home(env){
  const {root,controller,snapshot:s,go,actionBar,guard,close}=env
  if(!s?.bound){
    setup(env)
    return
  }
  const status=controller.recoveryStatus(),scene=add(root,'div',null,'scene'),bio=add(scene,'div',null,'intro')
  add(bio,'h2',s?.name||'本格修仙')
  add(bio,'p',s?.save?.地点?.具体地点||status.source||'单人角色卡')
  add(bio,'p',s?.bound?(s.slot?caption(s):'等待本局首轮'):'尚未绑定')
  setup(env)
  if(s?.bound&&status.message)add(root,'p',status.message,'danger')
  const buttons=row(root)
  for(const id of ['retry_plan','retry_write','retry_settle','export']){
    const cmd=actionBar.querySelector('#remake_d_'+id+'_btn')
    if(s?.bound&&cmd&&!cmd.disabled&&!cmd.hidden)button(buttons,cmd.textContent,()=>{guard();close();cmd.click()})
  }
  if(s?.bound){
    const last=controller.getDiagnostics().find(d=>d.stage==='full_turn'&&d.floor===s.floor&&d.swipe===s.swipe&&
      s.slot?.remake_meta?.operationId&&d.candidateKey===hashText(s.slot.remake_meta.operationId))
    add(root,'h2','本候选的运行记录','section-title')
    const line=add(root,'div',null,'overview')
    let i=0
    for(const [key,name] of Object.entries(phases)){
      const ms=last?.elapsed?.[key]
      const b=button(line,'',()=>go('diagnostics'),'phase-link')
      const art=add(b,'span',null,'prop')
      art.style.backgroundPosition=[50,0,100][i++]+'% 0'
      const t=add(b,'div')
      add(t,'strong',name)
      note(t,ms==null?'未记录':ms+' ms')
    }
    button(root,'查看回合记录',()=>go('trace'))
    button(root,'查看诊断日志',()=>go('diagnostics'))
    const rows=await controller.inspectChat()
    if(rows){
      const facts=add(root,'dl',null,'facts')
      for(const [k,v] of rows){add(facts,'dt',k);add(facts,'dd',v)}
    }
  }
  const quick=row(root)
  for(const k of ['roster','saves','versions','models','feedback'])button(quick,pages[k][0],()=>go(k))
}
function roster(env){
  if(!env.snapshot?.bound)return note(env.root,'请先打开已绑定的单人聊天。')
  env.mountRoster(env)
}
async function saves({root,controller,signal,guard,save,refresh,snapshot:s,go,actionBar,close}){
  if(!s?.bound)return note(root,'请先打开已绑定的单人聊天。')
  root.classList.add('remake-session')
  const rows=await controller.inspectChat()
  if(signal.aborted)return
  guard()
  if(rows){
    const facts=add(root,'dl',null,'facts')
    for(const [k,v] of rows){add(facts,'dt',k);add(facts,'dd',v)}
  }
  for(const cmd of actionBar.querySelectorAll('.remake-steps button:not([disabled])')){
    button(root,cmd.textContent,()=>{guard();close();cmd.click()})
  }
  button(root,'版本与新局设置',()=>go('versions'))
  const choices=controller.listPoints()
  if(choices.length){
    const points=add(root,'div',null,'remake-points')
    const pick=select(points,'分支恢复点',choices.map((p,i)=>[i,caption(p)]))
    button(points,'导出所选分支',async()=>{
      const index=pick.value
      await downloadPoint(controller,choices[index],()=>{
        guard()
        return pick.value===index
      },save)
    })
  }else note(root,'当前没有可导出的分支恢复点。')
  if(!controller.backup||!s?.bound)return note(root,'请先绑定单人卡，核对备份功能。')
  const host=add(root,'div')
  const update=mountBackup({root:host,controller,save,refresh})
  update()
  const box=host.querySelector('details')
  box.open=true
  signal.addEventListener('abort',()=>{box.open=false},{once:true})
}
function versions({root,controller,save,refresh}){
  if(!controller.releases)return note(root,'此环境没有可核对的发行清单。')
  mountReleases(root,controller,save,refresh)()
  root.querySelector('details').open=true
}

export function openControl(options){
  const {st,getCtx,cfg,controller,refresh}=options
  if(document.querySelector('#remake-control'))return
  document.getElementById('remake-api-return')?.remove()
  const dialog=add(document.body,'dialog')
  dialog.id='remake-control'
  dialog.setAttribute('aria-label','本格修仙控制面板')
  dialog.style.cssText='margin:0;padding:0;border:0;width:100vw;max-width:none;max-height:none;height:100dvh;overflow:hidden;background:transparent;'
  const host=add(dialog,'div'),shadow=host.attachShadow({mode:'open'})
  add(shadow,'style',theme+controls)
  const sheet=add(shadow,'div',null,'sheet'),desk=add(sheet,'div',null,'desk')
  for(const id of ['scroll','atlas','cloud','sky','ascent','snow']){
    if(!theme.includes('--art-'+id))continue
    const url=['sky','ascent','snow'].includes(id)?openingArt(id):art(id)
    if(url)sheet.style.setProperty('--art-'+id,'url('+JSON.stringify(url)+')')
  }
  const spine=add(desk,'aside',null,'spine'),brand=add(spine,'div',null,'brand')
  add(brand,'span','本格修仙')
  add(brand,'small','控制面板')
  const collapse=button(spine,'',()=>foldMenu(!desk.classList.contains('reading')),'')
  collapse.id='fold-menu'
  const nav=add(spine,'nav')
  nav.id='menu'
  nav.setAttribute('aria-label','面板目录')
  const foot=add(spine,'div',null,'footnote')
  const wrap=add(add(desk,'main'),'div',null,'wrap'),top=add(wrap,'header',null,'mast')
  const heading=add(top,'h1')
  heading.tabIndex=-1
  const tools=add(top,'div',null,'tools')
  function icon(key,title,action){
    const b=button(tools,'',action,'')
    glyph(b,key);b.title=title;b.setAttribute('aria-label',title)
    return b
  }
  icon('refresh','刷新当前页',()=>go(page))
  const toggle=icon('sun','切换日夜',()=>RemakeTheme.toggle())
  const close=()=>dialog.close()
  icon('close','关闭控制面板',close)
  const location=add(wrap,'div',null,'desk-context')
  location.setAttribute('aria-label','本局位置')
  const content=add(wrap,'div')
  content.id='content'
  const msg=add(wrap,'div')
  msg.dataset.notice=''
  msg.setAttribute('role','status')
  const notice=msg.report=(text,fail=false)=>{msg.textContent=text;msg.className=fail?'danger':''}
  const links={}
  for(const [key,[title]] of Object.entries(pages)){
    const parent=key==='feedback'?foot:add(nav,'div',null,'nav-group')
    const b=links[key]=button(parent,'',()=>go(key),'nav-main')
    b.dataset.page=key
    glyph(b,key==='roster'?'book':key==='presets'?'prompts':key)
    add(b,'span',title)
  }
  function foldMenu(small){
    desk.classList.toggle('reading',small)
    collapse.replaceChildren()
    glyph(collapse,small?'menu':'right')
    add(collapse,'span',small?'目录':'收起目录')
    collapse.setAttribute('aria-expanded',String(!small))
    sheet.scrollTop=0
  }
  const mobile=matchMedia('(max-width:620px)')
  foldMenu(mobile.matches)
  const unsubscribe=RemakeTheme.subscribe(dark=>{
    sheet.dataset.remakeTheme=dark?'dark':'light'
    toggle.replaceChildren()
    glyph(toggle,dark?'sun':'moon')
  })
  const session={}
  const chat=st.chat,ctx=getCtx(),id=ctx.getCurrentChatId?.(),character=ctx.characterId
  const here=()=>dialog.open&&st.chat===chat&&getCtx().getCurrentChatId?.()===id&&getCtx().characterId===character&&options.current()
  function preferences(values){
    if(values&&here()){Object.assign(cfg,values);getCtx().saveSettingsDebounced?.()}
    sheet.style.setProperty('--unit',(Math.max(85,Math.min(125,Number(cfg.controlScale)||100))*.16)+'px')
    sheet.dataset.motion=cfg.controlMotion===false?'off':'on'
  }
  preferences()
  let step,page,busy=false
  function leave(){
    step?.abort()
    document.querySelector('#remake-profile')?.close()
    close()
  }
  const events=['CHAT_CHANGED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_DELETED'].map(k=>st.event_types[k]).filter(Boolean)
  for(const event of events)st.eventSource.on(event,leave)
  const timer=setInterval(()=>{if(dialog.open&&!here())leave()},300)
  dialog.onclose=()=>{
    clearInterval(timer)
    for(const event of events)st.eventSource.removeListener?.(event,leave)
    step?.abort()
    unsubscribe()
    dialog.remove()
  }
  dialog.addEventListener('keydown',ev=>ev.stopPropagation())
  async function go(key,setup=options.setup){
    if(busy||!here())return
    step?.abort()
    step=new AbortController()
    const {signal}=step
    page=key
    if(mobile.matches)foldMenu(true)
    const root=document.createElement('section')
    content.replaceChildren(root)
    heading.textContent=pages[key][0]
    location.replaceChildren()
    for(const detail of options.describe())add(location,'span',detail).title=detail
    if(key==='models'||key==='game')add(location,'strong','全局设置 · 绑定按卡保存，模型和偏好由所有绑定卡共用')
    for(const [k,b] of Object.entries(links)){
      b.parentElement.classList.toggle('nav-active',k===key)
      if(k===key)b.setAttribute('aria-current','page')
      else b.removeAttribute('aria-current')
    }
    sheet.scrollTop=0
    heading.focus({preventScroll:true})
    notice('正在核对当前候选…')
    let snapshot,error
    try{snapshot=await controller.controlSnapshot({withPreview:key==='prompts',setupOnly:['home','models','presets'].includes(key)})}catch(e){error=e.message}
    if(!here()||signal.aborted)return
    notice(error||snapshot?.error||'',!!error||!!snapshot?.error)
    function guard(){
      if(signal.aborted||!here()||!snapshot?.current())throw Error('目标已变化，请刷新后重试')
    }
    const change=async operation=>{
      guard()
      if(busy||snapshot.readOnly)throw Error('当前只读，不能写入')
      busy=true
      try{await controller.changeControl({...snapshot,operation})}finally{busy=false}
      refresh()
      await go(key)
      notice('已保存到当前候选。')
    }
    try{await pages[key][1]({...options,setup,root,ctx:getCtx(),snapshot,session,change,preferences,notice,signal,go,guard,close})}
    catch(e){if(!signal.aborted)notice(e.message,true)}
  }
  dialog.showModal()
  return go(options.start??'home')
}
