// TT 2.5.1 原生连接配置文件和模型分开解析。仅在内存比较路由，不将地址或密钥引用用于提示、日志或界面。
export class TransportError extends Error {
  constructor(code, message, detail = null) {
    super(message)
    this.name = 'TransportError'
    this.code = code
    this.detail = detail
  }
}

const VERIFIED_SOURCES = new Set(['deepseek','custom'])
const KNOWN_SOURCES = new Set([...VERIFIED_SOURCES,'openrouter','openai','makersuite','claude','mistralai','xai'])
const inherited = Symbol('酒馆生成参数')
const targetKind='tauritavern.modelTarget'
const targetPrefix='modelTarget:'
const mappedSource=api=>({google:'makersuite',gemini:'makersuite','open-router':'openrouter'})[api]??api
const routeError=(code,message,role)=>new TransportError(code,message,{role,page:'models'})
const list=x=>Array.isArray(x)?x:[]
export const targetId=id=>targetPrefix+id
const targetKey=id=>typeof id==='string'&&id.startsWith(targetPrefix)
const isTarget=p=>p.kind===targetKind

// 原生 TT 只核对引用编号和 active 标记，不读取密钥值。普通模拟宿主可显式提供同一份引用索引。
let vault
const tt=globalThis.location?.hostname==='tauri.localhost'
if(tt)try{vault=await import('/scripts/secrets.js')}catch{}
function checkReference(ctx,route,role){
  const refs=tt?vault?.secret_state:ctx.secretReferences
  if(!refs&&!tt)return
  const entries=list(refs?.['api_key_'+route.source])
  if(entries.filter(x=>x?.id===route.secretId).length!==1)
    throw routeError('ROUTE_MISSING_SECRET_ID','找不到所选模型的密钥引用，请在酒馆重新保存连接。',role)
  if(role==='story'&&(entries.filter(x=>x?.active).length!==1||!entries.some(x=>x?.active&&x.id===route.secretId)))
    throw routeError('ROUTE_STORY_MISMATCH','当前正文密钥与所选模型不同，请在酒馆切换到对应密钥。',role)
}

export function savedProfile(ctx,id,role='agent'){
  const ext=ctx.extensionSettings,manager=ext?.connectionManager,svc=ctx.ConnectionManagerRequestService
  if(!id)throw routeError('ROUTE_NOT_SELECTED','请在「配置 API 连接」中选择'+(role==='agent'?' Agent 模型':'正文模型')+'。',role)
  const target=targetKey(id)
  const matches=target?list(manager?.modelTargets).filter(t=>t?.id&&targetId(t.id)===id):list(manager?.profiles).filter(p=>p?.id===id)
  if(matches.length!==1||target&&list(manager.profiles).some(p=>p?.id===id))
    throw routeError('ROUTE_PROFILE_MISSING','找不到唯一的已选连接，请重新选择。',role)
  const p=matches[0]
  if(target?(!isTarget(p)||p.schemaVersion!==1||p.mode!=='cc'):isTarget(p))
    throw routeError('ROUTE_INVALID_MODE','该模型的类型或版本不支持聊天补全，请在酒馆重新保存。',role)
  if(ext.disabledExtensions?.includes('connection-manager')||!target&&typeof svc?.sendRequest!=='function')
    throw routeError('NO_HOST_TRANSPORT','请启用酒馆连接管理器并检查请求接口。',role)
  if(target&&role==='agent'&&typeof ctx.ChatCompletionService?.processRequest!=='function')
    throw routeError('NO_HOST_TRANSPORT','酒馆不支持向独立模型发送工具请求，请选择连接配置文件。',role)
  if(!target&&svc.validateProfile){
    let map
    try{map=svc.validateProfile(p)}catch{}
    if(map?.selected!=='openai'||map.source!==mappedSource(p.api))
      throw routeError('ROUTE_UNSUPPORTED_SOURCE','请改用酒馆支持的聊天补全连接。',role)
  }
  return p
}

// 完整配置可提供保存时的生成标量，未指定或原预设已删除时用服务默认值。模型目标不携带预设。
function agentParameters(ctx,p){
  if(isTarget(p)||!p.preset)return {}
  let preset
  try{preset=ctx.getPresetManager?.('openai')?.getCompletionPresetByName?.(p.preset)}catch{}
  if(!preset||typeof preset!=='object')return {}
  const args={}
  if(typeof preset.show_thoughts==='boolean')args.include_reasoning=preset.show_thoughts
  const effort=preset.reasoning_effort
  if(['none','min','minimal','low','medium','high','xhigh','max'].includes(effort))args.reasoning_effort=effort
  for(const [source,key] of [['temp_openai','temperature'],['top_p_openai','top_p'],
      ['freq_pen_openai','frequency_penalty'],['pres_pen_openai','presence_penalty']]){
    const v=preset[key]??preset[source]
    if((typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(Number(v)))args[key]=Number(v)
  }
  return args
}

export function agentProfile(ctx,id){
  const p=savedProfile(ctx,id)
  const selection={...p,[inherited]:agentParameters(ctx,p)}
  checkReference(ctx,validateProfileRoute(selection),'agent')
  return selection
}

export function validateProfileRoute(profile,{role='agent'}={}){
  const fail=(code,msg)=>{throw routeError(code,msg,role)}
  if(!profile?.id)fail('ROUTE_NOT_SELECTED','请选择已保存的酒馆连接。')
  if((profile.mode??'cc')!=='cc')fail('ROUTE_INVALID_MODE','请改用聊天补全连接。')
  const target=isTarget(profile),source=mappedSource(profile.api)
  if(!KNOWN_SOURCES.has(source))fail('ROUTE_UNSUPPORTED_SOURCE','此来源尚不能核对路由，请选择其他聊天补全连接。')
  const model=profile.model
  if(typeof model!=='string'||!model.trim())fail('ROUTE_MISSING_MODEL','请在酒馆保存模型名。')
  const url=profile['api-url']??'',secretId=target?profile.secretRef?.id:profile['secret-id']
  const format=profile['custom-api-format']||(target&&source==='custom'?'openai_compat':undefined)
  if(source==='custom'){
    let endpoint
    try{endpoint=new URL(url)}catch{}
    if(!endpoint||!['https:','http:'].includes(endpoint.protocol)||endpoint.username||endpoint.password||endpoint.hash)
      fail('ROUTE_MISSING_URL','自定义连接缺少有效服务地址，请在酒馆核对。')
    if(role==='agent'&&format&&format!=='openai_compat')
      fail('ROUTE_TOOL_FORMAT','此自定义格式的工具回包无法核实，请改用 OpenAI 兼容聊天补全格式。')
  }else if(target&&url)fail('ROUTE_UNSUPPORTED_SOURCE','此模型的专用地址无法核实，请改用标准连接。')
  if(typeof secretId!=='string'||!secretId.trim()||secretId!==secretId.trim()||target&&profile.secretRef?.key!=='api_key_'+source)
    fail('ROUTE_MISSING_SECRET_ID','连接未绑定对应来源的独立密钥，请在酒馆选好密钥后重新保存。')
  if(target&&Object.values(profile.adapterHints??{}).some(v=>v&&v!=='default'&&v!=='disabled'))
    fail('ROUTE_ADAPTER','此模型启用了暂不支持的专用传输选项，请在酒馆核对模型设置。')
  if(profile.proxy&&profile.proxy!=='None')fail('ROUTE_PROXY','无法核对代理接收方，请在酒馆使用直连方式。')
  const parameters=Object.freeze(profile[inherited]??{})
  const profileId=target?targetId(profile.id):profile.id
  const fingerprint=JSON.stringify([profileId,source,url,model,secretId,format,profile['prompt-post-processing'],parameters])
  return {profileId,target,source,url,format,model,secretId,verified:VERIFIED_SOURCES.has(source),fingerprint,parameters}
}

// TT 的 ConnectionManagerRequestService 只查 profiles。模型走同一原生 ChatCompletionService，
// 明确构造单次请求，不注册临时 profile，不保存 LLM Connection，也不应用全局切换命令。
export function sendAgentRequest(ctx,id,messages,maxTokens,options,args){
  const route=validateProfileRoute(agentProfile(ctx,id))
  if(options.signal?.aborted)throw new TransportError('ABORTED','请求已取消')
  if(!route.target)return ctx.ConnectionManagerRequestService.sendRequest(id,messages,maxTokens,options,args)
  const payload={stream:false,messages,max_tokens:maxTokens,model:route.model,chat_completion_source:route.source,
    secret_id:route.secretId,...route.parameters}
  if(route.source==='custom')Object.assign(payload,{custom_url:route.url,custom_api_format:route.format})
  if(args.tools)Object.assign(payload,{tools:args.tools,tool_choice:args.tool_choice})
  return ctx.ChatCompletionService.processRequest(payload,{},false,options.signal)
}

export function inspectProfileBadge(profile){
  try{
    const route=validateProfileRoute(profile)
    return {level:route.verified?'ok':'warn',text:route.verified?'已配置 · 未试连':'已配置 · 工具调用未验证',route}
  }catch(error){return {level:'err',text:error.message,code:error.code}}
}

// 工具声明、选择权、非流式响应和请求预算由引擎控制。旧版关闭思考开关不再参与请求。
export function buildSafeToolOverrideArgs(route,{tools,toolChoice='auto'}={}){
  const args={tools,tool_choice:toolChoice}
  for(const key of ['include_reasoning','reasoning_effort','temperature','top_p','frequency_penalty','presence_penalty']){
    if(Object.hasOwn(route.parameters??{},key))args[key]=route.parameters[key]
  }
  return args
}

// TT Generate 从当前全局连接组装正文。连接管理器的 /profile 会重放命令并保存全局设置，
// 因此只核对玩家已在酒馆激活的插头，绝不代切、代存或在取消时覆盖其他卡的修改。
function extraParameters(row){
  return [row?.include_body,row?.exclude_body,row?.include_headers,
    row?.custom_include_body,row?.custom_exclude_body,row?.custom_include_headers].some(v=>String(v??'').trim())
}
export function storyRoute(ctx,id){
  const p=savedProfile(ctx,id,'story'),route=validateProfileRoute(p,{role:'story'})
  const o=ctx.chatCompletionSettings
  const fail=(code,message)=>{throw routeError(code,message,'story')}
  if(ctx.onlineStatus==='no_connection')fail('ROUTE_OFFLINE','酒馆未连接，请连接已选正文插头。')
  if(ctx.mainApi!=='openai'||o?.chat_completion_source!==route.source)
    fail('ROUTE_STORY_INACTIVE','请在酒馆连接管理器切换到所选正文插头，再回来刷新。')
  let model,preset
  try{
    model=ctx.getChatCompletionModel?ctx.getChatCompletionModel(o):o[(route.source==='makersuite'?'google':route.source)+'_model']
    preset=ctx.getPresetManager?.('openai')?.getSelectedPresetName?.()
  }catch{fail('ROUTE_STORY_UNREADABLE','无法核对当前正文模型或预设，请在酒馆重新选择插头。')}
  if(model!==route.model||route.source==='custom'&&(o.custom_url!==route.url||
      route.format&&route.format!==(o.custom_api_format||'openai_compat'))||
      o.secret_id&&o.secret_id!==route.secretId)
    fail('ROUTE_STORY_MISMATCH','当前正文模型、端点或认证与插头不一致，请在酒馆重新应用或更新插头。')
  checkReference(ctx,route,'story')
  // 部分宿主不暴露活动密钥索引。此时还需活动项的密钥引用与目标一致，不能仅凭同名或配置编号判断。
  if(!tt&&!ctx.secretReferences&&!o.secret_id){
    const m=ctx.extensionSettings.connectionManager,sel=m.selectedItem
    const active=sel?.kind==='modelTarget'?targetId(sel.id):sel?.id??m.selectedProfile
    if(!active)fail('ROUTE_STORY_INACTIVE','请在酒馆启用正文模型，以便核对当前密钥。')
    if(active!==id){
      const actual=validateProfileRoute(savedProfile(ctx,active,'story'),{role:'story'})
      if(actual.secretId!==route.secretId||actual.source!==route.source)
        fail('ROUTE_STORY_INACTIVE','当前酒馆使用了不同的正文连接，请在酒馆切换模型或密钥。')
    }
  }
  if(o.reverse_proxy||extraParameters(o.additional_parameters_by_source?.[route.source]))
    fail('ROUTE_OVERRIDE','正文使用代理或附加请求参数，无法核实路由。请使用直连插头并检查附加参数。')
  route.format=o.custom_api_format||route.format
  route.fingerprint=JSON.stringify([route.fingerprint,preset,o.custom_api_format,o.show_thoughts,o.reasoning_effort,
    o.temp_openai,o.top_p_openai,o.freq_pen_openai,o.pres_pen_openai,o.openai_max_tokens,o.prompt_order,o.prompts])
  return route
}

// 原生 Generate 默认可能不带 secret_id。只给这次已核对的请求绑定所选插头的引用。
export function bindStoryPayload(payload,route){
  if(payload.chat_completion_source!==route.source||payload.model!==route.model||
      route.source==='custom'&&(payload.custom_url!==route.url||route.format&&route.format!==(payload.custom_api_format||'openai_compat'))||
      payload.secret_id&&payload.secret_id!==route.secretId||payload.reverse_proxy||extraParameters(payload))
    throw routeError('ROUTE_STORY_MISMATCH','正文实际请求与所选插头不符，已中止。请核对酒馆连接与附加参数。','story')
  payload.secret_id=route.secretId
}

/**
 * 判断一次调用异常是否由取消信号引起（遵循评审发现：TT sendRequest 外层为普通 Error，cause 才是 AbortError；统一看 signal.aborted）。
 */
export function isAbortFailure(err, signal) {
  if (signal?.aborted) return true
  if (!err) return false
  if (err.name === 'AbortError' || err.code === 'ABORTED') return true
  if (err.cause?.name === 'AbortError') return true
  return false
}

/**
 * 发起单次非流式工具回合请求（通过 TT ConnectionManagerRequestService.sendRequest 或测试桩）。
 * 全程零接触明文密钥，每次 await 前后均核对取消信号与路由指纹。
 */
export async function sendToolTurn({
  route,
  getLiveProfile,
  messages,
  tools,
  toolChoice = 'auto',
  maxTokens = 2000,
  timeoutMs = 75000,
  signal = null,
  hostSendRequest
}) {
  if (signal?.aborted) throw new TransportError('ABORTED', '请求发出前已取消')
  if (typeof hostSendRequest !== 'function') {
    throw new TransportError('NO_HOST_TRANSPORT', '宿主缺少 ConnectionManagerRequestService.sendRequest 接口')
  }

  // 发包前复核实时 Profile 路由是否被用户修改
  if (typeof getLiveProfile === 'function') {
    const live = getLiveProfile(route.profileId)
    const liveRoute = validateProfileRoute(live)
    if (liveRoute.fingerprint !== route.fingerprint) {
      throw routeError('ROUTE_CHANGED','Agent 模型连接已变化，已中止本次请求。','agent')
    }
  }

  const overrideArgs = buildSafeToolOverrideArgs(route, { tools, toolChoice })

  const timerController = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    timerController.abort(new TransportError('TIMEOUT', `单次模型请求超过 ${timeoutMs}ms 未返回`))
  }, timeoutMs)

  const combinedSignal = signal
    ? AbortSignal.any([signal, timerController.signal])
    : timerController.signal

  let raw
  const t0 = Date.now()
  try {
    raw = await hostSendRequest(
      route.profileId,
      messages,
      maxTokens,
      {
        stream: false,
        signal: combinedSignal,
        extractData: false,
        includePreset: false,
        includeInstruct: false
      },
      overrideArgs
    )
  } catch (err) {
    if (signal?.aborted) throw new TransportError('ABORTED', 'Agent 模型请求已被取消')
    if (timedOut || timerController.signal.aborted) {
      throw new TransportError('TIMEOUT', `单次模型请求超时（>${timeoutMs}ms）`)
    }
    if (isAbortFailure(err,signal)) throw new TransportError('ABORTED','宿主已取消 Agent 模型请求')
    if(err instanceof TransportError)throw err
    throw new TransportError('HTTP_OR_PROVIDER_ERROR','Agent 模型请求失败，请检查插头、密钥和服务状态。')
  } finally {
    clearTimeout(timer)
  }

  // 返回后再次复核是否已取消或配置已变
  if (signal?.aborted) throw new TransportError('ABORTED', '请求返回时本轮已取消，丢弃回包')
  if (timedOut || Date.now()-t0>timeoutMs) throw new TransportError('TIMEOUT', '宿主请求超时，已丢弃迟到的回包')
  if (typeof getLiveProfile === 'function') {
    const live = getLiveProfile(route.profileId)
    const liveRoute = validateProfileRoute(live)
    if (liveRoute.fingerprint !== route.fingerprint) {
      throw routeError('ROUTE_CHANGED','请求期间连接配置被修改，已丢弃回包。','agent')
    }
  }

  const choice = raw?.choices?.[0]
  const message = choice?.message
  if (!message || typeof message !== 'object') {
    throw new TransportError('MALFORMED_RESPONSE', '模型返回缺少 choices[0].message，拒绝静默放行。')
  }

  return {
    elapsedMs: Date.now() - t0,
    finishReason: choice.finish_reason || '',
    message,
    usage: raw.usage || null
  }
}
