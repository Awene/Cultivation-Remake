// 一次行动可以跨页面恢复。会话代次只在本页有效，父楼修订和操作 ID 随草稿保存。
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { 标准 as stableJson } from '../lib/inventory/generate.mjs'
import { assertBinding, checkSnapshot, stateHash } from './snapshot.mjs'
import { TransportError } from './transport.mjs'

export { operationId } from './snapshot.mjs'

export function parentBasis(chat,floor,identity) {
  const msg=chat[floor], swipe=msg?.swipe_id??0, slot=msg?.variables?.[swipe], meta=slot?.remake_meta
  return Object.freeze({identity,floor,swipe,commitVersion:meta?.commitVersion??null,
    statHash:meta?.statHash??(meta && slot.stat_data ? stateHash(slot) : null),
    candidateId:meta?.candidateId??null,bindingHash:meta?.bindingHash??null,
    textHash:hashText(msg?.mes??'')})
}

export function checkBasis(chat,floor,identity,basis) {
  const live=parentBasis(chat,floor,identity)
  const msg=chat[floor],slot=msg?.variables?.[live.swipe]
  if (!basis || Object.keys(live).some(key=>basis[key]!==live[key]) ||
      msg?.is_user || msg?.is_system || slot?.remake_expired || slot?.remake_pending)
    throw new TransportError('TARGET_CHANGED','角色、父楼修订或历史候选已改变，请回到原进度。')
}

export const draftHash=draft=>hashText(stableJson(draft))

export function checkDraft(draft,rulesVersion) {
  const {recoveryHash,...body}=draft
  if (recoveryHash!==draftHash(body))
    throw new TransportError('DRAFT_CHANGED','本轮结算草稿校验失败，请保留原件。')
  if (!draft.binding || draft.recoveryVersion!==1 || !draft.basis || !draft.operationId || draft.rulesVersion!==(draft.binding.manifestHash?draft.binding.rulesVersion:rulesVersion) ||
      draft.baseCommitVersion!==draft.basis.commitVersion || !!draft.candidate!==(draft.status==='PENDING_SAVE'))
    throw new TransportError('DRAFT_VERSION','草稿缺少原始修订依据或版本不兼容，请先导出，回到已确认的候选。')
  assertBinding(draft.binding,rulesVersion)
}

// 仅凭相同 commitVersion 不能认领别的操作，也不能把玩家后续校改当成本次回执。
export function sameReceipt(slot,draft) {
  const meta=slot?.remake_meta
  try { checkSnapshot(meta,draft.rulesVersion,draft.binding) } catch { return false }
  if (!meta?.commitVersion || meta.candidateId!==draft.binding?.candidateId || meta.revision!==0 ||
      meta.parentCandidateId!==draft.binding?.parentCandidateId || meta.parentRevision!==draft.binding?.parentRevision ||
      slot.remake_pending || slot.remake_expired || !slot.stat_data ||
      meta.operationId!==draft.operationId || meta.floor!==draft.targetFloor || meta.swipe!==draft.targetSwipe ||
      meta.memoryParent!==draft.memoryParent || meta.textHash!==hashText(draft.cleanProse) ||
      meta.inputHash!==hashText(draft.playerInput) || meta.statHash!==stateHash(slot)) return false
  const c=draft.candidate
  if (!c) return true
  return meta.commitVersion===c.commitVersion && meta.verdict===c.verdict &&
    meta.statHash===stateHash({stat_data:c.finalSave,remake_meta:c}) &&
    ['panels','memoryDelta','chapterOrigin','chapterPosition','autoRepairs','fallbackChanges','softDriftNotes']
      .every(k=>stableJson(meta[k]??null)===stableJson(c[k]??null))
}
