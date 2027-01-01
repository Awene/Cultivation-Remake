// 只复制所选分支。保留原坐标，不能为导出把候选改成 0，否则记忆父键会改变。
import { readMemoryBranch } from '../lib/memory/branch.mjs'
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { readStat,hasSnapshot } from './history.mjs'
import { classifyStat,decodeStat } from './save-codec.mjs'
import { checkLineage,stateHash,contentReference,effectiveRef } from './snapshot.mjs'

export function pointChoices(chat,pending) {
  const choices=[]
  for (let i=chat.length-1;i>=0;i--) {
    const m=chat[i],s=m?.swipe_id??0,v=m?.variables?.[s],a=v?.remake_meta
    if (m && !m.is_user && !m.is_system && !v?.remake_pending && !v?.remake_expired &&
        a?.commitVersion && hasSnapshot(v) && !pending(i,v))
      choices.push({floor:i,swipe:s,id:a.candidateId,revision:a.bindingHash??a.statHash})
  }
  return choices
}

function capture(chat,floor,pending) {
  const rows=[]
  for(let i=0;i<=floor;i++) {
    const m=chat[i],s=m?.swipe_id??0,v=m?.variables?.[s]
    if (typeof m?.mes!=='string' || v?.remake_pending || (v && pending(i,v)))
      throw Error('分支中有缺失或未确认的回复。')
    const row={mes:m.mes,is_user:!!m.is_user,is_system:!!m.is_system,swipe_id:s}
    if (i===0 && m.extra?.remakePortrait)row.extra={remakePortrait:m.extra.remakePortrait}
    if (v?.remake_meta) {
      const {remake_meta,stat_data,remake_gzip,remake_expired}=v
      row.variables={[s]:{remake_meta,stat_data,remake_gzip,remake_expired}}
    }
    rows.push(row)
  }
  return JSON.stringify(rows)
}

export async function makePoint({chat,choice,pending,current,load,rulesVersion,verify}) {
  const {floor,swipe,id,revision}=choice
  if (!pointChoices(chat,pending).some(c=>c.floor===floor && c.swipe===swipe && c.id===id && c.revision===revision))
    throw Error('所选快照已变化，请重新选择。')
  const selected={floor,swipe,id,revision}
  const source=capture(chat,floor,pending),rows=JSON.parse(source)
  const slot=rows[floor].variables[swipe],meta=slot.remake_meta
  let issue,format
  try {
    checkLineage(rows,rows.length,rulesVersion)
    readMemoryBranch(rows,rows.length,{index:false})
    for (const [i,row] of rows.entries()) {
      const m=row.variables?.[row.swipe_id]?.remake_meta
      if (m && (m.floor!==i || m.swipe!==row.swipe_id || m.textHash!==hashText(row.mes)))
        throw Error('分支坐标或正文不符。')
    }
    const raw=await readStat(slot)
    if (!meta.statHash || stateHash({...slot,stat_data:raw})!==meta.statHash) throw Error('目标快照校验不符。')
    format=classifyStat(raw,meta.saveSchema)
    const data=await load(effectiveRef(meta))
    if (meta.saveSchema) checkLineage(rows,rows.length,rulesVersion,contentReference(data,rulesVersion))
    decodeStat(raw,data,meta.saveSchema)
    // 脱离宿主调用本模块时，正式快照也须核对全部祖先。旧开发档仍按 S2 检查可读性。
    if(!verify && meta.manifestHash){
      const {validateRestoreRows}=await import('./backup-graph.mjs')
      const {prepareBackupBlocks}=await import('./backup-file.mjs')
      const copy=structuredClone(rows)
      const blocks=await prepareBackupBlocks(copy,()=>{})
      await validateRestoreRows(copy,{point:true,load,blocks})
    }
  } catch (e) {
    issue=e?.code??'UNVERIFIED'
  }
  const point={kind:'remake-point',version:1,selected,format,issue,verified:!issue,chat:rows}
  const check=()=>{
    if(!current() || capture(chat,floor,pending)!==source) throw Error('聊天已改变，请重新选择恢复点。')
  }
  check()
  if(point.verified && verify){
    // 正式入口以最终封装结果为准。切聊天、取消和宿主异常必须中止，不降级成下载。
    if(!await verify(point)){
      point.verified=false
      point.issue='UNVERIFIED'
    }
    check()
  }
  return point
}
