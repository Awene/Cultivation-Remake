// 安装后即可读取。只返回可展示的摘要，不把连接对象、提示词正文和密钥引用传给检测页。
import {approved,compatibility,sensitive} from './compatibility.mjs'
import {validateProfileRoute} from './transport.mjs'
import {SETTINGS_KEY} from './host-tt.mjs'
import {entryRevision,versionedEntry} from './entry-template.mjs'
import {hashText} from '../lib/settlement/mvu-commit.mjs'
import {shellVersion} from './release-context.mjs'

const list=value=>Array.isArray(value)?value:[]
export function displayName(value,fallback='未提供'){
  if(typeof value!=='string'||!value.trim())return fallback
  if(sensitive(value)||/[\r\n]|[?&]\w+=/.test(value))return '已隐藏'
  return value.trim().slice(0,100)
}
export function savedProfiles(ctx){
  return list(ctx.extensionSettings?.connectionManager?.profiles).filter(p=>typeof p?.id==='string'&&p.id&&displayName(p.id)===p.id)
}
export const profileLabel=p=>displayName(p.name,'未命名连接')+' · '+displayName(p.api)
const issues={
  ROUTE_INVALID_MODE:'请改用聊天补全插头。',
  ROUTE_UNVERIFIED_SOURCE:'该来源未经首版验证，默认不能用于规划。',
  ROUTE_UNSUPPORTED_SOURCE:'该来源不支持当前规划流程。',
  ROUTE_MISSING_MODEL:'插头缺少模型名。',
  ROUTE_MISSING_URL:'自定义插头缺少服务地址。',
  ROUTE_MISSING_SECRET_ID:'自定义插头未绑定独立密钥，无法用于规划。'
}
export function planningStatus(ctx,id){
  const e=ctx.extensionSettings,profiles=savedProfiles(ctx).filter(p=>p.id===id)
  if(!id)return {issue:'请选择酒馆中已保存的规划插头。'}
  if(profiles.length!==1)return {issue:'找不到唯一的已选插头，请重新选择。'}
  const p=profiles[0],name=profileLabel(p)+' · '+displayName(p.model)
  if(list(e.disabledExtensions).includes('connection-manager')||typeof ctx.ConnectionManagerRequestService?.sendRequest!=='function')
    return {name,issue:'酒馆连接管理器未启用或请求接口不可用。'}
  try{validateProfileRoute(p)}catch(e){return {name,issue:issues[e.code]??'插头配置不完整。'}}
  return {name}
}
export function storyStatus(ctx){
  const settings=ctx.chatCompletionSettings,api=settings?.chat_completion_source
  if(ctx.mainApi!=='openai'||!api)return {issue:'请在酒馆选择聊天补全及正文来源。'}
  let model
  try{model=ctx.getChatCompletionModel?.()}catch{}
  model||=settings[(api==='makersuite'?'google':api)+'_model']
  const name=displayName(api)+' · '+displayName(model,'模型未提供')
  if(api==='custom'&&(typeof settings.custom_url!=='string'||!settings.custom_url.trim()))return {name,issue:'请核对正文自定义服务地址。'}
  if(typeof model!=='string'||!model.trim())return {name,issue:'无法读取当前正文模型，请在酒馆核对。'}
  if(ctx.onlineStatus==='no_connection')return {name,issue:'酒馆当前显示未连接。'}
  return {name}
}

function versionInfo(releases,ref){
  try{
    const m=releases?.describe(ref)
    if(m?.releaseId&&m.generation&&m.engineVersion&&m.rulesVersion&&m.saveSchema&&m.entryRevision&&
      typeof m.contentVersion==='string'&&m.contentVersion)return m
  }catch{return undefined}
}
export function setupReference(releases,snapshot,id){
  if(id!=null){
    const m=versionInfo(releases,id)
    return m?.releaseId===id?m:undefined
  }
  return releases?versionInfo(releases):snapshot?.bound?undefined:snapshot?.ref
}
function versionLabel(m){
  return '第 '+m.generation+' 代 · 内核 '+m.engineVersion+' · 规则 '+m.rulesVersion+
    ' · 内容 '+m.contentVersion.slice(0,10)+' · 存档 v'+m.saveSchema+' · 入口 v'+m.entryRevision
}

// 按选中的新局发行检测。当前存档单列，不能拿旧局或默认发行替代失效的选择。
export function environment(input,catalog=approved){
  return checkEnvironment(input,catalog).report
}

// 兼容清单刻意只识别有正文的提示词。导入复核还要覆盖对话历史等占位项，
// 即便预设管理器不可用也比较宿主仍公开的配置，不把它当成兼容性证明。
function promptFingerprint(ctx){
  if(ctx.mainApi!=='openai')return
  try{
    const o=ctx.chatCompletionSettings
    const groups=list(o?.prompt_order).filter(g=>g?.character_id!=null&&
      (Number(g.character_id)===100000||String(g.character_id)===String(ctx.characterId)))
    const order=groups.map(g=>[String(g.character_id),Array.isArray(g.order)?
      g.order.map(x=>[x?.identifier,x?.enabled]):null])
    const ids=new Set(order.flatMap(([,rows])=>list(rows).map(([id])=>id)))
    // 顺序取自 order。定义表重排和对象键顺序变化不影响复核。
    const definitions=list(o?.prompts).filter(p=>p&&(!ids.size||ids.has(p.identifier))).map(p=>
      JSON.stringify([p.identifier,p.marker,p.enabled,p.role,p.content,p.system_prompt,p.forbid_overrides,
        p.injection_position,p.injection_depth,p.injection_order,
        Array.isArray(p.injection_trigger)?[...p.injection_trigger].sort():p.injection_trigger])).sort()
    return hashText(JSON.stringify([order,definitions]))
  }catch{return}
}

// 用于导入前的两次复核。界面只展示 report，revision 仅保留在本次确认的闭包中。
export function entryReview(input,catalog=approved){
  const {ctx,blocked,selectedRelease}=input
  const {report,preset,relevant}=checkEnvironment(input,catalog)
  const e=ctx.extensionSettings,manager=e?.connectionManager,id=e?.[SETTINGS_KEY]?.profileId
  const profiles=savedProfiles(ctx).filter(p=>p.id===id).map(p=>
    [p.mode,p.api,p.model,p['api-url'],p['secret-id'],p.proxy])
  const settings=ctx.chatCompletionSettings,source=settings?.chat_completion_source
  const plugins=relevant.map(rule=>list(ctx.remakeCompatibility?.plugins).filter(p=>p?.id===rule.id)
    .map(p=>[p.id,p.enabled,p.version,rule.feature&&p.features?.[rule.feature]]))
  // 同名连接、隐藏的服务地址、启用项等量替换均不一定改变展示摘要。
  const revision=hashText(JSON.stringify([report,blocked,selectedRelease,id,profiles,manager?.selectedProfile,
    ctx.mainApi,source,source==='custom'?settings.custom_url:null,settings?.reverse_proxy,
    preset?.revision,promptFingerprint(ctx),plugins,ctx.characterId,ctx.groupId]))
  return {report:{...report,blocked},revision}
}

function checkEnvironment({ctx,hostVersion,releases,snapshot,opening,selectedRelease,verified=false,blocked},catalog){
  const rows=[],warnings=[],unknown=[]
  const ref=setupReference(releases,snapshot,selectedRelease)
  const next=releases&&ref
  const current=snapshot?.bound&&snapshot.ref&&snapshot.slot?.remake_meta
    ?versionInfo(releases,snapshot.ref):null
  const card=ctx.characters?.[ctx.characterId],extensions=ctx.extensionSettings
  const host=displayName(ctx.remakeCompatibility?.host||hostVersion,'')
  const disabled=list(extensions?.disabledExtensions)
  const knownHost=/^TauriTavern\s+v?2\.5\.1$/i.test(host)
  rows.push(['酒馆版本',host||'版本未提供',knownHost?'ok':'unknown'],
    ['插件与模板','v'+(releases?.shell??shellVersion)+' · 随附入口卡 v'+entryRevision,next?.entryRevision===entryRevision?'ok':next?'fail':'unknown'])
  if(!host)unknown.push('无法核对酒馆版本。')
  else if(!knownHost)
    unknown.push('目标客户端为 TauriTavern 2.5.1。仅凭当前版本信息无法确认宿主兼容性。')
  if(next)rows.push(['新局版本',versionLabel(next),verified?'ok':selectedRelease?'fail':'unknown'])
  else {
    rows.push(['新局版本',releases?'发行不可用':'未加载正式发行清单','fail'])
    unknown.push('无法核对新局内核与内容版本。')
  }
  if(blocked)warnings.push(blocked)
  if(selectedRelease)rows.push(['角色导入',blocked||'可通过酒馆新增入口卡',blocked?'fail':'ok'])
  if(current)rows.push(['当前存档',versionLabel(current),'info'])
  else if(snapshot?.bound&&snapshot.slot?.remake_meta)unknown.push('无法核对当前存档锁定的版本。')
  const warning=releases?.warning?.()
  if(warning)warnings.push(displayName(warning))
  if(snapshot?.error||!snapshot)warnings.push('当前资料不可用，请在版本管理中核对。')
  const bound=snapshot?.bound
  rows.push(['角色卡',ctx.groupId?'群聊不支持开局':card?
    displayName(card.name)+(bound?' · 已绑定':' · 未绑定')+(card.data?.character_version?' · v'+displayName(card.data.character_version):''):'尚未选择角色卡','info'])
  if(bound)rows.push(['自定义开局',opening?'确认后保存并发送开局设定':'当前聊天仅供试选与封存','info'])
  const entries=list(ctx.characters).filter(c=>!c?.shallow&&c?.data?.extensions?.cultivation_remake_opening===true)
  let entryName
  if(selectedRelease&&verified)try{entryName=versionedEntry(ref).name}catch{}
  if(entries.some(c=>ref&&c.data.extensions.cultivation_remake_release===ref.releaseId))
    warnings.push('酒馆已存在所选版本的入口卡。继续将另建一张卡。')
  else if(entryName&&list(ctx.characters).some(c=>c?.shallow&&c.name===entryName))
    warnings.push('酒馆已有同名角色，版本尚未核实。请先打开原卡核对，继续导入会另建一张卡。')
  else if(entries.length)warnings.push('酒馆里已有本格修仙入口卡。继续将新增入口，不会覆盖原卡。')

  const available=!disabled.includes('connection-manager')&&typeof ctx.ConnectionManagerRequestService?.sendRequest==='function'
  const manager=disabled.includes('connection-manager')?'已停用':available?'请求接口可读':'请求接口不可用'
  if(!available)warnings.push('请检查酒馆连接管理器是否启用且可用。')
  rows.push(['连接管理器',manager+' · 可选插头 '+savedProfiles(ctx).length+' 个',available?'ok':'fail'])
  if(disabled.includes('regex'))rows.push(['正则扩展','已停用','info'])
  const plan=planningStatus(ctx,extensions?.[SETTINGS_KEY]?.profileId)
  const story=storyStatus(ctx)
  for(const [title,status] of [['规划与核验',plan],['正文',story]]){
    rows.push([title+'配置',status.name??'未配置',status.issue?'fail':'ok'])
    if(status.issue)warnings.push(title+' · '+status.issue)
  }
  const includeCharacter=!!bound&&(!selectedRelease||card?.data?.extensions?.cultivation_remake_release===selectedRelease)
  const {preset,rule,warnings:conflicts}=compatibility(ctx,ref,catalog,{includeCharacter})
  if(preset){
    const on=preset.rows.filter(r=>r.active)
    const prompts=on.filter(r=>r.id.startsWith('prompt/')).length
    rows.push(['当前预设',displayName(preset.name)+' · 特征码 '+preset.version+' · 已启用提示词 '+prompts+' 项、正则 '+(on.length-prompts)+' 项',prompts?'ok':'fail'])
    if(!prompts)warnings.push('未读到启用的预设提示词，请检查提示词管理器。')
  }else {
    rows.push(['当前预设','无法读取聊天补全预设','unknown'])
    unknown.push('无法读取聊天补全预设，请在酒馆检查提示词顺序和正则。')
  }
  if(!includeCharacter)unknown.push('当前只核对全局和预设正则，请打开对应版本的入口卡后再核对本卡正则。')
  if(!rule){
    rows.push(['预设兼容','暂无匹配的作者记录','unknown'])
    unknown.push('预设没有精确匹配的作者记录，兼容性未验证。')
  }
  else {
    rows.push(['预设兼容','匹配作者记录 · 修订 '+displayName(String(rule.revision)),conflicts.some(w=>rule.targets.includes(w))?'fail':'ok'])
    for(const item of rule.targets)if(!item.required&&preset.rows.some(r=>r.id===item.id&&r.active))
      warnings.push('建议核对 · '+displayName(item.name)+' · '+displayName(item.action))
  }
  const plugins=ctx.remakeCompatibility?.plugins
  const relevant=catalog.plugins.filter(p=>p.release===ref?.releaseId)
  for(const id of new Set(relevant.map(x=>x.id))){
    const targets=list(plugins).filter(p=>p?.id===id)
    if(targets.length!==1)continue
    const p=targets[0],status=p.enabled===true?'已启用':p.enabled===false?'已停用':'开关未知'
    rows.push([displayName(relevant.find(r=>r.id===id).name),displayName(p.version,'版本未知')+' · '+status,'info'])
  }
  const prior=unknown.length
  if(!ref?.releaseId)unknown.push('缺少发行标识，无法核对插件冲突。')
  else if(!relevant.length)unknown.push('本发行尚无已核实的插件冲突条目。')
  else if(!Array.isArray(plugins)||relevant.some(rule=>{
    const hit=plugins.filter(p=>p?.id===rule.id)
    return hit.length!==1||typeof hit[0].enabled!=='boolean'||hit[0].enabled&&
      (!hit[0].version||rule.feature&&hit[0].version===rule.version&&typeof hit[0].features?.[rule.feature]!=='boolean')
  }))unknown.push('无法完整核实其他插件的启用状态、版本或功能。')
  const clash=conflicts.some(w=>catalog.plugins.includes(w))
  rows.push(['插件冲突',clash?'命中已收录冲突':unknown.length>prior?unknown.at(-1):'已核对本发行 '+relevant.length+' 条记录',
    clash?'fail':unknown.length>prior?'unknown':'ok'])
  for(const w of conflicts){
    const kind=rule?.targets.includes(w)?'预设必关项':'已知插件冲突'
    warnings.push([kind,w.name,w.reason,w.action].map(x=>displayName(x)).join(' · '))
  }
  return {report:{rows,warnings,unknown},preset,relevant}
}
