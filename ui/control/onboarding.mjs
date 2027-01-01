import {entryReview,planningStatus,storyStatus,savedProfiles,profileLabel,setupReference,displayName} from '../../src/onboarding.mjs'
import {versionedEntry} from '../../src/entry-template.mjs'
import {prepareEntry,importIssue,deliverEntry} from '../../src/entry-import.mjs'
import {canStartOpening} from '../../src/entrance.mjs'
import {add,button,row,note,select,fold,glyph} from './dom.mjs'

function ready(env){
  env.guard()
  if(env.controller.isRunning())throw Error('请等当前回合结束后再操作。')
}

export function connections(env,parent,changed=()=>{}){
  const {ctx,cfg}=env,profiles=savedProfiles(ctx)
  add(parent,parent===env.root?'h2':'h3','配置 API 连接')
  note(parent,profiles.length?'从酒馆的「连接配置文件」或「模型」中选择。密钥由酒馆管理，选择时不会试连。':
    '尚未配置。请在酒馆「API 连接 → 连接管理器」保存连接或仅保存模型，再刷新本页。')
  const two=add(parent,'div',null,'connection-pair')
  const options=[['','请选择酒馆连接或模型']]
  for(const [key,label,status] of [['profileId','Agent 模型（①规划③结算）',planningStatus],['storyProfileId','正文模型（②生成）',storyStatus]]){
    const part=add(two,'div'),agent=key==='profileId'
    const selectProfile=select(part,label,options,cfg[key]||'')
    for(const group of ['连接配置文件','模型']){
      const rows=profiles.filter(p=>p.group===group)
      if(!rows.length)continue
      const box=add(selectProfile,'optgroup')
      box.label=group
      const labels=rows.map(p=>profileLabel(p)+' · '+displayName(p.model))
      rows.forEach((p,i)=>{
        const same=labels.filter(x=>x===labels[i]).length>1
        box.append(new Option(labels[i]+(same?' · 第 '+(i+1)+' 项':''),p.id))
      })
    }
    selectProfile.value=cfg[key]||''
    selectProfile.name=agent?'remake-planning-profile':'remake-story-profile'
    selectProfile.autocomplete='off'
    if(selectProfile.selectedIndex<0)selectProfile.value=''
    selectProfile.disabled=env.controller.isRunning()||!profiles.length
    const badge=note(part,'')
    badge.id=selectProfile.name+'-status'
    badge.setAttribute('role','status')
    selectProfile.setAttribute('aria-describedby',badge.id)
    function update(){
      const item=status(env.getCtx(),cfg[key])
      badge.textContent=item.issue??'已配置 · 未试连。'+(item.hint??'')
      badge.className=item.issue?'danger':'note'
      selectProfile.setAttribute('aria-invalid',String(!!item.issue))
    }
    update()
    selectProfile.onchange=async()=>{
      try{
        ready(env)
        const value=selectProfile.value
        if(value&&(savedProfiles(env.getCtx()).filter(p=>p.id===value).length!==1||
            JSON.stringify(profiles)!==JSON.stringify(savedProfiles(env.getCtx()))))
          throw Error('插头已变化或编号重复，请核对后刷新。')
        env.controller.cancelChapters?.()
        env.preferences({[key]:value})
        update()
        env.refresh()
        await changed()
      }catch(error){env.notice(error.message,true);selectProfile.value=cfg[key]||''}
    }
    if(agent){
      note(part,'需要稳定的工具调用，推荐 DeepSeek。')
      add(part,'p','不建议使用会审查或限制工具调用的公益站。','danger')
    }else note(part,'正文使用酒馆当前预设，可随时换预设。模型、地址与密钥需和酒馆当前连接一致。')
  }
  const info=fold(parent,'哪些参数由酒馆控制？')
  note(info,'正文使用酒馆当前的思考、强度与采样设置，选择模型不会切换预设。')
  note(info,'Agent 可读取完整配置所存的显示思考、推理强度、温度、Top P 和频率、存在惩罚。仅保存模型或配置参数不可读时使用服务默认值。关闭显示思考无法保证模型停止推理。')
  note(info,'Agent 不执行切换命令，不附带正文提示词、指令模板或自定义请求体。工具、工具选择、单次输出上限、非流式响应与取消由引擎管理。')
  note(info,'两路都需要在酒馆保存对应的密钥引用。无法核对的代理和正文附加请求参数会暂停生成。')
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

export function onboarding(env){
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
    button(body,'预设处理',()=>env.go('presets'))
    if(issue||!m)return
    connections(env,body,()=>refresh(inspect()))
    importEntry(env,body,inspect,refresh,choice,m,active)
  }
  choice.onchange=check
  check()
}
