// 方案 D 薄传输与路由安全层（零明文密钥、强制双 custom secret-id 隔离、按源适配关思考、严格 Abort 识别）
// 严格落实《方案CD评审.md》第 2、3 节全部硬红线：
//   1. 多 custom 连接缺 secret-id 连 status 都不允许发，彻底封堵静默回退主连接密钥；
//   2. 对 deepseek / custom-deepseek-flash 优先走 TT 原生 include_reasoning: false，禁止任意 YAML 覆盖消息与路由；
//   3. 按 signal.aborted（而非外层异常名）与 routeFingerprint 判断取消或中途配置变更；
//   4. 绝不仅凭 HTTP 200 / finish_reason=stop 判成功，统一返回结构化回合包交由工具循环做协议边界判定。

export class TransportError extends Error {
  constructor(code, message, detail = null) {
    super(message)
    this.name = 'TransportError'
    this.code = code
    this.detail = detail
  }
}

const VERIFIED_SOURCES = new Set(['deepseek', 'custom'])
const KNOWN_SOURCES = new Set(['deepseek', 'custom', 'openrouter', 'openai'])
const FORBIDDEN_OVERRIDE_KEYS = new Set([
  'messages',
  'model',
  'chat_completion_source',
  'custom_url',
  'reverse_proxy',
  'secret_id',
  'custom_include_body'
])

/**
 * 校验并提取连接 Profile 的不可变路由快照。
 * 若 custom 连接缺少非空 secret-id，立即抛出 ROUTE_MISSING_SECRET_ID（连 status 都不允许发）。
 */
export function validateProfileRoute(profile, { allowUnverifiedSource = false } = {}) {
  if (!profile || typeof profile !== 'object' || !profile.id) {
    throw new TransportError('ROUTE_NOT_SELECTED', '尚未选择有效的规划/结算模型连接 Profile。')
  }
  const mode = String(profile.mode || 'cc')
  if (mode !== 'cc') {
    throw new TransportError('ROUTE_INVALID_MODE', `连接「${profile.name || profile.id}」不是聊天补全（cc）连接，无法调用工具循环。`)
  }
  const source = String(profile.api || '').trim().toLowerCase()
  if (!source || !KNOWN_SOURCES.has(source)) {
    throw new TransportError('ROUTE_UNSUPPORTED_SOURCE', `连接「${profile.name || profile.id}」的源类型「${source || '(空)'}」未受首版支持。`)
  }
  if (!allowUnverifiedSource && !VERIFIED_SOURCES.has(source)) {
    throw new TransportError(
      'ROUTE_UNVERIFIED_SOURCE',
      `连接源「${source}」尚未通过首版实测验收（当前仅默认放行 deepseek 与带 secret-id 的 custom 连接）。`
    )
  }

  const model = String(profile.model || '').trim()
  if (!model) {
    throw new TransportError('ROUTE_MISSING_MODEL', `连接「${profile.name || profile.id}」未指定模型名。`)
  }

  const url = String(profile['api-url'] || '').trim()
  const secretId = String(profile['secret-id'] || '').trim()

  // 红线 1：custom 连接必须绑定非空 secret-id，否则 TT 2.5.1 会静默回退到当前主连接密钥！
  if (source === 'custom') {
    if (!url) {
      throw new TransportError('ROUTE_MISSING_URL', `custom 连接「${profile.name || profile.id}」缺少端点 URL。`)
    }
    if (!secretId) {
      throw new TransportError(
        'ROUTE_MISSING_SECRET_ID',
        `custom 连接「${profile.name || profile.id}」缺少 secret-id！为防止 TT 静默回退并错发主连接密钥，已拒绝发出任何请求（含状态检查）。`
      )
    }
  }

  const fingerprint = `${profile.id}|${source}|${url}|${model}|${secretId}`
  return {
    profileId: profile.id,
    name: profile.name || profile.id,
    source,
    url,
    model,
    secretId,
    verified: VERIFIED_SOURCES.has(source),
    fingerprint
  }
}

/**
 * 评估连接 Profile 的安全等级（供设置面板实时展示绿/黄/红状态徽标，不发任何网络请求）。
 */
export function inspectProfileBadge(profile) {
  try {
    const r = validateProfileRoute(profile, { allowUnverifiedSource: false })
    return { level: 'ok', text: `已验证 (${r.source} · ${r.model})`, route: r }
  } catch (e) {
    if (e instanceof TransportError && e.code === 'ROUTE_UNVERIFIED_SOURCE') {
      try {
        const r2 = validateProfileRoute(profile, { allowUnverifiedSource: true })
        return { level: 'warn', text: `未验收源 (${r2.source})：需谨慎验证`, route: r2 }
      } catch {}
    }
    return { level: 'err', text: e.message || '连接不可用', code: e.code || 'INVALID' }
  }
}

/**
 * 按实测 3 源 × 9 组抓包结论生成最小、安全的推理控制覆写参数：
 *   - deepseek 源或 custom 下的 deepseek 模型：使用 TT 2.5.1 原生 include_reasoning: false（生成 thinking.type="disabled" 且不破坏前置参数转换）
 *   - 其他未知兼容端点：默认不塞私有厂商字段，避免严格网关 400
 *   - 显式禁止覆写 messages / model / custom_url / secret_id / custom_include_body
 */
export function buildSafeToolOverrideArgs(route, { tools, toolChoice = 'auto', disableThinking = true, openRouterDisableReasoning = false } = {}) {
  const args = {
    tools,
    tool_choice: toolChoice
  }
  if (disableThinking) {
    if (route.source === 'deepseek') {
      args.include_reasoning = false
    } else if (route.source === 'custom' && /deepseek/i.test(route.model)) {
      args.include_reasoning = false
    } else if (route.source === 'openrouter' && openRouterDisableReasoning) {
      args.reasoning_effort = 'none'
    }
  }
  for (const k of Object.keys(args)) {
    if (FORBIDDEN_OVERRIDE_KEYS.has(k)) {
      throw new TransportError('FORBIDDEN_OVERRIDE_KEY', `禁止覆写受保护路由字段：${k}`)
    }
  }
  return args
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
  disableThinking = true,
  hostSendRequest
}) {
  if (signal?.aborted) throw new TransportError('ABORTED', '请求发出前已取消')
  if (typeof hostSendRequest !== 'function') {
    throw new TransportError('NO_HOST_TRANSPORT', '宿主缺少 ConnectionManagerRequestService.sendRequest 接口')
  }

  // 发包前复核实时 Profile 路由是否被用户修改
  if (typeof getLiveProfile === 'function') {
    const live = getLiveProfile(route.profileId)
    const liveRoute = validateProfileRoute(live, { allowUnverifiedSource: !route.verified })
    if (liveRoute.fingerprint !== route.fingerprint) {
      throw new TransportError('ROUTE_CHANGED', '运行期间模型连接配置发生变化，已立即中止本次请求以防错发凭据。')
    }
  }

  const overrideArgs = buildSafeToolOverrideArgs(route, { tools, toolChoice, disableThinking })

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
    if (signal?.aborted) throw new TransportError('ABORTED', '规划/结算请求已被取消', { cause: err })
    if (timedOut || timerController.signal.aborted) {
      throw new TransportError('TIMEOUT', `单次模型请求超时（>${timeoutMs}ms）`, { cause: err })
    }
    if (isAbortFailure(err,signal)) throw new TransportError('ABORTED','宿主已取消规划或结算请求',{cause:err})
    throw new TransportError('HTTP_OR_PROVIDER_ERROR', `模型请求失败：${err?.message || String(err)}`, { cause: err })
  } finally {
    clearTimeout(timer)
  }

  // 返回后再次复核是否已取消或配置已变
  if (signal?.aborted) throw new TransportError('ABORTED', '请求返回时本轮已取消，丢弃回包')
  if (timedOut || Date.now()-t0>timeoutMs) throw new TransportError('TIMEOUT', '宿主请求超时，已丢弃迟到的回包')
  if (typeof getLiveProfile === 'function') {
    const live = getLiveProfile(route.profileId)
    const liveRoute = validateProfileRoute(live, { allowUnverifiedSource: !route.verified })
    if (liveRoute.fingerprint !== route.fingerprint) {
      throw new TransportError('ROUTE_CHANGED', '请求期间连接配置被修改，已丢弃回包')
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
