import {createTurnProgress,pendingKey,phaseNote,settlementIssue,settlementNote} from './turn-progress.mjs'
import {proseVisibility} from './prose-visibility.mjs'
// 方案 D 薄 TT 2.5.1 宿主适配器（隔离 TT API 与业务逻辑，零侵入非目标角色卡/群聊/斜杠命令）
// 核心机制：
//   1. 独占运行代次锁（TurnCoordinator）：停发/切聊天/换候选/超时先撤销提交权，再发 Abort；旧 finally 只释放自己的锁；
//   2. 显式单人绑定卡：未绑定卡、群聊、斜杠命令 100% 零接管；绝不修改全局 Agent 模式开关；
//   3. 正文前/后严格安检：校验 Generate('normal') 无第三方工具泄露、简报仅注入一次、末尾含唯一 <story_end/>；
//   4. 非破坏性 atomicCommit：保留 variables[swipe] 无关字段，按 commitVersion 写后回读并幂等同步记忆；
//   5. 支持重载恢复与「仅重试结算」（直接读取本地持久化草稿复用 stagedSave 与 battleReceipt，绝不重演战斗）。

import { agentProfile, sendAgentRequest, storyRoute, bindStoryPayload, validateProfileRoute, TransportError } from './transport.mjs'
import '../ui/item-icons.mjs'
import '../ui/private-profile.js'
import { assertRelicTransition } from './relic-transition.mjs'
import { initPrivateProfile } from '../lib/npc/registry.mjs'
import { recentPayments,asksPayment } from './turn-answers.mjs'
import { 最近展示, 展示卡, 绑定展示 } from '../lib/inventory/panels.mjs'
import { 遗留卡, 绑定遗留, 刷新遗留 } from '../lib/inventory/loot-panel.mjs'
import {reviseControls} from './control-data.mjs'
import { planTurn } from './plan-input.mjs'
import { 标准 as stableJson } from '../lib/inventory/generate.mjs'
import { runPlanDToolLoop, flashEstimate } from './tool-loop.mjs'
import {
  PLAN_D_PLANNER_ACTIONS,
  PLAN_D_SETTLEMENT_TOOLS,
  PLAN_D_SETTLEMENT_PROMPT,
  DEFAULT_SLICE_SCENE, RULES_VERSION,
  readBoundedStory
} from './slice-session.mjs'
import { atomicCommit, parseInlineProfiles, hashText } from '../lib/settlement/mvu-commit.mjs'
import { readMemoryBranch } from '../lib/memory/branch.mjs'
import { createChronicleWorker } from './chronicle.mjs'
import { 已故, 本世终止提示 } from './reincarnation.mjs'
import { entryRelease } from './entry-template.mjs'
import { canStartOpening } from './entrance.mjs'
import { openingMessage, stateHash } from './opening-state.mjs'
import { inlineCheck, formatChecks } from './inline-check.mjs'
import { panelViewport } from './panel-viewport.mjs'
import { eventSlots, presentation, silent, pointNotice, offerSelector, refreshOffers } from '../ui/prose/present.mjs'
import { closingBills } from '../ui/prose/volume.mjs'
import { paintGrowthPortraits } from '../ui/prose/growth-portraits.mjs'
import { recentReplies, clearHistoryCache, peekStat, readStat, prepareHistory, BUDGET, MAX_BYTES, HISTORY_LIMIT } from './history.mjs'
import { verifyRelicHistory } from './relic-history.mjs'
import { createChatOwner } from './chat-owner.mjs'
import { operationId, parentBasis, checkBasis, draftHash, checkDraft, sameReceipt } from './turn-target.mjs'
import { bindNativeTurns } from './native-turn.mjs'

import { planFolioDelete, projectLegacyDeletion } from './folio-delete.mjs'
import { changeInstance } from './folio-edit.mjs'
import { classifyStat, decodeStat } from './save-codec.mjs'
import { makeBinding, bindSnapshot, checkSnapshot, assertParent, assertBinding, checkLineage,
  effectiveRef, recordChange, recordFolioDelete, contentReference } from './snapshot.mjs'
import { createBackupController } from './backup.mjs'
import { engineFor } from './release-context.mjs'
import { pointChoices } from './restore-point.mjs'

export const SETTINGS_KEY = 'cultivationRemakePlanD'

export function ensureExtensionSettings(ctx) {
  ctx.extensionSettings ??= {}
  const cfg=ctx.extensionSettings[SETTINGS_KEY]??={
    profileId:'',storyProfileId:'',boundCharacters:{},allowNsfw:true,autoChapters:true
  }
  // 仅旧版首次迁移可接续原本就在使用的正文插头。未配置、已清空或无法核实都不猜。
  if(!Object.hasOwn(cfg,'storyProfileId')){
    cfg.storyProfileId=''
    const id=ctx.extensionSettings.connectionManager?.selectedProfile
    if(cfg.profileId&&id)try{cfg.storyProfileId=storyRoute(ctx,id).profileId}catch{}
  }
  return cfg
}

export function getCharacterKey(ctx) {
  if (ctx.groupId) return null // 首版明确不支持群聊
  const ch = ctx.characters?.[ctx.characterId]
  if (!ch) return null
  return String(ch.avatar || ch.name || '')
}

export function isBoundSingleChat(ctx) {
  if (ctx.groupId) return false
  const key = getCharacterKey(ctx)
  if (!key) return false
  const cfg = ensureExtensionSettings(ctx)
  if (Object.hasOwn(cfg.boundCharacters ?? {},key)) return cfg.boundCharacters[key] === true
  const ch = ctx.characters?.[ctx.characterId]
  return Boolean(ch?.data?.extensions?.cultivation_remake_bound)
}

export function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

// 只取上一楼当前选中的、已核验的正文。原文已在聊天中，不复制进 MVU。
export function previousCommittedProse(msg) {
  if (!msg || msg.is_user || msg.is_system || typeof msg.mes !== 'string') return ''
  const swipe = msg.swipe_id ?? 0
  const meta = msg.variables?.[swipe]?.remake_meta
  if (!meta?.commitVersion || meta.swipe !== swipe || meta.textHash !== hashText(msg.mes)) return ''
  return msg.mes
}

function timeCard(panel) {
  const d = panel.data
  if (panel.type === 'noncombat') {
    const card = inlineCheck(d, escapeHtml)
    if (card) return card
  }
  const changes=d.变化||[]
  const detail=[d.天气,d.经过时间&&'经过 '+d.经过时间,
    ...(['breakthrough','cultivation','medicine','dual'].includes(panel.type)?changes.map(pointNotice):changes)].filter(Boolean)
  return '<aside class="remake-time-panel"><strong>'+ (d.标题?escapeHtml(d.标题)+' · ':panel.type==='cultivation'?'打坐结算 · ':'')
    +escapeHtml(d.时间)+'</strong><div>'+escapeHtml(d.地点)+'</div>'
    +(detail.length ? '<small>'+escapeHtml(detail.join(' ｜ '))+'</small>' : '')+'</aside>'
}

function reincarnationCard({data}) {
  const {姓名,年龄,境界,死因,时间,地点}=data
  return '<aside class="remake-reincarnation" aria-label="轮回 · 此世已终">'+
    '<div class="remake-cycle-mark" aria-hidden="true"></div>'+
    '<div class="remake-cycle-title">轮回</div>'+
    '<div class="remake-cycle-ending">此世已终</div>'+
    '<div class="remake-cycle-life">'+[姓名,境界,String(年龄)+' 岁',死因].map(escapeHtml).join(' · ')+'</div>'+
    '<div class="remake-cycle-place">'+[时间,地点].filter(Boolean).map(x=>'<span>'+escapeHtml(x)+'</span>').join('')+'</div>'+
    '<div class="remake-cycle-note">轮回尚未开放</div></aside>'
}

function cutawayPanel({cards}) {
  const date=t=>escapeHtml(t.年+'年'+t.月+'月'+t.日+'日'+t.时辰)
  return '<details class="remake-time-panel remake-cutaways"><summary>别处近况 · '+
    cards.map(c=>escapeHtml(c.label)).join('、')+'</summary><small>读者视角 · 主角未必知情</small>'+
    cards.map(c=>'<section><strong>'+escapeHtml(c.label)+'</strong> <small>'+date(c.from)+' 至 '+date(c.until)+
      '</small><div>'+escapeHtml(c.text)+'</div></section>').join('')+'</details>'
}

function rumorCard({title,origin,kind,scope,text,published}) {
  return '<details class="remake-time-panel remake-rumor"><summary>坊间传闻 · '+escapeHtml(origin)+' · '+escapeHtml(title)+'</summary>'+
    '<small>'+escapeHtml(published.年+'年'+published.月+'月'+published.日+'日 · '+scope+' · '+kind)+'</small>'+
    '<div>'+escapeHtml(text)+'</div><small>消息未经证实，主角尚未听闻。</small></details>'
}

function characterCard({data,continued,grade,kind,history}) {
  const heading=kind==='promotion'?'档案补录':kind==='return'?'重逢':continued?'结识':'初见'
  const fields=values=>Object.entries(values ?? {}).filter(([key,value])=>key!=='称呼' && value)
    .map(([key,value])=>'<div><b>'+escapeHtml(key)+'</b><span>'+escapeHtml(value)+'</span></div>').join('')
  const old=fields(history)
  return '<details class="remake-time-panel remake-character" data-grade="'+escapeHtml(grade)+'"'+(kind==='return'?'':' open')+'>'+
    '<summary>'+heading+' · '+escapeHtml(data.称呼)+(grade?'<strong>'+escapeHtml(grade)+'</strong>':'')+'</summary>'+
    fields(data)+(old?'<details><summary>此前已知</summary>'+old+'</details>':'')+'</details>'
}

// 只记住已绘制的 DOM，不复制存档。TT 替换节点后旧记录随节点释放。
const renderedPanels=new WeakMap()

// 只交给图鉴当前快照中已经公开的字段。首次显示和更新拾取数量走同一入口。
const itemIcon=def=>RemakeIcons.icon(def,{size:34})

// 本楼候选的快照是唯一显示来源。漏标时补到末尾，不重放工具。
export function renderProseWithBattlePanels(mesEl, cleanProse, charName, index, panels, messageFormatting, portrait) {
  if (!mesEl) return false
  const tokenMap = new Map()
  const events=eventSlots(mesEl,portrait)
  let pre = String(cleanProse || '')
  // 只从本次格式化副本移除静默标记。不能让它们挤掉楼首、进入漏标补卡或改变后续编号。
  pre = pre.replace(/<panel\s+id=["']([^"']+)["']\s*\/?>/gi,(tag,id)=>
    /^\d+$/.test(id) && panels?.[id] && !silent(panels[id]) ? tag : '')
  const first = pre.trimStart().match(/^<panel\s+id=["'](\d+)["']\s*\/?>/i)?.[1]
  const firstPanel=panels?.[first]
  const opening = panels?.start && !(firstPanel?.type==='scene'&&!firstPanel.data?.标题)
    ? events.place('start',panels.start,timeCard(panels.start)) : ''
  const bills=mesEl.ownerDocument?.createElement?closingBills(pre,panels||{}):[]
  const receipts=bills.map(id=>panels[id])
  const missing = []
  for (const [pid, p] of Object.entries(panels || {})) {
    if (!/^\d+$/.test(pid)||silent(p)) continue
    let marker = 'REMAKEPANEL'+pid+'SLOT'
    while (pre.includes(marker)) marker += 'X'
    const re = new RegExp(`<panel\\s+id=["']${pid}["']\\s*\\/?>`, 'gi')
    if(bills.includes(pid)){pre=pre.replace(re,'');continue}
    const fallback = p.type==='character' ? characterCard(p) : p.type==='items' ? 展示卡(p,itemIcon) : ['scene','cultivation','breakthrough','medicine','dual','transfer','retraining','physique','noncombat','field_use','study','learning','quest'].includes(p.type) ? timeCard(p) : [
        `<details class="remake-battle-panel" open>`,
        `<summary>⚔ ${escapeHtml(p.title)} ｜ ${escapeHtml(p.summary)}</summary>`,
        `<pre>${escapeHtml((p.rounds || []).join('\n\n'))}</pre>`,
        `</details>`
      ].join('')
    // 战场遗留始终跟在战报后，切换战果、逐轮或原文不重置已勾选的物品。
    const html=events.place(presentation(p),p,fallback)+
      (p.type==='noncombat'&&p.sighting?.record?events.place('encounter',p,''):'')+
      (p.loot?events.place('spoils',p.loot,遗留卡(p.loot,undefined,false,itemIcon)):'')
    if (!re.test(pre)) { missing.push(html); continue }
    let placed=false
    pre = pre.replace(re,()=>{ if (placed) return ''; placed=true; return `\n${marker}\n` })
    tokenMap.set(marker,html)
  }
  let html = typeof messageFormatting === 'function'
    ? messageFormatting(pre, charName, false, false, index)
    : escapeHtml(pre).replace(/\n/g, '<br>')
  for (const [marker, cardHtml] of tokenMap.entries()) {
    if (html.includes(marker)) html = html.replace(marker, () => cardHtml)
    else missing.push(cardHtml)
  }
  const status=mesEl.querySelector?.(':scope > .remake-floor-status')
  const closing=receipts.map(timeCard).join('')+(panels?.end ? timeCard(panels.end) : '') +
    (panels?.cutaways?.cards?.length ? cutawayPanel(panels.cutaways) : '') +
    (panels?.rumor ? rumorCard(panels.rumor) : '') +
    (panels?.reincarnation ? reincarnationCard(panels.reincarnation) : '')
  mesEl.innerHTML=opening+html+missing.join('')+(closing?events.place('book',{...panels,receipts},closing):'')
  events.mount()
  if(status)mesEl.append(status)
  绑定展示(mesEl,panels,()=>document.querySelector('#send_textarea'))
  绑定遗留(mesEl,panels,()=>document.querySelector('#send_textarea'))
  if (mesEl.firstChild) renderedPanels.set(mesEl,{panels,first:mesEl.firstChild})
  return Boolean(opening || tokenMap.size || missing.length || closing)
}

const interactiveCards='[data-loot-id],'+offerSelector
function 更新战场(chat,root=document) {
  if (!root.querySelector?.(interactiveCards)) return
  const msg=chat.findLast(m=>m?.variables?.[m.swipe_id??0]?.remake_meta?.commitVersion)
  const slot=msg?.variables?.[msg.swipe_id??0]
  const save=peekStat(slot)
  const input=()=>document.querySelector('#send_textarea')
  function update(stat){
    const recent=stat?最近展示(chat):[]
    刷新遗留(root,recent,stat,input,itemIcon)
    refreshOffers(root,recent,stat,chat)
  }
  if(!save && slot?.remake_gzip){
    update(null)
    readStat(slot).then(stat=>{
      if(root.isConnected!==false && chat.at(-1)===msg && msg.variables[msg.swipe_id??0]===slot)
        update(stat)
    }).catch(()=>{}) // 损坏时维持只读，继续行动时提示。
    return
  }
  update(save)
}

/**
 * 独占回合锁与运行代次管理器：
 *   - 取消时先撤销提交权限（revoked = true），再触发 AbortController.abort()；
 *   - finally 只在 gen === activeGen 时释放锁，避免旧请求释放新请求的锁。
 */
export function createTurnCoordinator() {
  let activeGen = 0
  let locked = false
  let activeController = null
  let activeRevoked = false

  return {
    isRunning: () => locked,
    acquire() {
      if (locked) {
        throw new TransportError('CONCURRENT_TURN', '已有本格行动回合正在运行，请等待完成或先点击停止。')
      }
      locked = true
      activeGen++
      activeRevoked = false
      const myGen = activeGen
      const controller = new AbortController()
      activeController = controller
      return {
        gen: myGen,
        signal: controller.signal,
        assertActive() {
          if (myGen !== activeGen || activeRevoked || controller.signal.aborted) {
            throw new TransportError('ABORTED', '本轮提交权限已撤销或已被取消。')
          }
        },
        revokeAndAbort(reason = '用户或系统取消') {
          if (myGen === activeGen) {
            activeRevoked = true
            if (!controller.signal.aborted) controller.abort(new TransportError('ABORTED', reason))
          }
        },
        release() {
          if (myGen === activeGen) {
            locked = false
            activeController = null
          }
        }
      }
    },
    cancelActive(reason = '用户主动停止') {
      if (!locked) return false
      activeRevoked = true
      if (activeController && !activeController.signal.aborted) {
        activeController.abort(new TransportError('ABORTED', reason))
      }
      return true
    }
  }
}

/**
 * 构造针对当前 TT 聊天的原子提交 Store 适配器（非破坏性合并 variables[swipe]，保留无关第三方字段）。
 */
function createChatStoreAdapter({ st, ctx, chatId, floor, playerInput, recoveryStore, operationId, binding }) {
  return {
    readTargetMeta() {
      const liveChatId = ctx.getCurrentChatId?.() || ''
      const msg = st.chat?.[floor]
      if (!msg || msg.is_user || msg.is_system) {
        return { chatId: liveChatId, floor: -1, swipe: -1, textHash: '' }
      }
      const liveSwipe = msg.swipe_id ?? 0
      const clean = parseInlineProfiles(msg.mes).cleanProse
      return { chatId: liveChatId, floor, swipe: liveSwipe, textHash: hashText(clean) }
    },
    readVariable(fl, sw) {
      const msg = st.chat?.[fl]
      return msg?.variables?.[sw] ?? null
    },
    writeVariable(fl, sw, mergedVariable) {
      const msg = st.chat?.[fl]
      if (!msg) throw new Error('目标楼层不存在')
      msg.variables ??= []
      delete mergedVariable.remake_pending
      delete mergedVariable.remake_operation
      delete mergedVariable.remake_candidate
      delete mergedVariable.remake_expired
      delete mergedVariable.remake_gzip
      mergedVariable.remake_meta.inputHash=hashText(playerInput)
      mergedVariable.remake_meta.statHash=stateHash(mergedVariable)
      bindSnapshot(mergedVariable.remake_meta,binding,operationId)
      msg.variables[sw] = mergedVariable
    },
    hasMemoryCommit(commitVersion) {
      return recoveryStore.hasMemoryCommit(chatId, commitVersion)
    },
    commitMemoryDelta(_fl, _sw, delta, commitVersion) {
      recoveryStore.recordMemoryCommit(chatId, commitVersion, delta)
    }
  }
}

const getCtx = () => SillyTavern.getContext()
// 不用主角昵称识别账号。只使用宿主实际提供的范围，缺少 handle 时限于本地来源。
export const recoveryIdentity=ctx=>hashText(JSON.stringify([ctx.userHandle??ctx.currentUser?.handle??null,
  getCharacterKey(ctx),ctx.getCurrentChatId?.(),ctx.chatMetadata?.integrity??null]))

const identity=recoveryIdentity

// 只有宿主重新读出的楼层能消除断线造成的歧义。本页原对象包含提交前写入的临时值。
const unconfirmed=new WeakMap()
function awaiting(msg,draft) {
  return unconfirmed.get(msg)?.has(draft.operationId)===true
}
const localCandidate=new WeakSet()

function keepDraft(lock,draft,expectedHash) {
  const {recoveryHash,...body}=draft
  const sealed={...body,recoveryHash:draftHash(body)}
  // 传输期间其他上下文可能清理、改号或替换了记录。不得覆盖它，保留本页可导出的结果。
  let unchanged=true
  if (expectedHash) {
    const current=lock.store.loadDraft(draft.chatId,draft.targetFloor,draft.targetSwipe)
    const {recoveryHash:actual,...saved}=current??{}
    unchanged=actual===expectedHash && draftHash(saved)===expectedHash
  }
  const result=unchanged && lock.store.saveDraft(draft.chatId,sealed)
  if (!result?.ok) {
    lock.protect(sealed)
    throw new TransportError('RECOVERY_CONFLICT','恢复记录有冲突。请先导出本页草稿，不要刷新。')
  }
  return {...result,recoveryHash:sealed.recoveryHash}
}

function matchesInput(msg,input) {
  return msg?.is_user === true && !msg.is_system && msg.mes === input
}

// 新开局才允许生成默认资产。已提交的动态字段缺失时不能用初值覆盖。
function validState(slot,s=slot?.stat_data) {
  const p=s?.人物?.[s.玩家名??'沈青舟'], meta=slot?.remake_meta
  return !!(s?.时间 && s.地点?.节点 && s.物品库 && s.功法库 && p?.修炼进度 && p.寿元 &&
    p.资源池 && p.持有?.物品 && p.持有.装备 && Number.isFinite(p.持有.灵石) &&
    (!meta?.statHash || stateHash({...slot,stat_data:s})===meta.statHash))
}

// 首楼只承载卷名和初始状态，完整设定作为玩家消息。两楼一起保存，回读无误后才触发第一回合。
export async function startOpening({st,getStaticData,choices,source,context=getCtx,canWrite=()=>true}) {
  const card=identity(context()), initial=st.chat[0], greetingText=initial?.mes
  const active=()=>{
    const ctx=context()
    return source && canWrite(source) && identity(ctx)===card && isBoundSingleChat(ctx) &&
      ctx.getCurrentChatId?.()===source && !st.isGenerating?.()
  }
  const check=()=>{
    if (!active()) throw Error('原聊天或绑定已改变，或酒馆正在生成。请返回原聊天再开局。')
    if (st.chat[0]!==initial || initial?.mes!==greetingText || !canStartOpening(context(),st.chat)) throw Error('当前聊天已有进度，不能覆盖。请在尚未开篇的聊天中读取封存。')
  }
  check()
  const snapshot=structuredClone(choices)
  const data=await getStaticData()
  const result=engineFor(data).buildOpening(data,snapshot)
  check()
  await st.flushDebouncedChatSave?.()
  check()
  const ctx=context(),original=st.chat.slice(),greeting=original[0]
  const ref=contentReference(data,RULES_VERSION)
  decodeStat(result.save,null,ref.saveSchema)
  const binding=makeBinding(ref,null,'opening')
  const message=openingMessage(result,st.name2 || ctx.characters[ctx.characterId].name,binding)
  const {mes:title}=message
  const {commitVersion,statHash,bindingHash}=message.variables[0].remake_meta
  message.variables[0]={...greeting?.variables?.[0],...message.variables[0]}
  const input={name:st.name1 || ctx.name1 || '玩家',is_user:true,is_system:false,
    send_date:Date.now(),mes:result.prompt,extra:{}}
  st.replaceChatContents([message,input])
  // 宿主可以复制入参。跟踪实际装入的两楼，保存期间若玩家改动过则不能用旧问候覆盖。
  const [first,sent]=st.chat
  const unchanged=()=>active() && st.chat.length===2 && st.chat[0]===first && st.chat[1]===sent &&
    first.mes===title && matchesInput(sent,result.prompt) &&
    first.variables?.[0]?.remake_meta?.statHash===statHash && validState(first.variables[0])
  try {
    if (await st.saveChatConditional()===false) throw Error('酒馆未保存开局，请重试。')
  } catch (err) {
    if (unchanged()) st.replaceChatContents(original)
    throw err
  }
  if (!unchanged()) throw Error('保存期间聊天已改变，未请求 AI。请回到原聊天检查开局。')
  await st.reloadCurrentChat()
  const slot=st.chat[0]?.variables?.[0]
  checkSnapshot(slot?.remake_meta,RULES_VERSION,ref)
  if (!active() || st.chat.length!==2 || previousCommittedProse(st.chat[0])!==title ||
      !matchesInput(st.chat[1],result.prompt) ||
      slot?.remake_meta?.commitVersion!==commitVersion || slot.remake_meta.bindingHash!==bindingHash || slot.remake_meta.statHash!==statHash || !validState(slot))
    throw Error('保存后未能核对开局，未请求 AI。请检查原聊天。')
  return st.chat[1]
}

async function saveChat(st) {
  if (await st.saveChatConditional() === false)
    throw new TransportError('SAVE_FAILED','聊天未保存成功，已保留草稿，请仅重试结算。')
}

function checkTurnRelic(before,after){
  try{assertRelicTransition(before?.天地灵宝,after?.天地灵宝)}
  catch(e){throw new TransportError('RELIC_TRANSITION',e.message)}
}

// 单轮持有父状态，翻阅其他楼导致缓存淘汰时不影响正在结算的回合。
async function parentState(chat,i){
  const msg=chat[i], slot=msg?.variables?.[msg.swipe_id??0]
  if(slot?.remake_expired)throw new TransportError('HISTORY_EXPIRED','本楼已超出可回退范围。请返回仍有存档的候选或原分支。')
  const source=slot?.remake_gzip
  const held=source?{slot,source,stat:await readStat(slot)}:null
  // 旧版本可能已恢复了异常末楼。在任何模型请求前检查所选父子，不能比较兄弟候选。
  const current=slot?.stat_data??held?.stat
  if(current && slot.remake_meta?.parentCandidateId){
    const row=chat[i-2],prev=row?.variables?.[row.swipe_id??0]
    if(prev?.remake_meta?.candidateId===slot.remake_meta.parentCandidateId && !prev.remake_expired)
      checkTurnRelic(await readStat(prev),current)
  }
  return held
}
function resolveParent(slot,parent){
  return slot?.stat_data ?? (parent && parent.source===slot?.remake_gzip ? parent.stat : peekStat(slot))
}

// 有些宿主组合把上一个候选的整份变量复制到新发言。只在已放行的本轮新回复上处理。
// 先比对父档的位置、修订与完整数据，再换一个槽对象，避免连带修改共享数组或第三方变量。
function detachParentCopy(msg,swipe,prior,basis){
  const slot=msg.variables?.[swipe],meta=slot?.remake_meta
  if(!meta?.candidateId||meta.floor!==basis.floor||meta.swipe!==basis.swipe||
    meta.candidateId!==basis.candidateId||meta.commitVersion!==basis.commitVersion||
    meta.bindingHash!==basis.bindingHash||slot.remake_pending||slot.remake_expired)return
  const parent=prior?.variables?.[basis.swipe]
  if(!parent?.remake_meta||(!parent.stat_data&&!parent.remake_gzip)||
    Object.keys(slot).some(k=>k.startsWith('remake_')&&k!=='remake_meta'&&k!=='remake_gzip'))return
  const snapshot=v=>stableJson([v.remake_meta,v.stat_data,v.remake_gzip])
  if(snapshot(slot)!==snapshot(parent))return
  const variables=Array.isArray(msg.variables)?msg.variables.slice():{...msg.variables}
  const next={...slot}
  delete next.remake_meta
  delete next.stat_data
  delete next.remake_gzip
  variables[swipe]=next
  msg.variables=variables
}

function assertTarget(st,lock,draft,msg,creating=false) {
  lock.assertActive()
  const {chatId,targetFloor:i,targetSwipe:sw,playerInput,cleanProse,baseCommitVersion,memoryParent}=draft
  const prior=st.chat[i-2], prev=prior?.variables?.[prior.swipe_id ?? 0]
  const ctx=getCtx(), slot=msg?.variables?.[sw]
  checkBasis(st.chat,i-2,identity(ctx),draft.basis)
  assertBinding(draft.binding,RULES_VERSION)
  assertParent(draft.binding,prev?.remake_meta)
  const owned=slot?.remake_pending===true && slot.remake_candidate===draft.binding.candidateId && slot.remake_operation===draft.operationId && !slot.remake_meta
  const committed=slot?.remake_meta?.operationId===draft.operationId && slot.remake_meta.candidateId===draft.binding.candidateId && !slot.remake_pending
  if ((creating ? slot?.remake_meta || slot?.remake_pending : !owned && !committed) ||
      !isBoundSingleChat(ctx) || ctx.getCurrentChatId?.()!==chatId || st.chat.length!==i+1 ||
      !msg || st.chat[i]!==msg || msg.is_user || msg.is_system || (msg.swipe_id??0)!==sw ||
      msg.mes!==cleanProse || !matchesInput(st.chat[i-1],playerInput) ||
      (prev?.remake_meta?.commitVersion??null)!==(baseCommitVersion??null) ||
      (baseCommitVersion && !validState(prev,resolveParent(prev,lock.parent))) ||
      readMemoryBranch(st.chat,i-1,{index:false}).key!==memoryParent)
    throw new TransportError('TARGET_CHANGED','本轮输入、目标回复或历史候选已改变，已停止提交。')
  checkLineage(st.chat,i-1,RULES_VERSION,draft.binding)
  lock.lineage?.assertCurrent(st.chat)
  // 正常提交、断线补存和已有回执都经这里。首轮没有父档时也不能直接发放开局能力。
  const previous=baseCommitVersion?resolveParent(prev,lock.parent):null
  if(draft.candidate?.finalSave)checkTurnRelic(previous,draft.candidate.finalSave)
  if(committed&&slot.stat_data)checkTurnRelic(previous,slot.stat_data)
}

/**
 * 创建完整的方案 D 宿主运行控制器（供 UI 按钮与自动化测试共用）。
 */
export function createPlanDController({ st, releases,art,getStaticData=releases?.load, recoveryStore:rootStore, onUiUpdate = null, ownerOptions, checkConnections }) {
  const coordinator = createTurnCoordinator()
  let opening=false
  const bus = st.eventSource
  const events = st.event_types

  // 显示错误不能撤销写入权，也不能把已确认回执误报成一次结算失败。
  const update=onUiUpdate
  onUiUpdate=state=>{
    try { update?.(state) } catch { console.warn('[Remake] 界面未刷新，请重开聊天查看。') }
  }
  const progress=createTurnProgress({st,scope:()=>{
    const ctx=getCtx()
    return isBoundSingleChat(ctx)&&JSON.stringify([identity(ctx),ctx.characterId,
      ctx.characters?.[ctx.characterId]?.data?.extensions?.cultivation_remake_release])
  },update:()=>onUiUpdate(),recoveryStatus,retrySettlement:retrySettlementOnly})
  const storeFor=(ctx=getCtx())=>rootStore?.forScope?.(identity(ctx)) ?? rootStore
  const protectedDrafts=new Map()
  const owner=createChatOwner({...ownerOptions,onChange(){
    if (!owner.canWrite(getCtx().getCurrentChatId?.())) {
      chronicle.cancel()
      coordinator.cancelActive('此页面已失去聊天写入权限')
    }
    onUiUpdate?.()
  }})
  function syncOwner() {
    const ctx=getCtx()
    return owner.select(isBoundSingleChat(ctx) ? ctx.getCurrentChatId?.() : null)
  }
  function writable(id) {
    if (!owner.canWrite(id)) throw new TransportError('READ_ONLY',owner.reason(id))
    if (protectedDrafts.has(identity(getCtx())) || storeFor()?.draftIssue?.(id))
      throw new TransportError('RECOVERY_CONFLICT','浏览器恢复记录不可读或已变动，请先保留草稿并检查存储。')
  }
  function acquire(chatId) {
    writable(chatId)
    const lock=coordinator.acquire(), assert=lock.assertActive
    const scope=identity(getCtx())
    lock.store=storeFor()
    lock.protect=d=>protectedDrafts.set(scope,d)
    lock.assertActive=()=>{
      assert()
      if (scope!==identity(getCtx()))
        throw new TransportError('TARGET_CHANGED','已切换角色或聊天。')
      if (!owner.canWrite(chatId)) throw new TransportError('READ_ONLY',owner.reason(chatId))
      // 结算期间仍核对候选和灵宝。其余修订由 assertTarget 拦截，保留核验成功的待存草稿。
      lock.lineage?.assertCurrent(st.chat,!lock.settling)
    }
    return lock
  }

  const getLiveProfile = (profileId) => {
    const ctx=getCtx()
    if (!isBoundSingleChat(ctx) || profileId!==ensureExtensionSettings(ctx).profileId)
      throw new TransportError('ROUTE_CHANGED','已解绑角色或切换模型连接，本次请求已取消。')
    return agentProfile(ctx,profileId)
  }
  const hostSendRequest = (...args) => sendAgentRequest(getCtx(),...args)

  const chronicle=createChronicleWorker({
    st,getLiveProfile,hostSendRequest,source:()=>identity(getCtx()),
    enabled(chatId,profileId) {
      const ctx=getCtx(), cfg=ensureExtensionSettings(ctx)
      try { checkLineage(st.chat,st.chat.length,RULES_VERSION) } catch { return false }
      return owner.canWrite(chatId) && cfg.autoChapters!==false && cfg.profileId===profileId && isBoundSingleChat(ctx) &&
        (ctx.getCurrentChatId?.() || 'default')===chatId
    },
    report(chatId,entry) {
      if (getCtx().getCurrentChatId?.()===chatId) storeFor().appendDiagnostic(chatId,entry)
      onUiUpdate?.()
    }
  })
  for(const event of [events.CONNECTION_PROFILE_LOADED,events.CONNECTION_PROFILE_UPDATED,events.CONNECTION_PROFILE_DELETED,
    events.MODEL_TARGET_LOADED,events.MODEL_TARGET_UPDATED,events.MODEL_TARGET_DELETED]){
    if(event)bus.on(event,()=>{
      chronicle.cancel()
      coordinator.cancelActive('酒馆插头已切换或修改，请重新核对连接。')
    })
  }
  bus.on(events.MESSAGE_SWIPED,()=>{
    progress.invalidate()
    chronicle.cancel()
    coordinator.cancelActive('切换候选，已撤销本轮提交权')
  })
  bus.on(events.MESSAGE_SWIPED,()=>{ if (isBoundSingleChat(getCtx())) 更新战场(st.chat) })
  // TT 重开已保存的副本也会发一次 CHAT_CHANGED。只认本次重开和同一份聊天，
  // 保留所有权检查及重开后的逐楼核对。其他事件仍会撤销提交权。
  let reloadingCopy
  async function reloadImportedChat(){
    reloadingCopy=identity(getCtx())
    try {await st.reloadCurrentChat()} finally {reloadingCopy=undefined}
  }
  bus.on(events.CHAT_CHANGED, () => {
    progress.invalidate()
    clearHistoryCache()
    chronicle.cancel()
    const ctx=getCtx()
    const sameCopy=reloadingCopy!==undefined && isBoundSingleChat(ctx) && reloadingCopy===identity(ctx)
    reloadingCopy=undefined
    if(!sameCopy)coordinator.cancelActive('切换聊天，已撤销本轮提交权')
    syncOwner()
    onUiUpdate?.()
  })
  bus.on(events.GENERATION_STOPPED, () => {
    // 本地校验拒绝了正文时也会通知酒馆停发，不能反过来把连接错误显示为用户取消。
    if(writerLock?.signal.aborted)return
    if(writerLock)writerLock.hostStopped=true
    progress.cancel()
    coordinator.cancelActive('收到 TT 停止生成事件')
    onUiUpdate?.()
  })

  function floorPanels(mesId) {
    const msg = st.chat?.[mesId]
    if (!msg || msg.is_user || msg.is_system || typeof msg.mes !== 'string') return
    const swipe = msg.swipe_id ?? 0
    const slot = msg.variables?.[swipe]
    const meta = slot?.remake_meta
    const input = st.chat[mesId-1]
    if (!meta?.panels || slot.remake_pending ||
        (meta.swipe != null && meta.swipe !== swipe) ||
        (meta.floor != null && meta.floor !== Number(mesId)) ||
        (meta.inputHash && (!input?.is_user || input.is_system || typeof input.mes!=='string' || hashText(input.mes)!==meta.inputHash)) ||
        (meta.textHash && meta.textHash !== hashText(msg.mes))) return
    return meta.panels
  }

  // 批量载入和虚拟滚动会重新格式化楼层，但不一定触发单楼事件。
  // 挂在 TT 的显示阶段，不把 HTML 写入 mes、候选、存档或模型上下文。
  const area=globalThis.document?.getElementById?.('chat')
  const viewport=panelViewport({st,area,bound:()=>isBoundSingleChat(getCtx()),render:renderFloor,rendered:renderedPanels})
  const visibility=proseVisibility({st,bus,events,
    current:scope=>isBoundSingleChat(getCtx())&&scope.chatId===getCtx().getCurrentChatId?.(),
    canWrite:id=>owner.canWrite(id),
    saveFailed:()=>notify('未公开姓名已遮挡，酒馆未确认保存。请在离开当前聊天前重试保存。')})
  const formatter = getCtx().messageFormatter
  formatter?.addHook?.((html, {messageId, isSystem, isUser, isReasoning}) => {
    if (isSystem || isUser || isReasoning) return html
    // 只投影协议块。流式期间和旧版未结算回复均保留原始消息，核验仍读取完整档案。
    if(isBoundSingleChat(getCtx())&&typeof html==='string'&&/<(?:character_profile|story_end)\b/i.test(html))
      html=html.replace(/<character_profile\b[^>]*>[\s\S]*?(?:<\/character_profile\s*>|$)/gi,'').replace(/<story_end\s*\/?>/gi,'')
    html=visibility.display(html,Number(messageId))
    if (!/<panel\s/i.test(html) || !isBoundSingleChat(getCtx())) return html
    if(viewport && !recentReplies(st.chat).includes(Number(messageId)))return html
    const panels = floorPanels(messageId)
    return panels ? formatChecks(html, panels, escapeHtml) : html
  }, {stage: formatter.stage.AFTER_MARKDOWN})

  // 页面重载或切换候选时按该候选的快照显示时空、打坐与战报面板
  function renderFloor(mesId,element) {
    if (!isBoundSingleChat(getCtx())) return
    const panels = floorPanels(mesId)
    if (!panels || !Object.keys(panels).length) return
    const msg = st.chat[mesId]
    const mesEl = element ?? document.querySelector(`#chat .mes[mesid="${mesId}"] .mes_text`)
    const last=renderedPanels.get(mesEl)
    if (!mesEl || (last?.panels===panels && last.first===mesEl.firstChild)) return
    renderProseWithBattlePanels(mesEl, msg.mes, msg.name || '', mesId, panels, st.messageFormatting, st.chat[0]?.extra?.remakePortrait)
    paintGrowthPortraits(mesEl,msg.variables[msg.swipe_id??0],st.chat[0]?.extra?.remakePortrait,identity(getCtx()))
    if (mesEl?.querySelector?.(interactiveCards)) 更新战场(st.chat,mesEl)
  }
  const changed=viewport?.schedule ?? (i=>renderFloor(i))
  bus.on(events.CHARACTER_MESSAGE_RENDERED,changed)
  bus.on(events.MESSAGE_SWIPED,changed)

  // TT 批量载入、虚拟滚动、尾部撤回都可能跳过逐楼事件。
  // 同一画面只恢复一次，避免把玩家已经展开的判定和物品选择重置。
  let scheduled=false
  function restorePanels() {
    if(viewport)return viewport.schedule()
    if (scheduled || typeof requestAnimationFrame !== 'function') return
    scheduled=true
    requestAnimationFrame(() => {
      scheduled=false
      if (!isBoundSingleChat(getCtx())) return
      for (const row of document.querySelectorAll('#chat .mes[mesid]')) {
        renderFloor(Number(row.getAttribute('mesid')))
      }
    })
  }
  for (const key of ['CHAT_CHANGED','MORE_MESSAGES_LOADED','MESSAGE_DELETED','MESSAGE_SWIPE_DELETED']) {
    if (events[key]) bus.on(events[key],restorePanels)
  }
  // 只有尾部确实被删除才更新其余楼的剩余量，单纯滚动不清空已勾选的战利品。
  if (area && events.MESSAGE_DELETED) bus.on(events.MESSAGE_DELETED,()=>{
    if (isBoundSingleChat(getCtx())) 更新战场(st.chat,area)
  })
  if (area && typeof MutationObserver==='function') new MutationObserver(changes=>{
    if (changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>n.nodeType===1 &&
        (n.matches('.mes,.mes_text') || n.querySelector('.mes_text'))))) restorePanels()
  }).observe(area,{childList:true,subtree:true})
  restorePanels()

  function notify(stageText, extra = {}) {
    onUiUpdate?.({ stageText, running: coordinator.isRunning(), ...extra })
  }

  let ownGeneration,writerLock
  // 最后一道保护。即使宿主没有调用清单拦截器，也不允许绑定卡直接发出无简报的普通正文。
  bus.on(events.CHAT_COMPLETION_SETTINGS_READY,payload=>{
    if(writerLock||!isBoundSingleChat(getCtx())||!['normal','regenerate','swipe','continue'].includes(payload?.type))return
    const stop=getCtx().stopGeneration??st.stopGeneration
    stop?.()
    notify('未确认本轮规划，已停止正文生成。请从本格行动重新发送。',{nativeNotice:true})
  })
  const interceptGeneration=bindNativeTurns({
    st,notify:text=>notify(text,{nativeNotice:true}),ownsGeneration:()=>ownGeneration,bound:()=>isBoundSingleChat(getCtx()),
    canWrite:id=>owner.canWrite(id) && !protectedDrafts.has(identity(getCtx())) && !storeFor()?.draftIssue?.(id),
    chatId:()=>{const ctx=getCtx();return isBoundSingleChat(ctx) && ctx.getCurrentChatId?.()},
    run:(input,native)=>runFullTurn(input,{native}),
    cancel:reason=>{chronicle.cancel();coordinator.cancelActive(reason)},
    dropDrafts:(id,floor,swipe)=>storeFor()?.remapDrafts?.(id,draft=>{
      if (draft.basis && draft.basis.identity!==identity(getCtx())) return draft
      if (swipe===undefined) return draft.targetFloor<floor ? draft : null
      if (draft.targetFloor!==floor || draft.targetSwipe<swipe) return draft
      if (draft.targetSwipe===swipe) return null
      // storySwipe 仍是原判定的种子，只移动酒馆中的写回位置。
      const {recoveryHash,...body}=draft
      if (recoveryHash!==draftHash(body)) throw Error('删候选时草稿校验失败')
      body.targetSwipe--
      return {...body,recoveryHash:draftHash(body)}
    })
  })

  function selectedDraft(chatId, matchText = true) {
    const floor = st.chat.length - 1
    const msg = st.chat[floor]
    if (!msg || msg.is_user || msg.is_system) return null
    const swipe = msg.swipe_id ?? 0
    const draft = storeFor()?.loadDraft(chatId, floor, swipe)
    if (!draft || draft.chatId!==chatId || draft.status==='COMMITTED' ||
        !(draft.candidate || (draft.rawProse && draft.stagedSave)) ||
        draft.targetFloor!==floor || draft.targetSwipe!==swipe ||
        (matchText && (draft.cleanProse!==msg.mes || !matchesInput(st.chat[floor-1],draft.playerInput)))) return null
    return draft
  }

  // 读状态不改变阶段。正文被改过或首次保存后楼层丢失时，仍可取走原草稿。
  function exportable(chatId) {
    const store=storeFor()
    const draft=protectedDrafts.get(identity(getCtx())) ?? selectedDraft(chatId,false) ?? store?.loadDraft?.(chatId) ??
      store?.loadLegacyDraft?.(chatId)
    if (!draft || draft.chatId!==chatId || draft.basis?.identity && draft.basis.identity!==identity(getCtx())) return null
    return draft
  }
  function recoveryStatus() {
    const ctx=getCtx(), id=ctx.getCurrentChatId?.()
    if (!id || !isBoundSingleChat(ctx)) return {readOnly:true,message:'请先打开已保存的单人聊天。'}
    const draft=exportable(id)
    const problem=protectedDrafts.has(identity(getCtx())) || storeFor()?.draftIssue?.(id)
    const reason=owner.reason(id) || (problem?'恢复记录不可读或出现冲突，请保留原件并检查浏览器存储。':'')
    const info={readOnly:!!reason,message:reason,canExport:!!draft}
    if (!draft) {
      const floor=st.chat.length-1,msg=st.chat[floor],swipe=msg?.swipe_id??0
      const slot=msg?.variables?.[swipe],meta=slot?.remake_meta
      if (slot?.remake_pending)
        return {...info,message:reason || '原回复仍待结算，未找到匹配的本地草稿。请检查原浏览器或切回已结算候选。'}
      try {
        checkSnapshot(meta,RULES_VERSION)
        if (meta?.manifestHash) releases?.describe(effectiveRef(meta))
      } catch (err) { return {...info,readOnly:true,message:err.message} }
      if (meta?.statHash && meta.floor===floor && meta.swipe===swipe && floorPanels(floor))
        info.source='楼 '+floor+' · 候选 '+(swipe+1)+' · 修订 '+meta.statHash.slice(0,6)
      return info
    }
    const {targetFloor:i,targetSwipe:s,status,basis}=draft
    const onlyHere=protectedDrafts.has(identity(getCtx())) || storeFor().draftStatus?.(id,i,s)?.memoryOnly
    const source='楼 '+i+' · 候选 '+(s+1)+(basis?.statHash?' · 父修订 '+basis.statHash.slice(0,6):'')
    const match=selectedDraft(id)
    const here=match && match.targetFloor===i && match.targetSwipe===s
    const msg=st.chat[i]
    const slot=msg?.variables?.[s]
    const receipt=slot?.remake_meta?.operationId && slot.remake_meta.operationId===draft.operationId
    const waiting=awaiting(msg,draft)
    let detail=''
    if (!draft.binding) detail='旧版草稿缺少候选或资料依据，仅可导出。'
    else if (!here) detail='草稿与当前楼层或正文不符，请切回原候选。'
    else try {checkDraft(draft,RULES_VERSION);checkBasis(st.chat,i-2,identity(ctx),basis)}
    catch (err) {detail=err.message}
    if(!detail && draft.binding.manifestHash){
      try{releases?.describe(draft.binding)}catch{detail='原发行不可用，请先在版本管理核对。'}
    }
    if (!detail && receipt && (!validState(slot)||!sameReceipt(slot,draft)))
      detail='当前回执与原操作不符，请保留原件并核对存档。'
    if (!detail && !receipt && (!slot?.remake_pending || slot.remake_meta ||
        slot.remake_candidate!==draft.binding.candidateId || slot.remake_operation!==draft.operationId))
      detail='当前候选与原结算操作不符，请核对原聊天。'
    if (!detail && waiting) detail='保存结果待确认，请重新打开原聊天再核对。'
    const interrupted=status==='SETTLING' && !receipt
    const stage=receipt && !waiting && !draft.candidate ? '检测到同一操作的回执，请核对。' :
      receipt && !waiting && !localCandidate.has(slot) ? '已有相同操作的回执，只核对，不重新结算。' :
      interrupted ? '核验中断，结果可能已丢失。请先核对原聊天和备份。' :
      draft.candidate ? '已核验，重试只核对或补存，无需模型。' :
      status==='PAUSED_VALIDATION_FAILED' ? settlementNote(draft.lastError) : '待核验，可仅重试结算。'
    return {...info,memoryOnly:!!onlyHere,stage:waiting?'SAVE_UNCONFIRMED':status,source,interrupted,
      canRetry:!reason && !detail && !!here, retryHash:draft.recoveryHash,
      acknowledged:!!receipt&&!waiting&&!detail&&!localCandidate.has(slot),
      message:[reason,source,onlyHere?'草稿仅保存在本页，请勿刷新，请先导出。':'',detail||stage].filter(Boolean).join(' ')}
  }
  function exportPending() {
    const ctx=getCtx(), draft=isBoundSingleChat(ctx) && exportable(ctx.getCurrentChatId?.())
    if (!draft || coordinator.isRunning()) throw Error('当前没有可导出的静止草稿。')
    // 不包含诊断列表、宿主连接或传输异常原文。重新计算文件中草稿的校验值。
    const {recoveryHash,...original}=draft
    if (recoveryHash!==draftHash(original)) throw Error('草稿校验失败，已保留原件，不能作为有效草稿导出。')
    const {lastError,...body}=original
    return {kind:'remake-recovery',version:1,draft:{...body,recoveryHash:draftHash(body)}}
  }
  function pendingNotice() {
    return recoveryStatus().message || '当前回复尚未结算，请先点「仅重试结算」，或切回已结算的候选。'
  }

  // 只有没有本格存档的新聊天才走初始样例。不能把空候选或损坏的存档当作新档。
  function checkTurnStart(chatId, end, parent) {
    const msg = st.chat[end-1]
    const draft = storeFor()?.loadDraft(chatId,end-1,msg?.swipe_id??0)
    if (draft && draft.cleanProse===msg?.mes && matchesInput(st.chat[end-2],draft.playerInput))
      throw new TransportError('PENDING_SETTLEMENT', pendingNotice(chatId))
    const swipe = msg?.swipe_id ?? 0
    const current = msg?.variables?.[swipe]
    const meta = current?.remake_meta
    if (!meta && !draft && !st.chat.slice(0,end).some(m => m?.is_user ||
        Object.values(m?.variables ?? {}).some(v => v?.remake_meta || v?.remake_pending || v?.remake_expired || v?.stat_data || v?.remake_gzip))) {
      const ctx=getCtx()
      if (ctx.characters?.[ctx.characterId]?.data?.extensions?.cultivation_remake_opening)
        throw new TransportError('NO_OPENING','请先点击「自定义开局」创建人物。')
      return
    }
    const save = resolveParent(current,parent)
    const input=st.chat[end-2]
    if (!meta?.commitVersion || current.remake_pending || !validState(current,save) ||
        (meta.inputHash && (!input?.is_user || input.is_system || hashText(input.mes)!==meta.inputHash)) ||
        (meta.swipe != null && meta.swipe !== swipe) ||
        (meta.floor != null && meta.floor !== end - 1) ||
        (meta.textHash && meta.textHash !== hashText(msg.mes))) {
      throw new TransportError('MISSING_TURN_STATE', '当前回复缺少匹配的存档，已停止本格行动。请切回已结算的候选或恢复上一条已结算的回复。')
    }
    checkSnapshot(meta,RULES_VERSION)
    classifyStat(save,meta.saveSchema)
    if (已故(save.人物[save.玩家名??'沈青舟'])) throw new TransportError('LIFE_ENDED', 本世终止提示)
    return save
  }

  function identifyPerson(save,id){
    const hero=save.玩家名??'沈青舟'
    if(id==='player')return [hero,save.人物[hero]]
    const matches=Object.entries(save.人物).filter(([,p])=>p.人物ID===id)
    if(!id||matches.length!==1||!matches[0][1].npc信息||matches[0][0]===hero)
      throw Error('无法唯一识别这位人物，请重新选择。')
    return matches[0]
  }
  // 旧档补缺只发生在副本里。取消校录不触碰原楼或人物目录。
  function profileCopy(person,data){
    const {人物ID,性别,体质,寿元,私密档案}=person
    const row=人物ID&&data.npcCatalog?.find(x=>x.id===人物ID)
    const copy=structuredClone({人物ID,性别:性别??row?.gender,体质:{},寿元:{年龄:寿元?.年龄}})
    for(const k of ['元阴','元阳'])if(Object.hasOwn(体质??{},k))copy.体质[k]=体质[k]
    if(RemakePrivateProfile.adult(寿元?.年龄)){
      if(私密档案!==undefined)copy.私密档案=structuredClone(私密档案)
      initPrivateProfile(copy,row??data.hanLore)
    }
    return copy
  }
  async function readProfile({chatId,slot,id}){
    const source=identity(getCtx()),expectedHash=slot?.remake_meta?.statHash
    const data=await getStaticData(effectiveRef(slot?.remake_meta)),ctx=getCtx(),msg=st.chat.at(-1)
    if(source!==identity(ctx)||!slot||!isBoundSingleChat(ctx)||ctx.getCurrentChatId?.()!==chatId||msg?.variables?.[msg.swipe_id??0]!==slot)
      throw Error('聊天或候选已改变，请重新选择人物。')
    const save=checkTurnStart(chatId,st.chat.length,await parentState(st.chat,st.chat.length-1))
    if(source!==identity(getCtx()) || !isBoundSingleChat(getCtx()) || slot.remake_meta?.statHash!==expectedHash ||
        st.chat.at(-1)!==msg||msg.variables?.[msg.swipe_id??0]!==slot||getCtx().getCurrentChatId?.()!==chatId)
      throw Error('聊天或候选已改变，请重新选择人物。')
    checkLineage(st.chat,st.chat.length,RULES_VERSION,contentReference(data,RULES_VERSION))
    return profileCopy(identifyPerson(save,id)[1],data)
  }
  async function setProfile({chatId,slot,id,changes,expectedHash}){
    if(!expectedHash||!changes||!Object.keys(changes).length)throw Error('请先修改资料。')
    writable(chatId)
    const source=identity(getCtx())
    const patch=structuredClone(changes),data=await getStaticData(effectiveRef(slot?.remake_meta))
    if (source!==identity(getCtx())) throw Error('角色或聊天已改变，请重新校录。')
    if(slot?.remake_meta?.statHash!==expectedHash)throw Error('存档已更新，请重新打开校录。')
    return editPerson({chatId,slot,id,kind:'profile',paths:Object.keys(patch),data},person=>{
      const copy=profileCopy(person,data)
      const next={...person,体质:{...person.体质}}
      for(const [path,value] of Object.entries(patch)){
        if(path.startsWith('私密档案.')&&!RemakePrivateProfile.adult(copy.寿元.年龄))
          throw Error('档案未确认成年，暂不可编辑私密档案。')
        RemakePrivateProfile.write(copy,path,value)
      }
      for(const k of ['元阴','元阳']){
        if(Object.hasOwn(copy.体质,k))next.体质[k]=copy.体质[k]
        else delete next.体质[k]
      }
      if(Object.hasOwn(copy,'私密档案'))next.私密档案=copy.私密档案
      return next
    })
  }
  async function setNpcFollow({chatId,slot,id,follow}){
    if(id==='player'||typeof follow!=='boolean')throw Error('请重新选择人物。')
    return editPerson({chatId,slot,id,kind:'follow',paths:['npc信息.特别关注']},npc=>{
      if(!!npc.npc信息.特别关注===follow)return
      return {...npc,npc信息:{...npc.npc信息,特别关注:follow}}
    })
  }
  // 管理页读本候选原始记忆。快照、身份、绑定或后台成章变化，旧表单立即失效。
  const traces=new Map()
  function cardRelease(ctx=getCtx()){
    if(!isBoundSingleChat(ctx))return
    const id=entryRelease(ctx.characters?.[ctx.characterId]?.data)
    if(id&&!releases)throw Error('入口卡指定的发行不可用，请检查版本管理。')
    return id
  }

  async function controlSnapshot({withPreview=true,setupOnly=false}={}){
    const ctx=getCtx(),chat=st.chat,chatId=ctx.getCurrentChatId?.(),ownerKey=identity(ctx)
    const floor=chat.length-1,msg=chat[floor],swipe=msg?.swipe_id??0,slot=msg?.variables?.[swipe]
    const meta=slot?.remake_meta,hash=meta?.statHash
    const bound=isBoundSingleChat(ctx)
    const current=()=>st.chat===chat && chat.length===floor+1 && chat[floor]===msg &&
      identity(getCtx())===ownerKey && getCtx().getCurrentChatId?.()===chatId && isBoundSingleChat(getCtx())===bound &&
      (msg?.swipe_id??0)===swipe && msg?.variables?.[swipe]===slot && slot?.remake_meta?.statHash===hash
    const base={current,bound,chatId,slot,swipe,floor,readOnly:true,load:meta=>getStaticData(effectiveRef(meta))}
    // 安装时先看本机环境和发行清单，无需先加载人物、地图或任何存档数据。
    if(setupOnly&&!bound){
      await releases?.ready
      if(!current())throw Error('目标已变化，请重新打开')
      return base
    }
    let data,ref
    try {
      data=await getStaticData(bound?(effectiveRef(meta)??cardRelease(ctx)):undefined)
      ref=contentReference(data,RULES_VERSION)
    }catch{
      if(!current())throw Error('目标已变化，请重新打开')
      return {...base,error:'当前版本资料不可用，请检查版本管理或导出备份。'}
    }
    if(!current()) throw Error('目标已变化，请重新打开')
    Object.assign(base,{data,ref})
    if(!bound || !meta?.commitVersion||slot.remake_pending||slot.remake_expired)return base
    let raw,branch,save,payments,paymentError
    try{
      const parent=await parentState(chat,floor)
      if(!current())throw Error('候选已变化')
      raw=checkTurnStart(chatId,chat.length,parent)
      checkLineage(chat,chat.length,RULES_VERSION,ref)
      // 只有预演需要同步组装历史事实。切换其他页面不反复解压旧付款楼。
      if(withPreview){
        try{payments=await recentPayments(chat,validState,current)}catch(e){paymentError=e}
        if(!current())throw Error('候选已变化')
        checkLineage(chat,chat.length,RULES_VERSION,ref)
      }
      branch=readMemoryBranch(chat)
      save=decodeStat(raw,data,meta.saveSchema)
    }catch(e){
      if(!current())throw e
      return {...base,error:'当前候选无法核对，已停用预演和修订。'+e.message}
    }
    const name=save.玩家名??'沈青舟'
    const options={memoryArchive:branch.archive,memoryParent:branch.key,readFloor:branch.readFloor,previousStat:raw,previousSchema:meta.saveSchema,
      previousPanels:meta.panels,paymentHistory:()=>payments,
      previousProse:previousCommittedProse(msg),baseCommitVersion:meta.commitVersion,recentPanels:最近展示(chat),floor:floor+2}
    const status=recoveryStatus()
    return {...base,save,name,controls:save.人物[name].本局管理??{},archive:branch.archive,hash,
      readOnly:!!(status.readOnly||status.canExport||opening||coordinator.isRunning()||st.isGenerating?.()),
      preview:withPreview?input=>{
        if(!current())throw Error('请先刷新候选')
        if(asksPayment(input)){
          if(paymentError)throw paymentError
          checkLineage(chat,chat.length,RULES_VERSION,ref)
        }
        return engineFor(data).createPlanDTurnSession(data,{...options,playerInput:input,allowNsfw:ensureExtensionSettings(getCtx()).allowNsfw===true})
      }:undefined}
  }
  async function changeControl({chatId,slot,hash,operation}){
    if(!hash||slot?.remake_meta?.statHash!==hash)throw Error('存档已更新，请重新读取')
    const cmd=structuredClone(operation)
    return editPerson({chatId,slot,id:'player',kind:'control',paths:['本局管理']},
      (p,data,ref)=>reviseControls(p,cmd,data,ref,readMemoryBranch(st.chat).archive))
  }

  async function setFolio({chatId,slot,id,expectedHash,operation}){
    if(!expectedHash||slot?.remake_meta?.statHash!==expectedHash)throw Error('存档已更新，请重新打开人物志。')
    const op=structuredClone(operation)
    return editPerson({chatId,slot,id,kind:'folio',op})
  }
  // 老候选没有逻辑 ID。只以当前候选对象领取临时凭据，不存副本，重载后须重新预览。
  const legacySlots=new WeakMap()
  async function manageDelete({chatId,slot,expectedHash,targets,expectedPlanHash},preview){
    if(!expectedHash||slot?.remake_meta?.statHash!==expectedHash)throw Error('存档已更新，请重新选择删除对象。')
    if(!preview&&!expectedPlanHash)throw Error('请先预览并确认本次删除。')
    return editPerson({chatId,slot,id:'player',kind:'folio-delete',
      deletion:{preview,targets:structuredClone(targets),expectedPlanHash}})
  }
  // 星标和校录只更新当前候选。保留结算版本和原事件来源，只更新数值校验。
  async function editPerson({chatId,slot,id,kind,paths,data,op,deletion},update) {
    const ctx=getCtx(), card=identity(ctx), chat=st.chat
    const floor=chat.length-1, msg=chat[floor], swipe=msg?.swipe_id??0
    const {commitVersion,statHash,bindingHash}=slot?.remake_meta??{}
    function guard() {
      const live=getCtx()
      if (!chatId || !isBoundSingleChat(live) || identity(live)!==card ||
          live.getCurrentChatId?.()!==chatId || st.chat!==chat || chat.length!==floor+1 ||
          !msg || msg.is_user || msg.is_system || chat[floor]!==msg || (msg.swipe_id??0)!==swipe ||
          !slot || msg.variables?.[swipe]!==slot || slot.remake_meta?.commitVersion!==commitVersion ||
          slot.remake_meta?.bindingHash!==bindingHash || slot.remake_meta?.statHash!==statHash) throw Error('聊天或候选已改变，请重新选择人物。')
      writable(chatId)
      if(deletion&&msg.swipes&&msg.swipes[swipe]!==msg.mes)throw Error('候选正文尚未切换完成，请稍后重新预览。')
      if (opening || st.isGenerating?.()) throw Error('请等待当前回合结束。')
      if (slot.remake_pending || selectedDraft(chatId,false)) throw Error(pendingNotice(chatId))
      if (!commitVersion || !statHash || slot.remake_expired || slot.remake_meta.floor!==floor ||
          slot.remake_meta.swipe!==swipe || !slot.remake_meta.textHash) throw Error('当前候选缺少可核验的存档。')
    }
    guard()
    const lock=acquire(chatId)
    try {
      const ready=chronicle.beginTurn()
      onUiUpdate?.({running:true})
      await ready
      lock.assertActive()
      guard()
      const parent=await parentState(chat,floor)
      const sourceData=data??await getStaticData(effectiveRef(slot.remake_meta))
      const ref=contentReference(sourceData,RULES_VERSION)
      lock.assertActive()
      guard()
      let save=checkTurnStart(chatId,chat.length,parent)
      readMemoryBranch(chat,chat.length,{index:false})
      checkLineage(chat,chat.length,RULES_VERSION,ref)
      lock.lineage=await verifyRelicHistory(chat,floor+1,RULES_VERSION,lock.assertActive)
      lock.assertActive()
      guard()
      // 异步准备后重新核对末楼的实际值，至安装新候选之间不再让出执行权。
      if(deletion)save=checkTurnStart(chatId,chat.length,parent)
      const [name,npc]=identifyPerson(save,id)
      let person,changed,plan,world=[]
      if(deletion){
        const meta=slot.remake_meta
        const state=decodeStat(save,sourceData,meta.saveSchema)
        if(!meta.candidateId&&!legacySlots.has(slot))legacySlots.set(slot,operationId())
        const result=planFolioDelete(state,deletion.targets,{chatId,meta,sourceData,panels:最近展示(chat),slotToken:legacySlots.get(slot)})
        plan=result.plan
        if(deletion.preview)return plan
        if(!plan.ok)throw Error(plan.blockers.join('；'))
        if(deletion.expectedPlanHash!==plan.planHash)throw Error('删除计划已变化，请重新预览。')
        changed=meta.saveSchema?result.save:projectLegacyDeletion(save,result.save)
        decodeStat(changed,sourceData,meta.saveSchema)
        person=changed.人物[name]
      }else if(op){
        const schema=slot.remake_meta.saveSchema
        const state=decodeStat(save,sourceData,schema)
        const result=changeInstance(state,name,id==='player',op,sourceData.rawGraph)
        paths=result.paths
        world=result.world
        if(!paths.length&&!world.length)return
        // 老档解码会补回预设。只合并实际变动的字段，不能把预设或整份压缩档覆盖回原候选。
        person={...npc}
        for(const k of paths){
          const target=result.save.人物[name]
          if(Object.hasOwn(target,k))person[k]=target[k]
          else delete person[k]
        }
        changed={...save,人物:{...save.人物,[name]:person}}
        for(const key of world)changed[key]=result.save[key]
        decodeStat(changed,sourceData,schema)
      }else person=update(npc,sourceData,ref)
      if(!person)return
      // 只复制变更路径。删楼后露出的压缩候选恢复为热存档，旧楼和其他候选不动。
      const next={...slot,stat_data:changed??{...save,人物:{...save.人物,[name]:person}},remake_meta:{...slot.remake_meta}}
      delete next.remake_gzip
      const hash=stateHash(next)
      next.remake_meta.statHash=hash
      if(deletion)recordFolioDelete(next.remake_meta,slot.remake_meta,plan,changed)
      else if(world.length){
        const keys=paths.concat(world.map(k=>'时地.'+k))
        recordChange(next.remake_meta,slot.remake_meta,{id,kind,paths:keys},{...npc,时地:save},{...person,时地:changed})
      }else if(kind==='control'){
        const digest=p=>p.本局管理?{本局管理:hashText(JSON.stringify(p.本局管理))}:{}
        recordChange(next.remake_meta,slot.remake_meta,{id,kind,paths},digest(npc),digest(person))
      }else recordChange(next.remake_meta,slot.remake_meta,{id,kind,paths},npc,person)
      const revision=next.remake_meta.bindingHash
      msg.variables[swipe]=next
      try {
        if (await st.saveChatConditional()===false) throw Error('酒馆未能保存人物资料，请重试。')
        // 宿主开始写盘后可能已经切到了别处。只回读原候选，绝不向新聊天补写。
        const saved=msg.variables?.[swipe]
        checkSnapshot(saved?.remake_meta,RULES_VERSION)
        checkLineage(chat,chat.length,RULES_VERSION,ref)
        if (saved?.remake_meta?.bindingHash!==revision || saved?.remake_meta?.commitVersion!==commitVersion || saved.remake_meta.statHash!==hash ||
            !validState(saved))throw Error('人物资料保存后核对失败，请重新检查当前候选。')
      } catch (err) {
        if (msg.variables?.[swipe]===next) msg.variables[swipe]=slot
        throw err
      }
      if (lock.signal.aborted || identity(getCtx())!==card || !owner.canWrite(chatId) ||
          !isBoundSingleChat(getCtx()) || st.chat!==chat || chat.at(-1)!==msg || (msg.swipe_id??0)!==swipe ||
          hashText(msg.mes)!==next.remake_meta.textHash)
        throw new TransportError('SAVE_UNCONFIRMED','人物保存期间目标已改变，请重开原聊天核对。')
      if(deletion)return {...plan,hash,slot:msg.variables[swipe]}
    } finally {
      chronicle.endTurn()
      lock.release()
      onUiUpdate?.()
    }
  }

  /**
   * 执行一轮完整方案 D 回合：规划（插件自控循环）→ 正文（TT 普通流式生成）→ 结算（插件自控循环）→ 原子写盘。
   */
  function runFullTurn(rawInput, options) {
    return progress.observe('plan',job=>executeTurn(job,rawInput,options))
  }
  async function executeTurn(job,rawInput,{ allowUnverifiedSource = false, native = null } = {},resume) {
    if (opening) throw Error('正在写入开局。')
    const ctx = getCtx()
    if (!isBoundSingleChat(ctx)) {
      throw new TransportError('UNBOUND_CHAT', '当前聊天未绑定本格修仙卡（或为群聊），已跳过接管。')
    }
    const requested=String(rawInput??'').trim()
    const pendingInput=native?.input ?? (st.chat.at(-1)?.is_user ? st.chat.at(-1) : null)
    const playerInput=pendingInput ? pendingInput.mes : requested
    if (pendingInput && !native && requested && requested!==String(playerInput).trim())
      throw new TransportError('INPUT_EXISTS','末楼已有玩家行动。留空点击「本格行动」补回复，或先在酒馆编辑、删除该行动。')
    if (typeof playerInput!=='string' || !playerInput.trim() || playerInput.trimStart().startsWith('/') || pendingInput?.is_system) {
      throw new TransportError('INVALID_INPUT', '请输入行动内容（斜杠命令交由原生聊天处理）。')
    }
    const chatId = ctx.getCurrentChatId?.()
    if (!chatId || !String(chatId).trim()) throw new TransportError('NO_CHAT','请先打开已保存的单人聊天。')
    writable(chatId)
    const firstIndex=native ? native.floor-1 : st.chat.length-Number(!!pendingInput)
    job.floor=firstIndex+1
    job.swipe=native?.swipe??0
    if(native?.prior)job.restored=()=>native.removed&&!native.discard&&st.chat.at(-1)===native.prior&&
      st.chat.at(-2)===native.input&&st.chat.at(-3)===native.parent
    const inputAtStart=!native&&!pendingInput?globalThis.document?.querySelector?.('#send_textarea')?.value:undefined
    const history=st.chat
    const recoveryStore=storeFor(ctx)
    if (recoveryStore?.loadDraft?.(chatId,firstIndex+1,native?.swipe??0))
      throw new TransportError('PENDING_SETTLEMENT','目标位置仍有未处理的结算草稿，请先核对原聊天并导出。')
    const stillHere=()=>history===st.chat && getCtx().getCurrentChatId?.()===chatId &&
      (native ? native.valid() : history.length===firstIndex+Number(!!pendingInput)) &&
      (!pendingInput || (history[firstIndex]===pendingInput && matchesInput(pendingInput,playerInput)))
    const basis=parentBasis(history,firstIndex-1,identity(ctx))
    const parent=await parentState(history,firstIndex-1)
    function checkBase() {
      if(job.cancelled)throw new TransportError('ABORTED','已停止本轮。')
      if (!job.current() || !stillHere()) throw new TransportError('CHAT_MUTATED_DURING_PLAN','本轮玩家行动或聊天已变化。')
      checkTurnStart(chatId,firstIndex,parent)
      checkBasis(history,firstIndex-1,identity(getCtx()),basis)
    }
    checkBase()

    // 首次发送与续写都先核对两路连接。只接受相同父楼、输入与权限下未写入的规划。
    const cfg = ensureExtensionSettings(ctx)
    function offerRetry(plan){
      if(native&&native.type!=='normal')return
      const prior=history[firstIndex-1]
      const valid=()=>{
        if(!job.current() || history[firstIndex-1]!==prior || st.isGenerating?.() || !owner.canWrite(chatId))return false
        if(recoveryStore?.loadDraft?.(chatId,firstIndex+1,0))return false
        const sent=history[firstIndex]
        if(history.length!==firstIndex+Number(!!sent) || (pendingInput&&pendingInput!==sent) ||
          (sent&&(!matchesInput(sent,playerInput)||(!pendingInput&&!plan?.injected))) ||
          (plan&&plan.allowNsfw!==(ensureExtensionSettings(getCtx()).allowNsfw===true)))return false
        try{
          checkBasis(history,firstIndex-1,identity(getCtx()),basis)
          checkTurnStart(chatId,firstIndex,parent)
          return !plan || readMemoryBranch(history,firstIndex,{index:false}).key===plan.memoryParent
        }catch{return false}
      }
      job.resume={
        valid,matchesInput:text=>!text||text===playerInput.trim(),
        run:()=>progress.observe(plan?'write':'plan',next=>executeTurn(next,playerInput,{},plan))
      }
    }
    offerRetry(resume)
    checkConnections?.(ctx,cfg)
    const profile = getLiveProfile(cfg.profileId)
    // 路由强校验（红线 1：custom 缺 secret-id 立即拒绝，连 status 都不发！）
    const route = validateProfileRoute(profile, { allowUnverifiedSource })
    const writer=storyRoute(ctx,cfg.storyProfileId)
    function verifyWriter(){
      const live=getCtx()
      if(!isBoundSingleChat(live)||live.getCurrentChatId?.()!==chatId||st.chat!==history||
          storyRoute(live,ensureExtensionSettings(live).storyProfileId).fingerprint!==writer.fingerprint)
        throw new TransportError('ROUTE_CHANGED','正文插头、预设或聊天已变化，请重新核对。',{role:'story',page:'models'})
    }

    const lock = acquire(chatId)
    lock.parent=parent
    onUiUpdate({running:true})
    const tTotal = Date.now()

    try {
      await chronicle.beginTurn()
      lock.lineage=await verifyRelicHistory(history,firstIndex,RULES_VERSION,lock.assertActive)
      lock.assertActive()
      checkBase()
      const parentMsg=st.chat[firstIndex-1]
      const selectedMeta=parentMsg?.variables?.[parentMsg?.swipe_id??0]?.remake_meta
      const staticData = await getStaticData(resume?.binding??effectiveRef(selectedMeta)??cardRelease(ctx))
      lock.assertActive()
      checkBase()
      const prevMsg = st.chat[firstIndex - 1]
      const prev = prevMsg?.variables?.[prevMsg.swipe_id ?? 0]
      const baseCommitVersion = prev?.remake_meta?.commitVersion || null
      const prefix=pendingInput ? history.slice(0,firstIndex) : history
      const payments=asksPayment(playerInput)
        ? await recentPayments(prefix,validState,()=>!lock.signal.aborted&&stillHere()&&
          (!pendingInput||prefix.every((m,i)=>m===history[i]))) : []
      checkBase()
      const branch=readMemoryBranch(prefix,firstIndex,{
        canRead:()=>!lock.signal.aborted && stillHere() && (!pendingInput || prefix.every((m,i)=>m===history[i]))
      })
      const ref=contentReference(staticData,RULES_VERSION)
      checkLineage(st.chat,firstIndex,RULES_VERSION,ref)
      if (!prev?.remake_meta && !resume) releases?.rememberFirst(ref)
      if(resume){
        assertBinding(resume.binding,RULES_VERSION,ref)
        if(resume.memoryParent!==branch.key||resume.allowNsfw!==(cfg.allowNsfw===true))
          throw new TransportError('TARGET_CHANGED','规划依据已改变。')
      }
      const binding=resume?.binding??makeBinding(ref,prev?.remake_meta)
      const allowNsfw=cfg.allowNsfw===true
      const revoked=()=>allowNsfw&&ensureExtensionSettings(getCtx()).allowNsfw!==true
      const session = resume?.session??engineFor(staticData).createPlanDTurnSession(staticData, {
        binding,previousSchema:prev?.remake_meta?.saveSchema,
        basis,operationId:operationId(),
        allowNsfw,
        memoryArchive:branch.archive, memoryParent:branch.key, readFloor:branch.readFloor,
        floor: firstIndex + 1,
        swipe: native?.swipe??0,
        playerInput,
        recentPanels: baseCommitVersion ? 最近展示(prefix) : [],
        previousStat: baseCommitVersion ? resolveParent(prev,parent) : null,
        previousProse: previousCommittedProse(prevMsg),
        previousPanels: prev?.remake_meta?.panels,
        paymentHistory:()=>payments,
        baseCommitVersion
      })

      // === Stage 1：规划循环（TT 原生聊天楼层此时完全零改动） ===
      if(!resume)notify('规划选组中…')
      verifyWriter()
      const planRes = resume?.planRes??await planTurn(session,{
        route,
        getLiveProfile,
        sideEffectTools: PLAN_D_PLANNER_ACTIONS,
        disableThinking: route.parameters.include_reasoning===false,
        signal: lock.signal,
        guard: lock,
        hostSendRequest,
        onEvent: ev => {
          if(ev.type==='request_start')job.counts.plan=ev.reqCount
          notify(ev.choosing || ev.tool==='load_tool_groups' ? '规划选组中…' : `规划中 (${ev.tool || ev.type} · #${ev.reqCount || 0})`)
        }
      })
      lock.assertActive()

      // 诊断只保留已验证的目录名。用户输入、原文与模型参数均不写入选组摘要。
      const selections=planRes.trace.filter(row=>row.groups).map(row=>row.groups.join('、')||'仅常驻')
      const groupSummary=selections.length?'选组 '+selections.join(' → '):'尚未完成选组'
      job.elapsed.plan=planRes.elapsedMs
      job.counts.plan=planRes.reqCount
      if (planRes.status !== 'TERMINAL_ACCEPTED') {
        const end=planRes.trace.at(-1)
        const protocol=end?.note==='no_tool_calls'?
          '｜'+(route.target?'模型':'连接配置')+' · '+(end.choice==='指定工具'?'指定工具':'自动选工具')+' · '+
          (['length','stop','content_filter','tool_calls'].includes(end.finishReason)?end.finishReason:'未知结束原因'):''
        recoveryStore.appendDiagnostic(chatId, {
          stage:'plan',ref,floor:job.floor,swipe:job.swipe,elapsed:job.elapsed,counts:job.counts,
          candidateKey:pendingInput&&pendingKey(history,job.floor),
          status: planRes.status,
          elapsedMs: planRes.elapsedMs,
          reqCount: planRes.reqCount,
          failureCategory: planRes.code || planRes.status,
          summary: groupSummary+'｜规划未完成'+protocol
        })
        notify(phaseNote('plan',planRes)||'规划未完成，未生成正文。')
        return { ok: false, stage: 'plan', result: planRes }
      }

      // 终止工具受理后只允许继续同一会话，不能通过重试再次执行规划工具。
      job.start('write')
      const planned=resume??{session,planRes,binding,allowNsfw,memoryParent:branch.key}
      offerRetry(planned)
      if(validateProfileRoute(getLiveProfile(route.profileId)).fingerprint!==route.fingerprint)
        throw new TransportError('ROUTE_CHANGED','Agent 模型插头已修改，请重新核对。',{role:'agent',page:'models'})
      verifyWriter()
      checkBase()
      if (!stillHere() || readMemoryBranch(st.chat,firstIndex,{index:false}).key!==branch.key) {
        throw new TransportError('CHAT_MUTATED_DURING_PLAN', '规划期间聊天楼层发生意外变化，已中止正文生成。')
      }

      if(revoked())throw new TransportError('PERMISSION_CHANGED','私密档案许可已关闭，请重新规划。')
      const compiledBrief = session.getGeminiBriefText()

      // === Stage 2：TT 普通聊天流式正文（零工具声明 + 单次简报注入校验 + <story_end/> 完整性） ===
      notify('正文流式生成中…')
      let injectCount = 0
      let payloadViolation = null,routeFailure
      const seen = new Map()

      // TT 2.5.1 把普通正文和流式正文交给自己的控制器。只有本轮已进入发包点才同步停止。
      const stopHost=()=>{
        if(!lock.hostStopped)(getCtx().stopGeneration??st.stopGeneration)?.()
      }
      const stopWriter=reason=>lock.revokeAndAbort(reason)
      const onSettingsReady = (payload) => {
        // 不接管其他扩展的后台生成。正文一旦无法识别就必须停止，不能漏过凭据核对。
        if(payload.type==='quiet'||payload.type==='impersonate')return
        if(lock.signal.aborted){stopHost();return}
        lock.signal.addEventListener('abort',stopHost,{once:true})
        if (payload.tools != null || payload.tool_choice != null) {
          payloadViolation = '普通聊天正文请求被其他扩展附加了 tools/tool_choice，已拦截防污染！'
          stopWriter(payloadViolation)
          return
        }
        if ((payload.messages || []).some(m => !['system', 'assistant', 'user'].includes(m.role) || m.tool_calls || m.function_call)) {
          payloadViolation = '普通聊天正文请求混入了非法工具消息角色，已拦截！'
          stopWriter(payloadViolation)
          return
        }
        const userMsg = (payload.messages || []).findLast(m => m.role === 'user')
        if (!userMsg || typeof userMsg.content !== 'string' || !userMsg.content.includes(playerInput)) {
          routeFailure=new TransportError('ROUTE_STORY_INPUT','无法核实正文请求中的本轮输入，请检查正文预设与正则。',{role:'story',page:'models'})
          stopWriter('无法核实正文请求')
          return
        }
        try{
          lock.assertActive()
          if(!job.current())throw new TransportError('CHAT_MUTATED_DURING_PLAN','原聊天或候选已变化。')
          checkBasis(st.chat,firstIndex-1,identity(getCtx()),basis)
          verifyWriter()
          bindStoryPayload(payload,writer)
        }catch(error){
          routeFailure=error
          stopWriter('正文连接已变化')
          return
        }
        injectCount++
        job.counts.write=injectCount
        planned.injected=true
        if (injectCount > 1) {
          payloadViolation = `检测到异常重复正文请求（第 ${injectCount} 次注入），已拦截！`
          stopWriter(payloadViolation)
          return
        }
        if(revoked()){
          payloadViolation='私密档案许可已关闭，已中止本轮简报注入。'
          stopWriter(payloadViolation)
          return
        }
        userMsg.content += '\n\n' + compiledBrief
      }

      let showing
      const prepareReply=msg=>{
        const sw=native?.swipe??0
        if(!msg?.variables?.[sw]?.remake_meta||msg.is_user||msg.is_system||msg===priorMessage||
          injectCount!==1||lock.signal.aborted||!job.current()||!owner.canWrite(chatId)||
          history!==st.chat||history[firstIndex-1]!==priorMessage||history[firstIndex+1]!==msg||
          (msg.swipe_id??0)!==sw||!matchesInput(history[firstIndex],playerInput)||
          (pendingInput&&pendingInput!==history[firstIndex]))return
        checkBasis(history,firstIndex-1,identity(getCtx()),basis)
        detachParentCopy(msg,sw,priorMessage,basis)
      }
      const onReceive = (index, type) => {
        if ((getCtx().getCurrentChatId?.() || 'default') !== chatId) return
        if (index!==firstIndex+1 || (native?.type==='swipe' ? type!=='swipe' :
            type!=='normal' && !(pendingInput && type==='regenerate'))) return
        const msg = st.chat[index]
        if (!msg || msg.is_user || msg.is_system) return
        prepareReply(msg)
        const captured=showing?.seal()
        if(showing&&!captured)return
        seen.set(index,captured??{message:msg,swipe:msg.swipe_id??0,raw:msg.mes,clean:msg.mes})
      }

      writerLock=lock
      bus.on(events.CHAT_COMPLETION_SETTINGS_READY, onSettingsReady)
      bus.on(events.MESSAGE_RECEIVED, onReceive)

      let storyWithoutMarker = ''
      let targetIndex = firstIndex + 1
      let targetCandidate = null
      const tProse = Date.now()
      // 旧内核没有显示投影，仍按原接口生成。当前回合只处理目标楼，不动酒馆的原始流。
      const priorMessage=history[firstIndex-1]
      if(session.prosePreview)showing=visibility.begin({lock,chat:history,chatId,floor:targetIndex,
        swipe:native?.swipe??0,preview:session.prosePreview(),valid:()=>history[firstIndex-1]===priorMessage&&
          matchesInput(history[firstIndex],playerInput)&&(!pendingInput||history[firstIndex]===pendingInput)})
      try {
        let genResult
        if (native) {
          await native.generate()
        } else {
          const textarea = document.querySelector('#send_textarea')
          if(!pendingInput&&textarea){
            if(textarea.value!==inputAtStart)throw new TransportError('INPUT_CHANGED','输入框已有其他行动。')
            textarea.value=playerInput
          }
          // 给 TT 传 signal 会让它复用上次已停止的内部控制器。原生宿主每次新建，独立适配器仍用本轮信号。
          const options=st.stopGeneration?{}:{signal:lock.signal}
          ownGeneration={type:pendingInput?'regenerate':'normal',signal:lock.signal,optionSignal:options.signal,
            matches:()=>stillHere()&&job.current()&&(pendingInput||textarea?.value===playerInput),used:false}
          try {
            genResult = await st.Generate(ownGeneration.type,options)
          } finally { ownGeneration=undefined }
        }
        if(routeFailure)throw routeFailure
        verifyWriter()
        if (payloadViolation) throw new TransportError('PAYLOAD_VIOLATION', payloadViolation)
        lock.assertActive()

        targetCandidate = seen.get(targetIndex)
        const liveChat = st.chat
        // 另一个扩展也可能在本插件的 MESSAGE_RECEIVED 监听器之后才继承变量。
        if(targetCandidate)prepareReply(targetCandidate.message)
        showing?.seal()
        if (
          (getCtx().getCurrentChatId?.() || 'default') !== chatId ||
          !targetCandidate ||
          (native && (native.discard || native.stopped || targetCandidate.swipe!==native.swipe)) ||
          liveChat.length !== targetIndex + 1 ||
          !matchesInput(liveChat[targetIndex - 1],playerInput) ||
          liveChat[targetIndex] !== targetCandidate.message ||
          (liveChat[targetIndex].swipe_id ?? 0) !== targetCandidate.swipe ||
          liveChat[targetIndex].mes !== targetCandidate.clean
        ) {
          throw new TransportError('TARGET_CHANGED', '正文生成完成后目标楼层或候选已变动，中止结算。')
        }
        if (injectCount !== 1) {
          throw new TransportError('INJECT_COUNT_MISMATCH', `期望正文请求注入 1 次，实际 ${injectCount} 次。`)
        }
        // 原生操作的 Generate Promise 归 TT 持有，等其空闲后核验同一条收信事件与最终正文。
        let received
        try{
          storyWithoutMarker = readBoundedStory(native || genResult===targetCandidate.clean ? targetCandidate.raw : genResult)
          received=readBoundedStory(targetCandidate.raw)
        }catch{
          throw new TransportError('STORY_INCOMPLETE','正文为空或缺少唯一完整结束标记。')
        }
        if (storyWithoutMarker !== received) {
          throw new TransportError('STORY_MISMATCH', 'Generate 返回正文与楼层实际内容不一致。')
        }
      } catch(error){
        throw routeFailure??error
      } finally {
        lock.signal.removeEventListener('abort',stopHost)
        if(writerLock===lock)writerLock=undefined
        bus.removeListener(events.CHAT_COMPLETION_SETTINGS_READY, onSettingsReady)
        bus.removeListener(events.MESSAGE_RECEIVED, onReceive)
      }
      const proseMs = Date.now() - tProse
      job.elapsed.write=proseMs

      // 先将净化后正文写入界面并持久化恢复草稿（即便后续结算失败/掉线，也可「仅重试结算」而绝不重演战斗！）
      const targetMsg = targetCandidate.message
      const targetSwipe = targetCandidate.swipe
      // 首次保存正文也可能断线。先留好同一候选的行动结果，避免再次生成。
      const draftBeforeSettle = session.exportRecoveryDraft({
        chatId,
        targetFloor: targetIndex,
        targetSwipe,
        rawProse: storyWithoutMarker,
        status: 'PENDING_SETTLEMENT'
      })
      const {cleanProse}=draftBeforeSettle
      assertTarget(st,lock,{...draftBeforeSettle,cleanProse:targetCandidate.clean},targetMsg,true)
      job.resume=undefined
      job.start('settle')
      job.swipe=targetSwipe
      job.operation=draftBeforeSettle.operationId
      keepDraft(lock,draftBeforeSettle)
      showing?.staged()
      targetMsg.mes = cleanProse
      if (Array.isArray(targetMsg.swipes)) targetMsg.swipes[targetSwipe] = cleanProse
      targetMsg.variables ??= []
      const slot=targetMsg.variables[targetSwipe] ??= {}
      slot.remake_pending=true
      slot.remake_operation=draftBeforeSettle.operationId
      slot.remake_candidate=binding.candidateId
      notify('正在保存正文…')
      await saveChat(st)
      assertTarget(st,lock,draftBeforeSettle,targetMsg)

      // === Stage 3 & 4：结算核验循环 + 非破坏性原子落盘 ===
      const settleOutcome = await runSettlementAndCommit({
        ctx,job,
        st,
        chatId,
        draft:draftBeforeSettle,
        targetMsg,
        session,
        route,
        cfg,
        lock,
        recoveryStore,
        getLiveProfile,
        hostSendRequest,
        notify
      })

      job.elapsed.settle=settleOutcome.elapsedMs??Date.now()-job.started
      job.counts.settle=settleOutcome.reqCount??job.counts.settle
      if(settleOutcome.ok)job.success=settleOutcome.notice
      viewport?.schedule()
      if (settleOutcome.ok && !lock.signal.aborted) void chronicle.schedule(chatId,route,route.parameters.include_reasoning===false)
      // 本机内存只保留最近十条可检查的回合，无 API 消息、连接或密钥落盘。
      const elapsed={plan:planRes.elapsedMs,write:proseMs,settle:settleOutcome.elapsedMs}
      const counts={plan:planRes.reqCount,write:1,settle:settleOutcome.reqCount}
      try {
        const saved=targetMsg.variables?.[targetSwipe]?.remake_meta
        if(settleOutcome.ok && history===st.chat && getCtx().getCurrentChatId?.()===chatId &&
          history[targetIndex]===targetMsg && saved?.operationId===draftBeforeSettle.operationId){
          traces.set(saved.operationId,{owner:identity(ctx),chatId,candidate:saved.candidateId,
            value:structuredClone({elapsed,counts,handoff:draftBeforeSettle.handoffObj,brief:compiledBrief,
              tools:planRes.trace.map(t=>({tool:t.tool,accepted:t.accepted})).filter(t=>t.tool)})})
          if(traces.size>10)traces.delete(traces.keys().next().value)
        }
      } catch { /* 临时调试信息不可阻止已保存的回合返回成功 */ }
      const charges=[planRes,settleOutcome].map(x=>flashEstimate(route,x.usage))
      const estimate=charges.every(x=>x!=null)?'｜DS 高峰估算 ¥'+(charges[0]+charges[1]).toFixed(4):''
      recoveryStore.appendDiagnostic(chatId, {
        stage: 'full_turn',ref,candidateKey:hashText(draftBeforeSettle.operationId),floor:targetIndex,swipe:targetSwipe,elapsed,counts,
        status: settleOutcome.status,
        elapsedMs: Date.now() - tTotal,
        reqCount: planRes.reqCount + (settleOutcome.reqCount || 0),
        retries: Math.max(0, (settleOutcome.terminalAttempts || 1) - 1),
        failureCategory: settleOutcome.ok ? '' : settleOutcome.status,
        summary: (settleOutcome.issue?settlementNote(settleOutcome.issue)+'｜':'')+`规划 ${planRes.elapsedMs}ms(${planRes.reqCount}次)｜${groupSummary}｜正文 ${proseMs}ms(${cleanProse.length}字)｜结算 ${settleOutcome.elapsedMs || 0}ms(${settleOutcome.reqCount||0}次，${settleOutcome.status})${estimate}`
      })

      return {
        ok: settleOutcome.ok,
        status: settleOutcome.status,
        totalElapsedMs: Date.now() - tTotal,
        planRes,
        proseMs,
        proseChars: cleanProse.length,
        settleOutcome
      }
    } catch(error){
      if(job.current()&&job.phase!=='plan'&&!String(error?.code).startsWith('RECOVERY_')&&owner.canWrite(chatId)){
        const phase=job.phase
        const status=error instanceof TransportError?error.code:'INTERRUPTED'
        const elapsed={...job.elapsed,[phase]:Date.now()-job.started}
        recoveryStore.appendDiagnostic(chatId,{stage:phase,status,failureCategory:status,
          floor:job.floor,swipe:job.swipe,elapsed,counts:job.counts,
          candidateKey:job.operation?hashText(job.operation):pendingKey(history,job.floor),
          elapsedMs:Date.now()-tTotal,reqCount:Object.values(job.counts).reduce((sum,n)=>sum+n,0),
          summary:phase==='write'?'规划已通过，正文未确认。':'正文已生成，结算或保存未确认。'})
      }
      throw error
    } finally {
      await visibility.close(lock)
      chronicle.endTurn()
      lock.release()
      onUiUpdate?.()
    }
  }

  /**
   * 仅重试结算（支持页面刷新/重启后恢复）：直接读取持久化草稿中的 stagedSave 与 battleReceipt，
   * 零战斗重演、零正文重写，仅重跑结算核验与幂等落盘！
   */
  function retrySettlementOnly(options) {
    return progress.observe('settle',job=>retryDraft(job,options))
  }
  async function retryDraft(job,{ allowUnverifiedSource = false, restartInterrupted = false } = {}) {
    if (opening) throw Error('正在写入开局。')
    const ctx = getCtx()
    if (!isBoundSingleChat(ctx)) throw new TransportError('UNBOUND_CHAT', '当前聊天未绑定本格修仙卡。')
    const chatId = ctx.getCurrentChatId?.()
    if (!chatId || !String(chatId).trim()) throw new TransportError('NO_CHAT','请先打开已保存的单人聊天。')
    writable(chatId)
    const recoveryStore=storeFor(ctx)
    const draft = selectedDraft(chatId)
    if (!draft) {
      throw new TransportError('NO_PENDING_DRAFT', '当前回复没有匹配的待结算草稿，请核对所选候选和正文。')
    }

    job.floor=draft.targetFloor
    job.swipe=draft.targetSwipe
    job.operation=draft.operationId
    const cfg = ensureExtensionSettings(ctx)
    checkDraft(draft,RULES_VERSION)
    if (draft.binding.manifestHash) releases?.describe(draft.binding)
    const lock = acquire(chatId)
    const targetMsg=st.chat[draft.targetFloor]
    onUiUpdate({running:true})
    try {
      await chronicle.beginTurn()
      lock.parent=await parentState(st.chat,draft.targetFloor-2)
      assertTarget(st,lock,draft,targetMsg)
      lock.lineage=await verifyRelicHistory(st.chat,draft.targetFloor-1,RULES_VERSION,lock.assertActive)
      assertTarget(st,lock,draft,targetMsg)
      let outcome,route
      const slot=targetMsg.variables?.[draft.targetSwipe]
      if (awaiting(targetMsg,draft))
        throw new TransportError('SAVE_UNCONFIRMED','保存结果待确认，请先重新打开原聊天，再核对该候选。')
      if (!localCandidate.has(slot) && validState(slot) && sameReceipt(slot,draft)) {
        // 原聊天重读已有同一操作的完整回执。无论本地剩下哪一步，都不能重发。
        outcome=finishCommit({st,draft,recoveryStore,notify,commit:{...slot.remake_meta,alreadyCommitted:true}})
      } else if (draft.candidate) {
        outcome=await persistCandidate({ctx,st,chatId,draft,targetMsg,lock,recoveryStore,notify})
      } else {
        if (!slot?.remake_pending || slot.remake_meta)
          throw new TransportError('TARGET_CHANGED','原候选已有其他结算结果，请核对原聊天。')
        if (draft.status==='SETTLING' && !restartInterrupted)
          throw new TransportError('SETTLEMENT_INTERRUPTED','核验中断，未找到已核验包。请先核对原聊天与备份，确认后才可重新核验。')
        checkConnections?.(ctx,cfg,'settle')
        route=validateProfileRoute(getLiveProfile(cfg.profileId), { allowUnverifiedSource })
        const staticData=await getStaticData(draft.binding)
        assertBinding(draft.binding,RULES_VERSION,contentReference(staticData,RULES_VERSION))
        assertTarget(st,lock,draft,targetMsg)
        const branch=readMemoryBranch(st.chat,draft.targetFloor-1)
        const prior=st.chat[draft.targetFloor-2]
        const session= engineFor(staticData).createPlanDTurnSession(staticData, {
          binding:draft.binding,previousSchema:prior?.variables?.[prior.swipe_id??0]?.remake_meta?.saveSchema,
          previousPanels:prior?.variables?.[prior.swipe_id??0]?.remake_meta?.panels,
          memoryArchive:branch.archive,memoryParent:branch.key,
          floor:draft.storyFloor,swipe:draft.storySwipe,playerInput:draft.playerInput,
          previousStat:draft.baseCommitVersion ? resolveParent(prior?.variables?.[prior.swipe_id??0],lock.parent) : null,
          baseCommitVersion:draft.baseCommitVersion,restoredDraft:draft
        })
        outcome=await runSettlementAndCommit({
          ctx,st,chatId,draft,targetMsg,session,route,cfg,lock,recoveryStore,getLiveProfile,hostSendRequest,notify,job
        })
      }
      if(outcome.ok)job.success=outcome.notice
      viewport?.schedule()
      if (outcome.ok && route && !lock.signal.aborted) void chronicle.schedule(chatId,route,route.parameters.include_reasoning===false)
      recoveryStore.appendDiagnostic(chatId, {
        stage: 'retry_settlement',ref:draft.binding,floor:draft.targetFloor,swipe:draft.targetSwipe,
        candidateKey:hashText(draft.operationId),elapsed:{settle:outcome.elapsedMs},counts:{settle:outcome.reqCount},
        status: outcome.status,
        elapsedMs: outcome.elapsedMs || 0,
        reqCount: outcome.reqCount || 0,
        retries: Math.max(0, (outcome.terminalAttempts || 1) - 1),
        failureCategory: outcome.ok ? '' : outcome.status,
        summary: (outcome.issue?settlementNote(outcome.issue)+'｜':'')+`仅重试结算（零战斗重演）→ ${outcome.status}`
      })
      return outcome
    } finally {
      chronicle.endTurn()
      lock.release()
      onUiUpdate?.()
    }
  }

  function pointContext() {
    const ctx=getCtx(),chatId=ctx.getCurrentChatId?.(),source=identity(ctx),chat=st.chat
    if (!chatId || !isBoundSingleChat(ctx) || opening || coordinator.isRunning()) return
    const store=storeFor(),targets=store.draftTargets?.(chatId)
    const busy=new Set(targets?.map(t=>t.targetFloor+'/'+t.targetSwipe))
    const pending=(i,v)=>localCandidate.has(v) || (targets ? busy.has(i+'/'+(chat[i]?.swipe_id??0)) :
      !!store.loadDraft(chatId,i,chat[i]?.swipe_id??0))
    return {chat,pending,current:()=>st.chat===chat && identity(getCtx())===source &&
      JSON.stringify(store.draftTargets?.(chatId))===JSON.stringify(targets) &&
      isBoundSingleChat(getCtx()) && !opening && !coordinator.isRunning(),load:getStaticData,rulesVersion:RULES_VERSION}
  }
  function listPoints() {
    const context=pointContext()
    return context?pointChoices(context.chat,context.pending):[]
  }
  async function preparePointDownload(choice=listPoints()[0]) {
    const context=pointContext()
    if (!context || !choice) throw Error('当前没有可导出的静止快照。')
    return backup.preparePoint({...context,choice})
  }
  async function exportPoint(choice) {
    return (await preparePointDownload(choice)).point
  }

  async function inspectChat() {
    const ctx=getCtx(),chatId=ctx.getCurrentChatId?.(),chat=st.chat,source=identity(ctx)
    if (!chatId || !isBoundSingleChat(ctx)) return
    const tail=chat.at(-1),size=chat.length,swipe=tail?.swipe_id
    const current=()=>identity(getCtx())===source && isBoundSingleChat(getCtx()) &&
      st.chat===chat && chat.length===size && chat.at(-1)===tail && tail?.swipe_id===swipe &&
      !opening && !coordinator.isRunning()
    const {inspectSession}=await import('./session-view.mjs')
    if (!current()) return
    const info=recoveryStatus(),draft=selectedDraft(chatId,false)
    const rows=await inspectSession({chat,chatId,card:getCharacterKey(ctx),rulesVersion:RULES_VERSION,
      load:getStaticData,current,valid:validState,
      pending:(i,slot)=>localCandidate.has(slot) || draft?.targetFloor===i})
    if (!rows) return
    rows.push(['恢复状态',info.message || '当前候选没有待处理的本地草稿'])
    return rows
  }

  const backup=createBackupController({st,getCtx,identity,bound:isBoundSingleChat,storeFor,coordinator,acquire,
    canWrite:id=>owner.canWrite(id) && !protectedDrafts.has(identity(getCtx())) && !storeFor()?.draftIssue?.(id),
    opening:()=>opening,unconfirmed:v=>localCandidate.has(v),chronicle,releases,reloadImportedChat})
  syncOwner()
  return {
    turnStatus:progress.status,
    backup,syncOwner,recoveryStatus,exportPending,inspectChat,listPoints,exportPoint,preparePointDownload,
    controlSnapshot,changeControl,
    traceFor(slot){
      const meta=slot?.remake_meta,item=traces.get(meta?.operationId),ctx=getCtx()
      if(item && identity(ctx)===item.owner && ctx.getCurrentChatId?.()===item.chatId &&
          item.candidate===meta.candidateId && st.chat[meta.floor]?.variables?.[meta.swipe]===slot)
        return structuredClone(item.value)
    },
    releases,art,
    getEntryCard() {
      const ctx=getCtx(),card=ctx.characters?.[ctx.characterId]?.data
      if (isBoundSingleChat(ctx) && card?.extensions?.cultivation_remake_opening) return card
    },
    currentRelease() {
      for(let i=st.chat.length-1;i>=0;i--) {
        const msg=st.chat[i],meta=msg?.variables?.[msg.swipe_id??0]?.remake_meta
        if (meta) return effectiveRef(meta)
      }
    },
    cardRelease,
    openingSource() {
      const ref=this.currentRelease()??cardRelease()??releases.defaultId()
      return {ref,preview:async()=>{
        const data=await getStaticData(ref)
        return engineFor(data).preview(data)
      }}
    },
    async startOpening(choices,source,onSaved,release) {
      writable(source)
      const pin=cardRelease()
      if(pin&&release!=null&&pin!==release)throw Error('入口卡版本已变化，请重新打开开局。')
      release??=pin
      if (opening || progress.busy() || coordinator.isRunning() || selectedDraft(source)) throw Error('请先完成当前回合。')
      opening=true
      chronicle.cancel()
      let input
      try {
        notify('正在保存开局…')
        input=await startOpening({st,getStaticData:()=>getStaticData(release),choices,source,canWrite:owner.canWrite})
      } catch(err) {
        notify('开局未确认，请检查聊天。')
        throw err
      } finally {
        opening=false
        onUiUpdate?.()
      }
      // 先关闭全屏页，玩家可看到发言、生成进度和停止按钮。末楼已有输入，复用补回复流程。
      if(!pin)releases?.rememberFirst(st.chat[0]?.variables?.[0]?.remake_meta)
      onSaved?.()
      const pending=()=>isBoundSingleChat(getCtx())&&getCtx().getCurrentChatId?.()===source && st.chat.at(-1)===input
      if (!pending()) return {ok:false,stage:'opening'}
      try {
        return await runFullTurn('')
      } catch(error) {
        // 设定已经回读。失败阶段由原操作报告，不能再次调用开局建档。
        return {ok:false,stage:'opening',error}
      }
    },
    runFullTurn,
    setNpcFollow,
    setFolio,
    previewFolioDelete:request=>manageDelete(request,true),
    deleteFolio:request=>manageDelete(request,false),
    readProfile,
    setProfile,
    interceptGeneration,
    retrySettlementOnly,
    cancelChapters: chronicle.cancel,
    cancel: () => {progress.cancel();return coordinator.cancelActive('用户点击停止')},
    isRunning: () => opening || progress.busy() || coordinator.isRunning(),
    hasPendingDraft: () => Boolean(selectedDraft(getCtx().getCurrentChatId?.() || 'default')),
    pendingNotice,
    // 规划失败信息可能回显尚未登场的工具参数。普通诊断只取已验证的选组，不复用当前楼去解锁其他候选。
    getDiagnostics: () => storeFor().loadDiagnostics(getCtx().getCurrentChatId?.()).map(row=>
      row.stage==='plan'?{...row,summary:(row.summary??'').split('｜',1)[0]+'｜规划未完成'+
        (row.summary?.match(/｜(?:模型|连接配置) · (?:自动选工具|指定工具) · (?:stop|length|tool_calls|content_filter|未知结束原因)$/)?.[0]??'')}:row)
  }
}

async function runSettlementAndCommit({
  ctx, st, chatId, draft, targetMsg,
  session, route, cfg, lock, recoveryStore,
  getLiveProfile, hostSendRequest, notify, job
}) {
  const {targetFloor:targetIndex,targetSwipe,rawProse}=draft
  assertTarget(st,lock,draft,targetMsg)
  const userContent=session.buildSettlementUserMessage(rawProse)
  const conflict=session.storyConflict?.()
  if(conflict){
    const status='PAUSED_HARD_CONFLICT'
    keepDraft(lock,{...draft,status,lastError:conflict})
    notify('正文核对暂停，未结算。'+conflict)
    return {ok:false,status,error:conflict,conflicts:[conflict],elapsedMs:0,reqCount:0,terminalAttempts:0}
  }
  // 先把“核验已开始”写实。若后续两处都写不成，重开也不会把旧草稿误认为未核验。
  const marker=keepDraft(lock,{...draft,status:'SETTLING'})
  if (!marker.persisted) {
    keepDraft(lock,draft)
    throw new TransportError('RECOVERY_UNAVAILABLE','无法持久保存核验进度，已暂停。请先导出草稿，恢复本地存储后再试。')
  }
  notify('结算核验中…')
  lock.settling=true
  const settleRes = await runPlanDToolLoop({
    stage: 'settle',
    route,
    getLiveProfile,
    systemPrompt: PLAN_D_SETTLEMENT_PROMPT,
    userContent,
    tools: session.settlementTools?.()??PLAN_D_SETTLEMENT_TOOLS,
    execTool: (name, args) => session.execSettlementTool(name, args),
    terminalTool: 'submit_settlement',
    sideEffectTools: [],
    maxTurns: 6,
    maxTerminalAttempts: 3,
    maxTokens: draft.presence?.battle?.length>=4||draft.debuts?.length>=4||
      draft.handoffObj?.beats?.length>8 ? 3200 : 1400,
    disableThinking: route.parameters.include_reasoning===false,
    signal: lock.signal,
    guard: lock,
    hostSendRequest,
    onEvent: ev => {
      if(ev.type==='request_start')job.counts.settle=ev.reqCount
      notify(`结算核验中 (${ev.tool || ev.type} · #${ev.reqCount || 0})`)
    }
  })
  lock.assertActive()

  if (settleRes.status !== 'TERMINAL_ACCEPTED') {
    assertTarget(st,lock,draft,targetMsg)
    const issue=settleRes.status==='PAUSED_VALIDATION_FAILED'?settlementIssue(settleRes.errors):undefined
    const failedDraft = session.exportRecoveryDraft({
      chatId,
      targetFloor: targetIndex,
      targetSwipe,
      rawProse,
      status: settleRes.status,
      lastError: issue || settleRes.error || (settleRes.terminalResult?.conflicts || []).join('；')
    })
    keepDraft(lock,failedDraft,marker.recoveryHash)
    notify(`结算已暂停（${settleRes.status}），可点「仅重试结算」`)
    return {
      ok: false,
      status: settleRes.status,
      code: settleRes.code,
      issue,phaseNote:phaseNote('settle',settleRes),
      elapsedMs: settleRes.elapsedMs,
      reqCount: settleRes.reqCount,
      terminalAttempts: settleRes.terminalAttempts,
      conflicts: settleRes.terminalResult?.conflicts || [],
      error: settleRes.error || ''
    }
  }

  // 核验后将重试点前移到保存操作，不再让第三步生成另一份结算。
  // 已通过本地核验的包仍属于原操作。保住结果后，由 persistCandidate 再核对父修订和当前楼层。
  const candidate=session.getCommitCandidate()
  const sent=st.chat[targetIndex-1], prior=st.chat[targetIndex-2]
  if (!session.checkGradeSource(sent?.is_user ? sent.mes : '',prior?.variables?.[prior.swipe_id ?? 0]?.remake_meta?.commitVersion,previousCommittedProse(prior)))
    throw new TransportError('TARGET_CHANGED','人物管理指令或升级依据所在的候选已变动，已中止写入。')
  const ready={chatId,targetFloor:targetIndex,targetSwipe,playerInput:draft.playerInput,
    binding:draft.binding,operationId:draft.operationId,basis:draft.basis,rulesVersion:draft.rulesVersion,recoveryVersion:draft.recoveryVersion,
    baseCommitVersion:draft.baseCommitVersion,memoryParent:draft.memoryParent,
    cleanProse:draft.cleanProse,candidate,status:'PENDING_SAVE'}
  if (!keepDraft(lock,ready,marker.recoveryHash).persisted)
    notify('核验结果仅在本页，正在尝试保存到酒馆，请勿刷新。')
  return persistCandidate({ctx,st,chatId,draft:ready,targetMsg,lock,recoveryStore,notify,settleRes})
}

async function persistCandidate({ctx,st,chatId,draft,targetMsg,lock,recoveryStore,notify,
    settleRes={elapsedMs:0,reqCount:0,terminalAttempts:0}}) {
  assertTarget(st,lock,draft,targetMsg)
  const {candidate,cleanProse,targetFloor:targetIndex,targetSwipe,playerInput}=draft
  // 浏览器空间可能已经恢复，补存前先尝试保住本页唯一的新包。
  if (draft.recoveryHash && recoveryStore.draftStatus?.(chatId,targetIndex,targetSwipe)?.memoryOnly)
    keepDraft(lock,draft)
  if (!validState({stat_data:candidate.finalSave}) || candidate.cleanProse!==cleanProse ||
      candidate.memoryParent!==draft.memoryParent || candidate.textHash!==hashText(cleanProse))
    throw new TransportError('DRAFT_CHANGED','待保存的结算包与当前回复不匹配。')
  decodeStat(candidate.finalSave,null,draft.binding.saveSchema)
  const store = createChatStoreAdapter({ binding:draft.binding, st, ctx, chatId, floor: targetIndex, playerInput, recoveryStore, operationId:draft.operationId })
  const commit = atomicCommit(candidate, {
    targetGuard: { chatId, floor: targetIndex, swipe: targetSwipe, textHash: hashText(cleanProse) },
    store,
    expectedBaseCommitVersion: null,
    panels: candidate.panels
  })

  if (!commit.committed) {
    notify(`落盘保护触发：${commit.reason}`)
    return {
      ok: false,
      status: commit.reason || 'COMMIT_BLOCKED',
      elapsedMs: settleRes.elapsedMs,
      reqCount: settleRes.reqCount,
      terminalAttempts: settleRes.terminalAttempts,
      error: commit.detail || commit.reason
    }
  }

  const slot=()=>targetMsg.variables?.[targetSwipe]
  // 重试同一提交时 atomicCommit 会跳过写入。只在原始校验值证明数值、记忆和面板
  // 一起吻合时，才从已核验的待保存包补回缺失的面板。不能借重试覆盖其他候选。
  const saved=slot(), meta=saved?.remake_meta
  localCandidate.add(saved)
  if (commit.alreadyCommitted && meta?.statHash && meta.panels==null && candidate.panels &&
      meta.floor===targetIndex && meta.swipe===targetSwipe && meta.textHash===candidate.textHash &&
      stateHash({...saved,remake_meta:{...meta,panels:candidate.panels}})===meta.statHash) {
    meta.panels=structuredClone(candidate.panels)
  }
  const matchesPackage=()=>validState(slot()) && sameReceipt(slot(),draft)
  if (!matchesPackage()) throw new TransportError('SAVE_READBACK_MISMATCH','提交后的存档或面板缺失，已保留待保存包。')
  // 和本次结算同一次保存，整理失败不丢失本轮。准备期间允许用户切换聊天。
  let history,notice=''
  try {
    history=await prepareHistory(st.chat,{metadata:ctx.chatMetadata??st.chat_metadata,guard:lock.assertActive})
  } catch {
    lock.assertActive()
    notice=' · 历史整理暂停，旧存档已保留'
  }
  assertTarget(st,lock,draft,targetMsg)
  if(slot()!==saved || !matchesPackage())throw new TransportError('TARGET_CHANGED','整理期间本轮候选已变化。')
  try {
    if(history)lock.lineage.applyHistory(history)
    assertTarget(st,lock,draft,targetMsg)
    if (!unconfirmed.has(targetMsg)) unconfirmed.set(targetMsg,new Set())
    unconfirmed.get(targetMsg).add(draft.operationId)
    await saveChat(st)
    assertTarget(st,lock,draft,targetMsg)
    if (slot()?.remake_meta?.commitVersion !== commit.commitVersion || !matchesPackage()) {
      throw new TransportError('SAVE_READBACK_MISMATCH', '保存后楼层 commitVersion 核对失败，请检查存档。')
    }
  } catch(err) {
    if (err.code==='SAVE_FAILED') unconfirmed.get(targetMsg)?.delete(draft.operationId)
    history?.rollback()
    throw err
  }
  unconfirmed.get(targetMsg)?.delete(draft.operationId)
  localCandidate.delete(saved)
  if(history){
    const mb=(history.bytes/1e6).toFixed(1)
    if(history.bytes>=BUDGET)notice=' · 存档约 '+mb+' MB，'+(history.bytes>=MAX_BYTES?'已达 200 MB，':'')+'请尽快备份并分卷，正文与回执已保留'
    else if(history.expired && history.keep<HISTORY_LIMIT)notice=' · 存档约 '+mb+' MB，可回退最近 '+history.keep+' 条回复'
  }

  return finishCommit({st,draft,recoveryStore,commit,notify,notice,settleRes})
}

function finishCommit({st,draft,recoveryStore,commit,notify,notice='',settleRes={elapsedMs:0,reqCount:0,terminalAttempts:0}}) {
  const {chatId,targetFloor:targetIndex,targetSwipe,cleanProse}=draft
  // 保存已确认。清理或显示失败均不再走核验和提交。
  let panelRendered=false
  try {
    if (!recoveryStore.clearDraft(chatId,targetIndex,targetSwipe,draft.operationId,draft.binding.candidateId)?.persisted)
      notice+=' · 暂存未清理，重开后可核对原回执'
  } catch { notice+=' · 暂存未清理，请核对原回执' }
  try {
    const msg=st.chat[targetIndex]
    const mesEl = document.querySelector(`.mes[mesid="${targetIndex}"] .mes_text`)
    panelRendered=renderProseWithBattlePanels(mesEl,cleanProse,msg.name || DEFAULT_SLICE_SCENE.characterName,
      targetIndex,msg.variables[targetSwipe].remake_meta.panels,st.messageFormatting,st.chat[0]?.extra?.remakePortrait)
    paintGrowthPortraits(mesEl,msg.variables[targetSwipe],st.chat[0]?.extra?.remakePortrait,draft.basis?.identity)
    更新战场(st.chat)
  } catch { notice+=' · 面板显示失败，重新打开聊天可重绘' }
  notify(`已落盘 (${commit.verdict} · #${commit.commitVersion.slice(0, 6)})`+notice)

  return {
    ok: true,
    status: 'COMMITTED',
    notice:(commit.alreadyCommitted?'已核对原回执，无需再次结算。':'已完成，当前候选已保存。')+notice,
    verdict: commit.verdict,
    commitVersion: commit.commitVersion,
    alreadyCommitted: commit.alreadyCommitted,
    panelRendered,
    elapsedMs: settleRes.elapsedMs,
    reqCount: settleRes.reqCount,
    terminalAttempts: settleRes.terminalAttempts,
    usage: settleRes.usage
  }
}
