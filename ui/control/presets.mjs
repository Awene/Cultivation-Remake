import {analysisRoute,prepareAnalysis,analyzeOnce} from '../../src/compatibility.mjs'
import {displayName,setupReference} from '../../src/onboarding.mjs'
import {presetReview,saveSwitches} from '../../src/preset-changes.mjs'
import {add,button,field,fold,note,pretty,row} from './dom.mjs'

function read(env,answer){
  const {snapshot:s,session,controller}=env
  const ref=s?.bound?s.ref:setupReference(controller.releases,s,session.releaseId||env.selectedRelease||undefined)
  return presetReview(env.getCtx(),ref,{includeCharacter:!!s?.bound,hostVersion:env.st?.displayVersion},answer)
}

export function presetStatus(env){
  const {preset,rule,rows}=read(env)
  add(env.root,'h2','当前预设')
  note(env.root,preset?displayName(preset.name)+' · '+(!rule?'尚未核实，可以询问 AI。':rows.length?
    '有 '+rows.length+' 项需要核对，可能影响正文。':'已核对收录的开关。'):'无法读取，请检查酒馆的聊天补全预设。')
  button(env.root,'预设处理',()=>env.go('presets'))
}

export function presets(env){
  const {root,getCtx,cfg,guard,signal}=env
  const review=read(env),{preset,rule}=review
  root.classList.add('preset-review')
  if(!preset)return note(root,'无法读取当前预设。请在酒馆选择聊天补全预设，再刷新本页。')
  const name=displayName(preset.name)
  add(root,'h2',name)
  note(root,'只调整当前预设的所选开关。所有使用这份预设的聊天都会看到变化，角色卡和模型设置不变。')
  note(root,'本次酒馆运行期间可逐次撤销。更换或编辑预设后，请重新核对。')
  if(!review.writable)note(root,'当前宿主无法安全保存这些开关。请打开酒馆「聊天补全预设 → 提示词管理器」手动调整。')
  function ready(){
    guard()
    if(env.controller.isRunning()||env.st?.isGenerating?.())throw Error('请等待当前回合结束。')
    if(read(env).key!==review.key)throw Error('当前预设或模型已变化，请刷新后重试。')
  }
  const actions=row(root)
  async function apply(result,ids,undo=false){
    ready()
    if(!undo&&!ids.length)throw Error('请先勾选要调整的项目。')
    const items=result.rows.filter(x=>ids.includes(x.id)).map(x=>'关闭「'+displayName(x.name)+'」')
    if(!confirm((undo?'撤销最近一次调整？':'将保存以下调整，是否继续？')+'\n'+name+'\n'+items.join('\n')+
      '\n使用这份预设的其他聊天也会生效。'))return
    await saveSwitches(getCtx,result,ids,{guard:ready,undo})
    env.refresh()
    if(!signal.aborted){
      await env.go('presets')
      env.notice(undo?'已撤销上次调整。':'已保存 '+ids.length+' 项，可以撤销上次调整。')
    }
  }
  if(review.undo)button(actions,'撤销上次调整',()=>apply(review,[],true))
  const details=fold(root,'核对依据')
  note(details,(rule?'匹配作者记录 · 修订 '+rule.revision:'暂无完全匹配的作者记录')+' · 特征码 '+preset.version+
    (preset.legacyVersion?' · 旧码 '+preset.legacyVersion:''))
  if(rule?.scope)note(details,rule.scope)
  for(const r of rule?.targets??[])if(r.infoOnly)note(details,'「'+r.name+'」'+r.reason)
  function differences(parent,result,ai){
    if(!result.rows.length)return note(parent,'收录的开关当前无需调整。其他内容尚未验证。')
    const chosen=[]
    const head=row(parent)
    for(const r of result.rows){
      const block=add(parent,'div',null,'preset-change')
      const title=displayName(r.name)
      const label=(ai?'AI 建议':r.required?'影响生成':'可选调整')+' · '+title
      if(r.editable){
        const checkbox=field(block,label,!ai,'checkbox')
        chosen.push({checkbox,id:r.id})
      }else add(block,'strong',label)
      add(block,'p',r.reason)
      const status=row(block)
      add(status,'strong','当前 · 开启　'+(r.off?'建议 · 关闭':r.advice))
      if(r.editable)button(status,'仅关闭此项',()=>apply(result,[r.id])).setAttribute('aria-label','仅关闭「'+title+'」')
      else if(r.off)note(block,'当前值和已存预设无法同时核实，请在酒馆手动核对。')
    }
    if(!chosen.length)return
    const count=()=>chosen.filter(r=>r.checkbox.checked).map(r=>r.id)
    const batch=button(head,'一键调整',()=>apply(result,count()))
    function update(){
      batch.disabled=!count().length
      batch.textContent='一键调整（'+count().length+'）'
    }
    button(head,'全选',()=>{for(const r of chosen)r.checkbox.checked=true;update()})
    button(head,'清空选择',()=>{for(const r of chosen)r.checkbox.checked=false;update()})
    for(const r of chosen)r.checkbox.onchange=update
    update()
  }
  if(rule)differences(root,review,false)
  else {
    note(root,'这份预设没有匹配的作者记录。可用 Agent 模型单次分析所选提示词，建议经你审核后才能应用。')
    const ask=add(root,'div')
    let pending=false
    button(actions,'询问 AI',()=>{
      ready()
      if(pending)throw Error('本次分析还未结束，请稍候。')
      ask.replaceChildren()
      try{note(ask,'Agent 模型 · '+displayName(analysisRoute(getCtx(),cfg.profileId).label))}
      catch(error){
        note(ask,error.message)
        button(ask,'配置 API 连接',()=>env.go('models'))
        return
      }
      note(ask,'勾选要检查的提示词，可删减为连续片段。只发送下方预览内容，可能计费。请去除隐私和密钥。')
      const list=fold(ask,'选择已启用项目',true)
      const edits=preset.rows.filter(r=>r.id.startsWith('prompt/')&&r.active&&r.body.trim()).map(r=>{
        const label=displayName(r.name)
        const check=field(list,r.scope+' · '+label,false,'checkbox')
        const body=field(list,'待分析文字 · '+label,r.body,'area')
        return {check,body,id:r.id}
      })
      const preview=add(ask,'div')
      let revision=0
      list.oninput=()=>{revision++;preview.replaceChildren()}
      button(ask,'预览发往模型的内容',()=>{
        ready()
        if(pending)throw Error('本次分析还未结束，请稍候。')
        preview.replaceChildren()
        const token=++revision
        const items=edits.filter(x=>x.check.checked).map(x=>({id:x.id,body:x.body.value}))
        const plan=prepareAnalysis(getCtx(),cfg.profileId,items)
        note(preview,displayName(plan.route.label)+'　仅检查 '+items.length+' 项，未检查 '+(edits.length-items.length)+' 项。')
        add(preview,'pre',pretty(plan.messages))
        button(preview,'确认付费风险并仅分析一次',async b=>{
          ready()
          if(cfg.profileId!==plan.route.id||revision!==token)throw Error('选择已变化，请重新预览。')
          pending=true
          b.remove()
          const waiting=note(preview,'正在分析…')
          try{
            const answer=await analyzeOnce(getCtx,plan,signal)
            if(signal.aborted||revision!==token||!ask.isConnected||!preview.isConnected)return
            ready()
            const result=read(env,answer)
            note(preview,'仅供参考。审核后可逐项关闭，或勾选后一起调整。')
            differences(preview,result,true)
          }catch(error){if(!signal.aborted&&revision===token)env.notice(error.message,true)}
          finally{pending=false;waiting.remove()}
        })
      })
      ask.append(preview)
      list.querySelector('input')?.focus()
    })
  }
  const manual=fold(root,'脚本和正则需手动核对')
  note(manual,'请在酒馆「扩展 → 正则」检查本预设的输出替换，在对应脚本管理器检查配套脚本。这里不会修改正则、脚本或插件授权。')
  if(preset.rows.some(r=>r.scope==='预设正则'&&r.active))note(manual,'检测到已启用的预设正则。若正文被截断或格式重复，请逐项核对。')
}
