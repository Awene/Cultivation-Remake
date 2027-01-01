// 里程碑只精选双方知情、该人物实际参与的旧事。持久化增量，合并时保留每条来源。
const budgets=new Map([['重要人物',{count:5,chars:200}],['核心人物',{count:10,chars:400}]])

export const milestoneEligible=grade=>budgets.has(grade)

export const milestoneSchema={
  type:'array',description:'仅为本轮出场的重要或核心人物精选与主角共有的经历。没有值得长期记的事就省略。',
  items:{type:'object',properties:{
    npcId:{type:'string'},
    newEvent:{type:'integer',minimum:1,maximum:2,description:'引用本轮 addEvents 的序号，从 1 开始。与 eventId 二选一。'},
    eventId:{type:'string',description:'补选当前分支中已核实的旧事件 ID。'},
    mergeIds:{type:'array',items:{type:'string'},description:'合并该人物已列出的里程碑 ID。只合并旧条目时至少两条。'},
    text:{type:'string',description:'仅合并时填写。简述各来源共同构成的经历，保留辨识度高的细节，不另编事实。'}
  },required:['npcId'],additionalProperties:false}
}

function shared(ev,id,floor) {
  return ev && ev.status!=='corrected' && !(ev.floor>floor) &&
    Array.isArray(ev.participants) && ev.participants.includes(id) &&
    Array.isArray(ev.knownBy) && ev.knownBy.includes('player') && ev.knownBy.includes(id)
}

const clean=text=>typeof text==='string' && text.trim() && !/[<>\r\n]/.test(text)
const lengthOf=rows=>rows.reduce((n,row)=>n+row.text.length,0)
function validRows(rows,id,events,floor) {
  return rows.filter(m=>m?.id && clean(m.text) && !(m.floor>floor) &&
    Array.isArray(m.eventIds) && m.eventIds.length && m.eventIds.every(e=>shared(events.get(e),id,floor)))
}

// 降级只收窄展示范围，未展示的旧条目仍在本分支，恢复等级时可重新取用。
function windowFor(rows,limit) {
  let left=limit.chars
  const selected=[]
  for (let i=rows.length-1;i>=0 && selected.length<limit.count;i--) {
    if (rows[i].text.length>left) continue
    selected.unshift(rows[i])
    left-=rows[i].text.length
  }
  return selected
}

export function milestonesFor(mem,id,grade) {
  const limit=budgets.get(grade)
  const rows=mem?.archive?.npcMilestones?.[id]
  if (!limit || !Array.isArray(rows)) return []
  const visible=validRows(rows,id,mem.eventById,mem.archive.currentFloor)
  return windowFor(visible,limit)
}

// 状态另读事件账本，避免把回忆中的承诺当成仍欠。更新备注不自动交给正文。
export function milestoneText(mem,row) {
  const flags=new Set(row.eventIds.map(id=>mem.eventById.get(id)?.status))
  const labels=[flags.has('fulfilled') && '已履行',flags.has('expired') && '已失效'].filter(Boolean)
  if (!labels.length) return row.text
  return row.text+'（'+(row.eventIds.length>1?'含'+labels.join('、')+'的旧事，勿据此推定仍有欠约':labels[0])+'）'
}

export function milestoneContext(mem,people,review=false) {
  const lines=[]
  for (const {id,name,grade} of people) {
    const limit=budgets.get(grade)
    if (!limit) continue
    const rows=milestonesFor(mem,id,grade)
    if (!review && !rows.length) continue
    const used=rows.length+'/'+limit.count+'条，'+lengthOf(rows)+'/'+limit.chars+'字'
    lines.push(name+' ['+id+'] '+grade+(review?'（已占 '+used+'，按核验后的等级提交）':''))
    for (const m of rows) lines.push('- '+(review?m.id+' ':'')+milestoneText(mem,m))
  }
  return lines.length ? ['## 与主角的共同经历（只记当时，当前状态查事件账本）\n'+lines.join('\n')] : []
}

// 新增只引用一个原始事件。合并只保存新摘要及被合并的 ID，重放时还原全部来源。
function apply(rows,op) {
  const prior=rows.filter(m=>op.mergeIds.includes(m.id))
  if (prior.length!==op.mergeIds.length) return null
  const ids=prior.flatMap(m=>m.eventIds)
  if (op.eventId) ids.push(op.eventId)
  const next=rows.filter(m=>!op.mergeIds.includes(m.id))
  next.push({id:op.id,floor:op.floor,text:op.text,eventIds:[...new Set(ids)]})
  return next
}

export function replayMilestones(byNpc,ops) {
  if (!Array.isArray(ops)) return
  for (const op of ops) {
    if (!op?.npcId || !op.id || !Array.isArray(op.mergeIds) || !clean(op.text)) continue
    const next=apply(byNpc.get(op.npcId) ?? [],op)
    if (next) byNpc.set(op.npcId,next)
  }
}

export function stageMilestones(list,{mem,save,appeared,newEvents,updatedEvents,floor,swipe}) {
  if (!Array.isArray(list)) throw Error('milestones 应为数组')
  if (!list.length) return []
  const events=new Map(mem?.eventById)
  for (const update of updatedEvents) {
    const old=events.get(update.id)
    if (!old) continue
    events.set(update.id,{...old,status:update.status ?? old.status,
      knownBy:[...(old.knownBy ?? []),...(update.addKnownBy ?? [])]})
  }
  const groups=new Map(),ops=[]
  for (const [i,input] of list.entries()) {
    const {npcId,newEvent,eventId,mergeIds=[],text}=input ?? {}
    const npc=Object.values(save.人物).find(p=>p.人物ID===npcId && p.npc信息)
    const limit=budgets.get(npc?.npc信息.重要性)
    if (!limit || !appeared.includes(npcId)) throw Error('仅限本轮出场且核验后仍为重要或核心的人物，未达条件只保留事件。')
    if (Object.keys(input).some(k=>!['npcId','newEvent','eventId','mergeIds','text'].includes(k)))
      throw Error('只能新增或合并里程碑，不可删除、覆盖或改写来源。')
    if (!groups.has(npcId)) {
      const old=validRows(mem?.archive?.npcMilestones?.[npcId] ?? [],npcId,events,floor)
      groups.set(npcId,{limit,rows:windowFor(old,limit),used:new Set(old.flatMap(m=>m.eventIds))})
    }
    const group=groups.get(npcId)
    if (!Array.isArray(mergeIds) || new Set(mergeIds).size!==mergeIds.length ||
        mergeIds.some(id=>!group.rows.some(m=>m.id===id) || ops.some(op=>op.id===id)))
      throw Error('mergeIds 只能选该人物本轮列出的旧里程碑，每条只能合并一次。')
    if (newEvent!==undefined && eventId!==undefined) throw Error('newEvent 和 eventId 只能选一项。')
    const hasEvent=newEvent!==undefined || eventId!==undefined
    if (!hasEvent && mergeIds.length<2) throw Error('新增要指定来源，纯合并至少选择两条旧里程碑。')
    const ev=newEvent!==undefined ? (Number.isInteger(newEvent) && newEvents[newEvent-1]) : events.get(eventId)
    if (hasEvent && (!shared(ev,npcId,floor) || group.used.has(ev.id)))
      throw Error('来源须为该人物参与、主角与该人物均知情且未被精选或更正的事件。newEvent 从 1 开始。')
    if (ev) group.used.add(ev.id)
    if (!mergeIds.length && text!==undefined && text!==ev.summary) throw Error('单条直接沿用事件摘要，省略 text。')
    const summary=mergeIds.length ? text : ev.summary
    if (!clean(summary)) throw Error('合并须提供单行纯文本 text，涵盖选中的旧事。')
    const op={id:'ms_f'+floor+'_s'+swipe+'_'+(i+1),floor,npcId,mergeIds:[...mergeIds],
      ...(ev && {eventId:ev.id}),text:summary.trim()}
    group.rows=apply(group.rows,op)
    ops.push(op)
  }
  for (const [id,{rows,limit}] of groups) {
    if (rows.length>limit.count || lengthOf(rows)>limit.chars)
      throw Error(id+' 精选上限 '+limit.count+' 条、'+limit.chars+' 字，请合并相关经历或只保留原始事件。')
  }
  return ops
}
