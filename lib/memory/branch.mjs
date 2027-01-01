// 已提交的聊天候选是事件来源。索引仅在当前回合重建，不向每一楼写入全量历史。
import { hashText } from '../settlement/mvu-commit.mjs'
import { chapterPosition, readChapters } from './chapters.mjs'
import { replayMilestones } from './milestones.mjs'

const cached = new WeakMap()
function sourceKey(msg,meta,floor,swipe,parent) {
  // 同一聊天的长正文只在首次读取或改文后重新计算。切换上游候选时重新核验后续来源。
  const old=cached.get(msg)
  const {commitVersion,textHash}=meta
  if (old && old.floor===floor && old.swipe===swipe && old.version===commitVersion &&
      old.text===msg.mes && old.hash===textHash && old.parent===parent) return old.key
  if (typeof msg.mes!=='string' || hashText(msg.mes)!==textHash) return null
  const key=hashText(JSON.stringify([parent,floor,swipe,commitVersion,textHash]))
  cached.set(msg,{floor,swipe,parent,version:commitVersion,text:msg.mes,hash:textHash,key})
  return key
}

function replay(events,delta,prose) {
  for (const raw of delta?.newEvents ?? []) {
    if (!raw?.id || !raw.summary || events.has(raw.id)) continue
    const ev={...raw,knownBy:Array.isArray(raw.knownBy)?[...new Set(raw.knownBy)]:[]}
    // 引文只取创建事件时核实过的那一句，不回填同楼其他人物的私事。
    if (!ev.quote || !prose.includes(ev.quote)) delete ev.quote
    events.set(ev.id,ev)
  }
  for (const update of delta?.updatedEvents ?? []) {
    const ev=events.get(update?.id)
    if (!ev) continue
    if (update.status) ev.status=update.status
    if (update.note) ev.note=update.note
    if (Array.isArray(update.addKnownBy) && update.quote && prose.includes(update.quote))
      ev.knownBy=[...new Set([...ev.knownBy,...update.addKnownBy])]
  }
}

// end 为本轮玩家消息的下标，恢复结算时同样排除正在处理的回复。
export function readMemoryBranch(chat,end=chat.length,{index=true,summarize=false,canRead=null}={}) {
  const events=new Map()
  const milestones=new Map()
  const rows=[]
  let key=null
  for (let i=0;i<end;i++) {
    const msg=chat[i]
    if (!msg || msg.is_user || msg.is_system) continue
    const swipe=msg.swipe_id ?? 0
    const meta=msg.variables?.[swipe]?.remake_meta
    if (!meta?.commitVersion) continue
    if (meta.swipe!==swipe || (meta.floor!=null && meta.floor!==i)) continue
    // 旧版没有父分支标记，只读取当前选中、正文仍匹配的候选。
    if (Object.hasOwn(meta,'memoryParent') && meta.memoryParent!==key)
      throw Error('第 '+i+' 楼与前面的已选候选不属于同一分支，请从分歧处继续或切回原候选。')
    if (meta.inputHash) {
      const input=chat[i-1]
      if (!input?.is_user || input.is_system || hashText(input.mes)!==meta.inputHash)
        throw Error('第 '+i+' 楼对应的玩家行动已变更，请恢复原消息或切回相应候选。')
    }
    const next=sourceKey(msg,meta,i,swipe,key)
    if (!next) continue
    key=next
    if (index) {
      replay(events,meta.memoryDelta,msg.mes)
      replayMilestones(milestones,meta.memoryDelta?.milestones)
    }
    // 旧版从相应楼层的 MVU 取值。新版的分章依据可独立于完整回溯快照保留。
    if (index || summarize) rows.push({msg,meta,key,floor:i,swipe,
      position:meta.chapterPosition ?? chapterPosition(msg.variables[swipe].stat_data),
      paired:Boolean(chat[i-1]?.is_user && !chat[i-1].is_system)})
  }
  const {archive,pending}=readChapters(rows,{summarize})
  // 只有前台规划需要原文。索引只记已核验的助手楼号，实际读取时再核对活动分支。
  const floors=canRead && new Set(rows.filter(({paired,meta,floor,swipe,msg})=>
    paired && meta.floor===floor && meta.inputHash && Object.hasOwn(meta,'memoryParent') &&
    !msg.variables[swipe].remake_pending).map(r=>r.floor))
  const readFloor=floors && {
    has:floor=>floors.has(floor),
    get(floor) {
      if (!floors.has(floor) || !canRead() || chat.length!==end ||
          readMemoryBranch(chat,end,{index:false}).key!==key) return
      const msg=chat[floor], slot=msg.variables?.[msg.swipe_id??0]
      if (!slot?.remake_meta?.inputHash || slot.remake_pending) return
      return {floor,text:msg.mes}
    }
  }
  return {key,archive:{events:[...events.values()],npcMilestones:Object.fromEntries(milestones),...archive},
    ...(readFloor && {readFloor}),
    ...(summarize && {pending})}
}
