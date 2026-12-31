import {environment,planningStatus,storyStatus,savedProfiles,profileLabel} from '../../src/onboarding.mjs'
import {entryTemplate,encodeEntryPng} from '../../src/entry-template.mjs'
import {canStartOpening} from '../../src/entrance.mjs'
import {add,button,row,note,select,fold} from './dom.mjs'

function ready(env){
  env.guard()
  if(env.controller.isRunning())throw Error('请等当前回合结束后再操作。')
}

// 只打开酒馆的原表单。玩家手动选择、输入、连接和保存，插件不触碰认证控件。
function nativeSetup(env,mode){
  ready(env)
  const block=document.getElementById('rm_api_block')
  const toggle=document.querySelector('#sys-settings-button > .drawer-toggle')
  const plan=mode==='plan',pick=mode==='pick'
  if(!block?.querySelector('#main_api')||!toggle||!env.reopen)
    throw Error('未找到酒馆对应入口。请手动打开顶部「API 连接」填写配置，再回到环境检测。')
  if((plan||pick)&&!block.querySelector('#connection_profiles'))
    throw Error('未找到酒馆对应入口。请在「API 连接」中检查连接管理器是否启用，再回到环境检测。')
  document.getElementById('remake-api-return')?.remove()
  const bar=document.createElement('div')
  bar.id='remake-api-return'
  const title=plan?'规划与核验':'正文'
  add(bar,'strong','本格修仙 · '+title)
  add(bar,'p',plan?'选择聊天补全，填写后用连接管理器新建插头。请切回正文连接，再返回选择规划插头。':
    (pick?'在连接管理器中选择已保存的正文插头。':'选择聊天补全，手动填写正文连接。')+'请核对酒馆当前模型和预设。')
  const opened=!block.classList.contains('openDrawer')
  const {refresh,reopen}=env
  const back=button(bar,'返回环境检测',()=>{
    bar.remove()
    if(opened&&block.classList.contains('openDrawer'))toggle.click()
    refresh()
    return reopen()
  },'menu_button')
  block.prepend(bar)
  env.close()
  if(opened)toggle.click()
  // 酒馆可能先收起其他抽屉再异步打开 API 面板。
  const focus=()=>{
    if(!block.classList.contains('openDrawer'))return
    block.scrollTop=0
    back.focus({preventScroll:true})
    observer.disconnect()
  }
  const observer=new MutationObserver(focus)
  observer.observe(block,{attributes:true,attributeFilter:['class']})
  focus()
  setTimeout(()=>observer.disconnect(),2000)
}

export function connections(env,parent,choose){
  const {ctx,cfg}=env,profiles=savedProfiles(ctx)
  const unique=id=>savedProfiles(env.getCtx()).filter(p=>p.id===id).length===1
  const two=add(parent,'div',null,'connection-pair')
  const plan=add(two,'div'),story=add(two,'div')
  const heading=parent===env.root?'h2':'h3'
  add(plan,heading,'第一、三步 · 规划与核验')
  note(plan,'需要稳定的工具调用，推荐 DeepSeek。不建议使用会审查或限制工具调用的公益站。')
  const sel=select(plan,'规划与结算共用插头',[['','请选择酒馆插头'],...profiles.map(p=>[p.id,profileLabel(p)])],cfg.profileId||'')
  sel.name='remake-planning-profile'
  sel.autocomplete='off'
  if(sel.selectedIndex<0)sel.value=''
  sel.disabled=!env.settingsBox||env.controller.isRunning()
  const badge=note(plan,'')
  badge.setAttribute('role','status')
  function update(){
    const status=planningStatus(env.getCtx(),cfg.profileId)
    badge.textContent=status.issue??status.name+' · 未试连'
    badge.className=status.issue?'danger':'note'
  }
  update()
  sel.onchange=()=>{
    try{
      ready(env)
      if(sel.value&&!unique(sel.value))throw Error('插头已变化或编号重复，请在酒馆核对后刷新。')
      env.refresh()
      choose(sel.value)
      update()
    }catch(e){env.notice(e.message,true);sel.value=cfg.profileId??''}
  }
  button(plan,'手动填写规划 API',()=>nativeSetup(env,'plan'))
  add(story,heading,'第二步 · 正文')
  note(story,'单次调用，沿用酒馆当前连接与预设。可选支持该请求的公益站，请遵守服务方使用规则。')
  const status=storyStatus(ctx)
  add(story,'strong',status.name||'未配置正文连接')
  if(status.issue)add(story,'p',status.issue,'danger')
  const ops=row(story)
  button(ops,'选择已存正文连接',()=>nativeSetup(env,'pick'))
  button(ops,'手动填写正文 API',()=>nativeSetup(env,'story'))
  note(parent,'手填与正文切换会打开酒馆的 API 连接。更改当前连接可能影响其他卡和预设。密钥由酒馆保管，插件仅记住规划插头。')
  return profiles
}

function messages(root,{warnings,unknown}){
  for(const [title,items,cls] of [['需要留意',warnings,'danger'],['尚未验证',unknown,'note']]){
    if(!items.length)continue
    add(root,'strong',title,cls)
    const ul=add(root,'ul',null,cls)
    for(const text of items)add(ul,'li',text)
  }
  note(root,'只检查本机可读配置。没有试连、验证密钥或实测模型工具调用。')
}
function hostVersion(st){
  for(const raw of [st.displayVersion,document.getElementById('version_display')?.textContent]){
    const v=String(raw).match(/^(?:SillyTavern|TauriTavern)\s+v?\d+\.\d+\.\d+(?:-[\w.-]+)?/i)
    if(v)return v[0]
  }
}

function importEntry(env,root,inspect,refresh){
  add(root,'h3','导入角色卡')
  note(root,'首次使用可先下载「'+entryTemplate.name+'.png」，再用酒馆选择该文件。导入后请打开这张单人卡，从首楼进入自定义开局。')
  const actions=row(root),confirmBox=add(root,'div')
  confirmBox.tabIndex=-1
  confirmBox.setAttribute('role','region')
  confirmBox.setAttribute('aria-label','导入前确认')
  confirmBox.setAttribute('aria-live','polite')
  confirmBox.hidden=true
  let busy=false
  button(actions,'下载官方入口卡',async()=>{
    ready(env)
    let png
    try{
      const res=await fetch(new URL('../opening/media/jade.png',import.meta.url),{mode:'same-origin',signal:env.signal})
      if(!res.ok)throw Error()
      png=encodeEntryPng(await res.arrayBuffer())
    }catch{throw Error('未能读取随附卡面，请使用发布包中的官方入口卡。')}
    ready(env)
    env.save(png,'image/png',entryTemplate.name+'.png')
  })
  const start=button(actions,'在酒馆导入角色卡',()=>review(false),'cmd primary')
  function review(changed){
    ready(env)
    const result=inspect()
    refresh(result)
    confirmBox.replaceChildren()
    confirmBox.hidden=false
    actions.hidden=true
    add(confirmBox,'h3',changed?'配置已变化，请重新核对':'请先核对以下提示')
    messages(confirmBox,result)
    note(confirmBox,'仍可继续。下一步由酒馆选择文件，取消选择不会导入。')
    const buttons=row(confirmBox),missing=add(confirmBox,'p','','danger')
    button(buttons,'已了解，继续导入',()=>{
      ready(env)
      if(busy)return
      if(JSON.stringify(inspect())!==JSON.stringify(result))return review(true)
      const cmd=document.getElementById('character_import_button'),file=document.getElementById('character_import_file')
      if(!cmd||cmd.matches(':disabled,[aria-disabled="true"]')||file?.type!=='file'||file.matches(':disabled')){
        missing.textContent='未找到可用的酒馆导入入口。请在酒馆「角色管理」中手动导入下载的 PNG。'
        return
      }
      busy=true
      env.close()
      cmd.click()
    },'cmd primary')
    button(buttons,'取消',()=>{confirmBox.hidden=true;actions.hidden=false;start.focus()})
    confirmBox.focus()
    confirmBox.scrollIntoView({block:'start'})
  }
}

export function onboarding(env,mirror){
  const {root,snapshot,st,controller,getCtx}=env
  const title='环境检测与角色卡导入'
  const host=snapshot?.bound?fold(root,title,env.setup):add(root,'section')
  if(!snapshot?.bound)add(host,'h2',title,'section-title')
  host.classList.add('onboarding')
  const inspect=()=>{
    const ctx=getCtx()
    return environment({ctx,hostVersion:hostVersion(st),releases:controller.releases,snapshot,
      opening:snapshot?.bound&&canStartOpening(ctx,st.chat)&&!controller.recoveryStatus()?.readOnly})
  }
  const report=add(host,'div')
  function refresh(result){
    report.replaceChildren()
    const facts=add(report,'dl',null,'facts')
    for(const [k,v] of result.rows){add(facts,'dt',k);add(facts,'dd',v)}
    messages(report,result)
  }
  refresh(inspect())
  connections(env,host,value=>{mirror(env,'profile_sel',value);refresh(inspect())})
  importEntry(env,host,inspect,refresh)
}
