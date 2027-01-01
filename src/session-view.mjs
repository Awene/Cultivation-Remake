// 在玩家展开时才检查随附资料。只解码最近一个完整快照，不开轮、不解压整段历史。
import { selected } from '../ui/status/read.mjs'
import { checkLineage, contentReference, effectiveRef } from './snapshot.mjs'
import { readStat } from './history.mjs'
import { readMemoryBranch } from '../lib/memory/branch.mjs'

export async function inspectSession({chat,chatId,card,rulesVersion,load,current,pending,valid}) {
  const index=chat.findLastIndex(m=>m?.variables?.[m.swipe_id??0]?.remake_meta)
  const selectedMeta=chat[index]?.variables?.[chat[index]?.swipe_id??0]?.remake_meta
  let content,ref
  try {
    const data=await load(effectiveRef(selectedMeta)),{rawGraph,loreDomains,hanPreset,hanLore,npcCatalog}=data
    ref=contentReference(data,rulesVersion)
    content=rawGraph?.nodes?.length && loreDomains?.length && hanPreset && hanLore && npcCatalog?.length ?
      '插件随附 '+loreDomains.length+' 州、'+npcCatalog.length+' 名人物' :
      '随附资料不完整，请检查插件数据'
  } catch { content='随附资料读取失败。已核验的包仍可直接补存。' }
  if (!current()) return
  let last,first,count=0
  for (let i=chat.length-1;i>=0;i--) {
    const slot=selected(chat,i)
    if (!slot || slot.remake_expired || pending(i,slot)) continue
    last??={slot,i,hash:slot.remake_meta.statHash}
    first=i
    count++
  }
  const floor=chat.findLastIndex(m=>m && !m.is_user && !m.is_system)
  const msg=chat[floor],swipe=msg?.swipe_id??0,slot=msg?.variables?.[swipe]
  const at=floor<0?'尚未开篇':'楼 '+floor+' · 候选 '+(swipe+1)
  let snapshot='尚无可核对的快照'
  if (last) {
    try {
      const stat=await readStat(last.slot)
      if (!valid(last.slot,stat)) throw Error()
      readMemoryBranch(chat,last.i+1,{index:false})
      checkLineage(chat,last.i+1,rulesVersion,ref)
      snapshot='楼 '+last.i+' · 候选 '+(last.slot.remake_meta.swipe+1)+' · '+
        (last.hash?'修订 '+last.hash.slice(0,6):'旧档缺修订值')
    } catch {snapshot='楼 '+last.i+' 的快照或历史来源未通过校验'}
    if (selected(chat,last.i)!==last.slot || last.slot.remake_meta.statHash!==last.hash) return
  }
  if (!current()) return
  return [
    ['当前聊天',card+' · '+chatId],
    ['查看位置',at+(slot?.remake_expired?' · 已过期，仅可回看':'')],
    ['当前规则',(selectedMeta?.rulesVersion??rulesVersion).replace(/^plan-d-/i,'')+' · 开发版'],
    ['内容来源',content],
    ['存档格式',last?.slot.remake_meta.saveSchema ?
      '快照 v'+last.slot.remake_meta.saveSchema+' · '+String(last.slot.remake_meta.releaseId).replace('plan-d-','').slice(0,19)+' · '+String(last.slot.remake_meta.contentSetId).slice(0,17)+
      ' · 管理修订 '+last.slot.remake_meta.revision : last?'开发旧档，未锁定发行组合':'尚无快照'],
    ['最近可核对快照',snapshot],
    ['回退范围',count?'楼 '+first+' 至 '+last.i+' 之间有 '+count+' 条选中回复带快照，回退时逐条校验':'没有可选快照']
  ]
}
