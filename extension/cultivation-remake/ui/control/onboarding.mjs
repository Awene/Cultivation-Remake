import {entryReview,planningStatus,storyStatus,savedProfiles,profileLabel,setupReference,displayName} from '../../src/onboarding.mjs'
import {versionedEntry} from '../../src/entry-template.mjs'
import {prepareEntry,importIssue,deliverEntry} from '../../src/entry-import.mjs'
import {canStartOpening} from '../../src/entrance.mjs'
import {add,button,row,note,select,fold,glyph} from './dom.mjs'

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
  const {refresh,reopen,session}=env
  const back=button(bar,'返回环境检测',()=>{
    bar.remove()
    if(opened&&block.classList.contains('openDrawer'))toggle.click()
    refresh()
    return reopen(session.releaseId)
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

const label=m=>displayName(m.name,'本格修仙')+' · '+m.engineVersion+' · '+m.manifestHash?.slice(0,8)
const indicators={ok:['check','通过'],fail:['close','未通过'],unknown:['help','未验证'],info:['info','参考信息']}
function showChecks(root,result){
  root.replaceChildren()
  const facts=add(root,'dl',null,'facts')
  for(const [k,v,status] of result.rows){
    const dt=add(facts,'dt'),[icon,text]=indicators[status]
    const mark=add(dt,'span',null,'status-'+status)
    mark.setAttribute('role','img')
    mark.setAttribute('aria-label',text)
    mark.title=text
    glyph(mark,icon)
    add(dt,'span',k)
    add(facts,'dd',v)
  }
  if(result.warnings.length){
    const list=add(root,'ul',null,'danger')
    for(const w of result.warnings)add(list,'li',w)
  }
  note(root,'绿勾表示通过，红叉表示未通过，问号表示尚未验证。这里只检查本机配置，不调用模型。')
}

function importEntry(env,root,inspect,refresh,choice,m,active){
  const {controller,getCtx}=env
  add(root,'h3','导入角色卡')
  note(root,'将「'+label(m)+'」添加到酒馆。用这张卡开新局时使用所选版本，原卡和已有存档不变。')
  const actions=row(root),box=add(root,'div')
  box.tabIndex=-1
  box.setAttribute('role','region')
  box.setAttribute('aria-label','导入前确认')
  box.setAttribute('aria-live','polite')
  box.hidden=true
  const start=button(actions,'导入所选版本到酒馆',()=>review(false),'cmd primary')
  start.disabled=!!inspect().report.blocked
  function review(changed){
    ready(env)
    if(!active())return
    const check=inspect(),result=check.report
    refresh(check)
    box.replaceChildren()
    box.hidden=false
    actions.hidden=true
    add(box,'h3',(changed?'配置已变化，请重新核对 · ':'确认导入 · ')+label(m))
    messages(box,result)
    const actions2=row(box),progress=add(box,'p','','note')
    const confirm=button(actions2,'已了解，确认导入',async()=>{
      // 取消、重审或完成交付后，旧按钮即使收到延迟事件也不能再生成文件。
      const current=()=>active()&&box.contains(confirm)&&!box.hidden&&!actions2.hidden
      if(!current())return
      ready(env)
      const stale=()=>inspect().revision!==check.revision
      if(stale())return review(true)
      cancel.disabled=choice.disabled=true
      const id=m.releaseId
      let sent=false
      try{
        progress.textContent='正在核对版本并生成入口卡…'
        const file=await prepareEntry(controller.releases,id,env.signal)
        if(!current())return
        ready(env)
        if(stale())return review(true)
        sent=true
        actions2.hidden=true
        progress.textContent='已提交酒馆，正在等待角色库确认…'
        const found=await deliverEntry(getCtx,file,id)
        if(!active())return
        progress.textContent=found?'已导入「'+file.name.slice(0,-4)+'」。请在酒馆打开该单人卡，点击首楼开始新局。':
          '未收到所选版本的导入确认。请先检查酒馆角色库，避免重复导入。'
        progress.className=found?'status-ok':'danger'
        refresh(inspect())
      }catch{
        progress.className='danger'
        progress.textContent=sent?'未能确认酒馆导入结果，请检查角色库后再试。':'无法读取所选版本或入口卡面，请检查版本管理并重新检测。'
      }finally{choice.disabled=cancel.disabled=false}
    },'cmd primary')
    confirm.disabled=!!result.blocked
    const cancel=button(actions2,'取消',()=>{
      if(!box.contains(actions2))return
      box.hidden=true
      box.replaceChildren()
      actions.hidden=false
      start.focus()
    })
    box.focus()
    box.scrollIntoView({block:'start'})
  }
}

export function onboarding(env,mirror){
  const {root,snapshot,st,controller,getCtx,session}=env
  const title='环境检测与角色卡导入'
  const host=snapshot?.bound?fold(root,title,env.setup):add(root,'section')
  if(!snapshot?.bound)add(host,'h2',title,'section-title')
  host.classList.add('onboarding')
  const releases=controller.releases
  const versions=releases?.list()??[]
  session.releaseId??=env.selectedRelease||''
  const options=versions.map(m=>[m.releaseId,label(m)+(releases.defaultId()===m.releaseId?' · 默认':'')])
  const choice=select(host,'选择游玩版本',[['','请选择已安装版本'],...options],session.releaseId)
  choice.name='remake-entry-release'
  if(!choice.value)session.releaseId=choice.value=''
  const progress=note(host,'')
  progress.setAttribute('role','status')
  const body=add(host,'div')
  let generation=0
  async function check(){
    const serial=++generation,id=session.releaseId=choice.value
    const active=()=>serial===generation&&!env.signal.aborted&&host.isConnected
    body.replaceChildren()
    if(!id){
      choice.disabled=!versions.length
      progress.textContent=versions.length?'选定后将检查这版的内核、内容、模型配置与兼容记录。':'未找到已安装的正式发行，请先检查版本管理。'
      return
    }
    const m=setupReference(releases,snapshot,id)
    let issue='',verified=false
    progress.textContent='正在核对所选版本…'
    if(m){
      try{await releases.load(id);verified=true}
      catch{issue='版本资源缺失或校验失败，请在版本管理中恢复后重试。'}
      if(verified)try{versionedEntry(m)}catch{issue='缺少与此版本匹配的入口卡模板。'}
    }else issue='当前插件无法运行此版本，请在版本管理中检查。'
    if(!active())return
    progress.textContent=''
    const report=add(body,'div')
    const inspect=()=>{
      const ctx=getCtx()
      const blocked=issue||(!setupReference(releases,snapshot,id)?'所选版本已不可用。':null)||
        (st.isGenerating?.()?'请等待酒馆生成结束后再导入。':importIssue())
      return entryReview({ctx,hostVersion:hostVersion(st),releases,snapshot,selectedRelease:id,verified,blocked,
        opening:snapshot?.bound&&canStartOpening(ctx,st.chat)&&!controller.recoveryStatus()?.readOnly})
    }
    const refresh=check=>showChecks(report,check.report)
    refresh(inspect())
    if(issue||!m)return
    connections(env,body,value=>{mirror(env,'profile_sel',value);refresh(inspect())})
    importEntry(env,body,inspect,refresh,choice,m,active)
  }
  choice.onchange=check
  check()
}
