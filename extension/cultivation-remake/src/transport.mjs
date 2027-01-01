// TT 2.5.1 的保存插头是唯一连接来源。仅在内存比较路由，不将地址或密钥引用用于提示、日志或界面。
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
const mappedSource = api=>api==='google'?'makersuite':api
const routeError=(code,message,role)=>new TransportError(code,message,{role,page:'models'})

export function savedProfile(ctx,id,role='agent'){
  const ext=ctx.extensionSettings,manager=ext?.connectionManager,svc=ctx.ConnectionManagerRequestService
  if(!id)throw routeError('ROUTE_NOT_SELECTED','请在「配置 API 连接」中选择'+(role==='agent'?' Agent 模型':'正文模型')+'插头。',role)
  const matches=Array.isArray(manager?.profiles)?manager.profiles.filter(p=>p?.id===id):[]
  if(matches.length!==1)throw routeError('ROUTE_PROFILE_MISSING','找不到唯一的已选插头，请重新选择。',role)
  if(ext.disabledExtensions?.includes('connection-manager')||typeof svc?.sendRequest!=='function')
    throw routeError('NO_HOST_TRANSPORT','请启用酒馆连接管理器并检查请求接口。',role)
  const p=matches[0]
  if(svc.validateProfile){
    let map
    try{map=svc.validateProfile(p)}catch{}
    if(map?.selected!=='openai'||!map.source||map.source!==mappedSource(p.api))
      throw routeError('ROUTE_UNSUPPORTED_SOURCE','请改用酒馆支持的聊天补全插头。',role)
  }
  return p
}

// 仅传递 TT 聊天补全预设中有对应请求字段的标量。绝不把整份预设、附加请求体或命令拼进工具请求。
function agentParameters(ctx,p){
  if(!p.preset)return {}
  let preset
  try{preset=ctx.getPresetManager?.('openai')?.getCompletionPresetByName?.(p.preset)}catch{}
  if(!preset||typeof preset!=='object')
    throw routeError('ROUTE_PRESET_MISSING','Agent 插头的聊天补全预设不可读。请在酒馆重新保存插头。','agent')
  const args={}
  if(typeof preset.show_thoughts==='boolean')args.include_reasoning=preset.show_thoughts
  const effort=preset.reasoning_effort
  if(typeof effort==='string'&&effort&&effort!=='auto')args.reasoning_effort=effort
  for(const [source,key] of [['temp_openai','temperature'],['top_p_openai','top_p'],
      ['freq_pen_openai','frequency_penalty'],['pres_pen_openai','presence_penalty']]){
    // getCompletionPresetByName 返回保存格式，部分宿主适配器已将其转换为界面字段。
    const v=preset[key]??preset[source]
    if((typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(Number(v)))args[key]=Number(v)
  }
  return args
}

export function agentProfile(ctx,id){
  const p=savedProfile(ctx,id)
  return {...p,[inherited]:agentParameters(ctx,p)}
}

export function validateProfileRoute(profile,{role='agent'}={}){
  const fail=(code,msg)=>{throw routeError(code,msg,role)}
  if(!profile?.id)fail('ROUTE_NOT_SELECTED','请选择已保存的酒馆插头。')
  if((profile.mode??'cc')!=='cc')fail('ROUTE_INVALID_MODE','请改用聊天补全插头。')
  const source=mappedSource(profile.api)
  if(!KNOWN_SOURCES.has(source))fail('ROUTE_UNSUPPORTED_SOURCE','此来源尚不能核对路由，请选择其他聊天补全插头。')
  const model=profile.model
  if(typeof model!=='string'||!model.trim())fail('ROUTE_MISSING_MODEL','请在酒馆插头中保存模型名。')
  const url=profile['api-url']??'',secretId=profile['secret-id']
  if(source==='custom'){
    let endpoint
    try{endpoint=new URL(url)}catch{}
    if(!endpoint||!['https:','http:'].includes(endpoint.protocol)||endpoint.username||endpoint.password)
      fail('ROUTE_MISSING_URL','自定义插头缺少有效服务地址，请在酒馆核对。')
  }
  if(typeof secretId!=='string'||!secretId.trim()||secretId!==secretId.trim())
    fail('ROUTE_MISSING_SECRET_ID','插头未绑定独立密钥，请在酒馆选好密钥后更新插头。')
  // TT 2.5.1 内置的直连预设名为 None，地址和口令均为空。
  if(profile.proxy&&profile.proxy!=='None')fail('ROUTE_PROXY','无法核对代理接收方，请在酒馆使用直连插头。')
  const parameters=Object.freeze(profile[inherited]??{})
  const fingerprint=JSON.stringify([profile.id,profile.api,url,model,secretId,profile.preset,
    profile['custom-api-format'],profile['prompt-post-processing'],profile['reasoning-template'],
    profile['regex-preset'],profile['stop-strings'],profile['start-reply-with'],parameters])
  return {profileId:profile.id,source,url,model,secretId,verified:VERIFIED_SOURCES.has(source),fingerprint,parameters}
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
  const m=ctx.extensionSettings.connectionManager,o=ctx.chatCompletionSettings
  const fail=(code,message)=>{throw routeError(code,message,'story')}
  if(ctx.onlineStatus==='no_connection')fail('ROUTE_OFFLINE','酒馆未连接，请连接已选正文插头。')
  if(m.selectedProfile!==id||m.selectedItem&&m.selectedItem.id!==id||
      ctx.mainApi!=='openai'||o?.chat_completion_source!==route.source)
    fail('ROUTE_STORY_INACTIVE','请在酒馆连接管理器切换到所选正文插头，再回来刷新。')
  let model,preset
  try{
    model=ctx.getChatCompletionModel?ctx.getChatCompletionModel(o):o[(route.source==='makersuite'?'google':route.source)+'_model']
    preset=ctx.getPresetManager?.('openai')?.getSelectedPresetName?.()
  }catch{fail('ROUTE_STORY_UNREADABLE','无法核对当前正文模型或预设，请在酒馆重新选择插头。')}
  if(model!==route.model||route.source==='custom'&&(o.custom_url!==route.url||
      p['custom-api-format']&&p['custom-api-format']!==o.custom_api_format)||
      o.secret_id&&o.secret_id!==route.secretId)
    fail('ROUTE_STORY_MISMATCH','当前正文模型、端点或认证与插头不一致，请在酒馆重新应用或更新插头。')
  if(p.preset&&p.preset!==preset)fail('ROUTE_PRESET_MISMATCH','正文预设与插头不一致，请在酒馆重新选择或更新插头。')
  if(o.reverse_proxy||extraParameters(o.additional_parameters_by_source?.[route.source]))
    fail('ROUTE_OVERRIDE','正文使用代理或附加请求参数，无法核实路由。请使用直连插头并检查附加参数。')
  route.format=o.custom_api_format
  route.fingerprint=JSON.stringify([route.fingerprint,preset,o.custom_api_format,o.show_thoughts,o.reasoning_effort,
    o.temp_openai,o.top_p_openai,o.freq_pen_openai,o.pres_pen_openai,o.openai_max_tokens,o.prompt_order,o.prompts])
  return route
}

// 原生 Generate 默认可能不带 secret_id。只给这次已核对的请求绑定所选插头的引用。
export function bindStoryPayload(payload,route){
  if(payload.chat_completion_source!==route.source||payload.model!==route.model||
      route.source==='custom'&&(payload.custom_url!==route.url||route.format&&route.format!==payload.custom_api_format)||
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
