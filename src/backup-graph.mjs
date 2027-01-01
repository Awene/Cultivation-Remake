// 只核验副本。不读宿主、不创建角色、不重放战斗或结算。
import {assertRelicTransition} from './relic-transition.mjs'
import {validateControls} from './control-data.mjs'
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { chapterPosition } from '../lib/memory/chapters.mjs'
import { readMemoryBranch } from '../lib/memory/branch.mjs'
import { 时间戳 } from '../lib/growth/clock.mjs'
import { boundedStat } from './backup-file.mjs'
import { isFolioField } from './folio-edit.mjs'
import { classifyStat, checkReferences } from './save-codec.mjs'
import { verifyFolioChanges, assertBinding, assertParent, checkSnapshot, contentReference, effectiveRef, legacyMeta, rebindParent, stateHash } from './snapshot.mjs'

const points=new WeakMap()
const text=v=>typeof v==='string' && !!v.trim()
const count=v=>Number.isSafeInteger(v) && v>=0
const record=v=>v && typeof v==='object' && !Array.isArray(v)
const fail=message=>{throw Object.assign(Error(message),{code:'INVALID_BACKUP',publicMessage:message})}
const allowed=(obj,names)=>Object.keys(obj).every(k=>names.includes(k))
// 与 memory/branch.mjs 的 sourceKey 同口径，每个候选只计算一次，包含宿主坐标。
const branchKey=m=>hashText(JSON.stringify([m.memoryParent,m.floor,m.swipe,m.commitVersion,m.textHash]))

function verifyChapter(stat,meta,parent,time) {
  const position=chapterPosition(stat)
  // 分章记录的是回合提交时的位置。按修订逆序核对校录前的时间和境界，
  // 下一楼仍以校录后的时间作为父楼时间。
  let committedTime=time
  for(const change of meta.changes.slice().reverse()){
    if(change.kind!=='folio'||change.subject!=='player')continue
    for(const {path,before,after} of change.fields){
      if(path==='时地.时间'){
        if(!before.present||!after.present||时间戳(after.value)!==committedTime)fail('校录时间与快照不符。')
        committedTime=时间戳(before.value)
        position.year=before.value.年
      }else if(path==='修炼进度'){
        if(!before.present||!after.present||after.value?.大境界!==position.era)fail('校录境界与快照不符。')
        position.era=before.value?.大境界
      }
    }
  }
  if(parent?.time>committedTime)fail('候选时间早于父楼。')
  if(meta.chapterPosition && Object.keys(position).some(k=>position[k]!==meta.chapterPosition[k]))
    fail('分章的年份、世界或境界与快照不符。')
}

function verifyState(stat,meta,places,parent,operations) {
  classifyStat(stat,meta.saveSchema)
  if(stat.人物表模式&&!parent?.managedRoster&&!meta.changes.some(c=>c.kind==='folio-delete'&&c.fields[0].after.value.npcs))
    fail('本局人物表缺少删除修订或父楼依据。')
  checkReferences(stat)
  const time=时间戳(stat.时间)
  const hero=stat.玩家名??'沈青舟'
  if(parent?.hero && hero!==parent.hero)fail('分支主角与父楼不符。')
  // hero 仅在有过可核验快照时存在。过期楼沿父链传递最后已知依据，不推测缺失状态。
  if(parent?.hero){
    try{assertRelicTransition(parent.relic,stat.天地灵宝)}catch(e){fail(e.message)}
  }
  if(!places.has(stat.地点.节点))fail('所在地点未收录在本局图谱。')
  const people=new Set(['player'])
  for(const [name,p] of Object.entries(stat.人物)) {
    if(name!==hero) {
      if(people.has(p.人物ID))fail('人物身份重复。')
      people.add(p.人物ID)
    }
    const h=p.持有
    if(!count(h.灵石) || !Object.values(h.物品).every(count) ||
       Object.entries(p.资源池).some(([k,v])=>k.endsWith('损失') && !(Number.isFinite(v) && v>=0)))
      fail('人物资源或库存数量无效。')
    for(const id of Object.values(p.战斗配装?.装备栏??{}))
      if(id && !Object.hasOwn(h.装备,id))fail('穿戴的装备未归此人持有。')
  }
  verifyChanges(meta,operations,people)
  // 仅在本楼的历史事件中承认这些引用，不把已删人物传入当下的存档。
  for(const id of verifyFolioChanges(meta,people))people.add(id)
  verifyChapter(stat,meta,parent,time)
  return {time,hero,people,relic:stat.天地灵宝,managedRoster:!!stat.人物表模式}
}

function verifyChanges(meta,operations,people) {
  let last,upgraded=false
  for(const change of meta.changes) {
    if(!text(change?.operationId) || operations.has(change.operationId) || change.effective!=='after' ||
       !['follow','profile','folio','upgrade','control','folio-delete','folio-summary'].includes(change.kind) || !text(change.subject) ||
       people && !people.has(change.subject) || !Array.isArray(change.fields) || !change.fields.length ||
       !text(change.previousHash) || !text(change.nextHash) || last && change.previousHash!==last)
      fail('人物修订记录重复、断裂或来源不明。')
    const seen=new Set()
    if(change.kind==='upgrade') {
      const field=change.fields[0]
      if(upgraded || !meta.nextRelease || change.subject!=='player' || change.fields.length!==1 ||
         change.previousHash!==change.nextHash || field?.path!=='releaseId' ||
         field.before?.present!==true || field.before.value!==meta.releaseId ||
         field.after?.present!==true || field.after.value!==meta.nextRelease.releaseId)
        fail('副本迁移记录与来源、目标或状态不符。')
      upgraded=true
    } else if(change.kind!=='folio-delete'&&change.kind!=='folio-summary')for(const field of change.fields) {
      const {path,before,after}=field??{}
      if(!text(path) || seen.has(path) || typeof before?.present!=='boolean' || typeof after?.present!=='boolean' ||
        !(change.kind==='control'?change.subject==='player'&&path==='本局管理':
          change.kind==='folio'?isFolioField(change.subject==='player',path):
          change.kind==='follow'?path==='npc信息.特别关注':
          path==='体质.元阴' || path==='体质.元阳' || path.startsWith('私密档案.')))
        fail('人物修订字段不符。')
      seen.add(path)
    }
    last=change.nextHash
    operations.add(change.operationId)
  }
  if(upgraded!==!!meta.nextRelease)fail('缺少副本迁移依据。')
  if(last && last!==meta.statHash)fail('末次修订与候选状态不符。')
}

// 用深度优先遍历和撤销表核对来源。相邻分支可以有同名旧事件，不能互相引用。
function verifyEvents(roots) {
  const events=new Map(),milestones=new Map()
  const statuses=['active','fulfilled','expired','corrected']
  const stack=[...roots]
  while(stack.length) {
    const node=stack.pop()
    if(node.undo) {
      for(const revert of node.undo.reverse())revert()
      continue
    }
    const {meta:m,prose,people}=node
    const undo=[]
    const d=m.memoryDelta
    if(!Array.isArray(d?.newEvents) || !Array.isArray(d.updatedEvents) ||
       (d.milestones!==undefined && !Array.isArray(d.milestones)))fail('事件账本缺失或格式错误。')
    const persons=ids=>Array.isArray(ids) && new Set(ids).size===ids.length &&
      ids.every(id=>text(id) && (!people || people.has(id)))
    const quote=q=>text(q) && prose.includes(q)
    const updates=new Set()
    for(const u of d.updatedEvents) {
      const prior=events.get(u?.id)
      if(!prior || updates.has(u.id) || (u.status!==undefined && !statuses.includes(u.status)) ||
         (!u.status && !u.addKnownBy?.length) ||
         (u.addKnownBy!==undefined && (!persons(u.addKnownBy) || !quote(u.quote) ||
           prior.status==='corrected' || u.status==='corrected' || u.addKnownBy.some(id=>prior.knownBy.has(id)))))
        fail('事件更新引用了分支外的旧事、人物或引文。')
      updates.add(u.id)
      const status=prior.status
      prior.status=u.status??status
      for(const id of u.addKnownBy??[])prior.knownBy.add(id)
      undo.push(()=>{
        prior.status=status
        for(const id of u.addKnownBy??[])prior.knownBy.delete(id)
      })
    }
    // 事件中的 swipe 是生成时种子。酒馆删候选或恢复单支时可以与当前下标不同。
    for(const [index,ev] of d.newEvents.entries()) {
      if(ev?.floor!==m.floor || !count(ev.swipe) || ev.id!=='evt_f'+m.floor+'_s'+ev.swipe+'_'+(index+1) ||
         events.has(ev.id) || !text(ev.summary) || !statuses.includes(ev.status) ||
         !persons(ev.knownBy) || !persons(ev.participants) ||
         ev.quote!==undefined && !quote(ev.quote))fail('事件来源、人物或引文与候选不符。')
      events.set(ev.id,{participants:new Set(ev.participants),knownBy:new Set(ev.knownBy),status:ev.status})
      undo.push(()=>events.delete(ev.id))
    }
    for(const op of d.milestones??[]) {
      const ev=events.get(op?.eventId)
      if(op?.floor!==m.floor || !text(op.id) || milestones.has(op.id) || !persons([op.npcId]) ||
         !Array.isArray(op.mergeIds) || !text(op.text) ||
         (op.eventId ? !ev || ev.status==='corrected' || !ev.participants.has(op.npcId) ||
           !ev.knownBy.has(op.npcId) || !ev.knownBy.has('player') : op.mergeIds.length<2))
        fail('人物里程碑没有有效的共同经历来源。')
      for(const id of op.mergeIds) {
        if(milestones.get(id)!==op.npcId)fail('里程碑合并引用了分支外的记录。')
        milestones.delete(id)
        undo.push(()=>milestones.set(id,op.npcId))
      }
      milestones.set(op.id,op.npcId)
      undo.push(()=>milestones.delete(op.id))
    }
    stack.push({undo})
    for(const child of node.children)stack.push(child)
  }
}

export async function validateBackupChat(chat,{load,guard=()=>{},point=false,blocks,onCold}={}) {
  if(!Array.isArray(chat) || !chat.length)fail('备份缺少聊天。')
  guard()
  // S2 导出只携带所选路径。先隔离原件，归零入口只能拿到实际验证过的副本。
  if(point)points.delete(chat)
  const rows=point?structuredClone(chat):chat
  const budget={bytes:0,blocks},stats={candidates:0,expired:0,snapshots:0,turns:0}
  const ids=new Set(),operations=new Set(),roots=[],versions=new Map()
  async function resolve(meta) {
    if(typeof load!=='function')fail('未提供可核对的发行资料。')
    const data=await load(meta)
    guard()
    const ref=contentReference(data,meta.rulesVersion)
    const version={ref,data,places:new Set(data.rawGraph.nodes.map(n=>n.id))}
    versions.set(meta.releaseId,version)
    return version
  }
  let previous=new Map(),selected
  for(const [floor,msg] of rows.entries()) {
    if(!record(msg) || typeof msg.mes!=='string' || msg.is_system ||
       msg.variables!==undefined && !record(msg.variables) && !Array.isArray(msg.variables) ||
       msg.extra!==undefined && (!record(msg.extra) || !allowed(msg.extra,['remakePortrait'])) ||
       !allowed(msg,['mes','is_user','is_system','swipe_id','swipes','variables',...(floor?[]:['extra'])]))
      fail('聊天楼层字段不完整或含额外数据。')
    const s=msg.swipe_id??0
    if(!count(s) || (msg.swipes!==undefined && (!Array.isArray(msg.swipes) || msg.swipes[s]!==msg.mes)) ||
       (point && msg.swipes!==undefined) || (!point && !msg.swipes && s!==0))
      fail('候选下标、正文与所选回复不一致。')
    const vars=msg.variables??{}
    const input=rows[floor-1]
    if(msg.is_user || !floor && !Object.keys(vars).length) {
      if(Object.keys(vars).length || (msg.swipes?.length??1)!==1 || s!==0 ||
         input?.is_user || (msg.is_user && !text(msg.mes)))
        fail('首楼问候或玩家行动夹带候选、缺失或顺序不符。')
      continue
    }
    if(floor && (!input.is_user || input.is_system))fail('回复缺少对应的玩家行动。')
    const inputHash=floor?hashText(input.mes):null
    const swipes=msg.swipes??[msg.mes]
    if(!swipes.length || Object.keys(vars).length!==swipes.length)fail('候选数量与存档不一致。')
    const current=new Map()
    for(const [index,prose] of swipes.entries()) {
      const swipe=point?s:index
      const slot=vars[swipe],m=slot?.remake_meta
      if(!record(slot) || !allowed(slot,['stat_data','remake_meta','remake_gzip','remake_expired']) ||
         legacyMeta(m) || m.floor!==floor || m.swipe!==swipe || !text(prose) || m.textHash!==hashText(prose))
        fail('第 '+floor+' 楼候选 '+(swipe+1)+' 的位置、正文或快照不符。')
      if(floor ? m.source!=='turn' || m.inputHash!==inputHash : m.source!=='opening' || m.inputHash!=null)
        fail('开局来源或玩家原话与回复不匹配。')
      checkSnapshot(m)
      const {ref,places,data}=versions.get(m.releaseId)??await resolve(m)
      assertBinding(m,ref.rulesVersion,ref)
      if(m.nextRelease) {
        const next=m.nextRelease
        const target=versions.get(next.releaseId)??await resolve(next)
        assertBinding({...next,source:'turn',candidateId:'transition',parentCandidateId:null,parentRevision:null},
          target.ref.rulesVersion,target.ref)
      }
      if(!text(m.candidateId) || !text(m.commitVersion) || !text(m.statHash) ||
         ids.has(m.candidateId) || !text(m.operationId) || operations.has(m.operationId))
        fail('逻辑候选或操作编号重复。')
      ids.add(m.candidateId)
      operations.add(m.operationId)
      const parent=previous.get(m.parentCandidateId)
      if(previous.size && !parent || swipe===s && parent!==selected)fail('候选父链断裂或所选回复跨分支。')
      assertParent(m,parent?.meta)
      if(parent)assertBinding(m,ref.rulesVersion,effectiveRef(parent.meta))
      if(m.memoryParent!==(parent?.key??null))fail('分支记忆父键不匹配。')
      const node={meta:m,prose,key:branchKey(m),children:[],time:parent?.time,hero:parent?.hero,relic:parent?.relic}
      if(m.parentCandidateId===null)roots.push(node)
      else parent.children.push(node)
      if(Object.hasOwn(slot,'remake_expired')) {
        if(slot.remake_expired!==true || 'stat_data' in slot || 'remake_gzip' in slot)
          fail('过期楼只能回看，不可携带活动状态。')
        verifyChanges(m,operations)
        node.managedRoster=parent?.managedRoster||m.changes.some(c=>c.kind==='folio-delete'&&c.fields[0].after.value.npcs)
        stats.expired++
      } else {
        if(('stat_data' in slot)===('remake_gzip' in slot))fail('快照缺失或存有两份状态。')
        const stat=await boundedStat(slot,budget)
        guard()
        if(stateHash({stat_data:stat,remake_meta:m})!==m.statHash)fail('候选状态或回执校验失败。')
        Object.assign(node,verifyState(stat,m,places,parent,operations))
        try{validateControls(stat.人物[node.hero].本局管理,data,ref)}
        catch{fail('本局世界书副本或记忆修订不符合当前格式。')}
        if(blocks&&slot.remake_gzip&&onCold)await onCold(slot,stat)
        stats.snapshots++
      }
      current.set(m.candidateId,node)
      stats.candidates++
    }
    selected=current.get(vars[s].remake_meta.candidateId)
    previous=current
    if(floor)stats.turns++
  }
  if(!selected?.people || rows.at(-1).is_user || rows.at(-1).is_system)fail('末楼没有可续玩的已确认快照。')
  verifyEvents(roots)
  guard()
  if(point)points.set(chat,rows)
  return stats
}

// 导出、预检和直接读取分支共用此处。原坐标先过整条父链，改号后再验实际将写入的副本。
export async function validateRestoreRows(chat,{point=false,onCold,...options}={}) {
  const stats=await validateBackupChat(chat,{...options,point,onCold:point?undefined:onCold})
  if(!point)return {stats,rows:chat}
  const rows=normalizePoint(chat)
  await validateBackupChat(rows,{...options,onCold})
  return {stats,rows}
}

// 恢复点只保留选中的候选。改号会改变本楼及后续所有楼的分支键。
// 只重绑原分支可读的连续章节，不能给来源已失效的旧摘要补发有效标记。
function pointChapters(rows) {
  if(!rows.some(m=>m.swipe_id) || !rows.some(m=>m.variables?.[m.swipe_id??0]?.remake_meta?.chronicle))return
  const {chapters,volumes}=readMemoryBranch(rows).archive
  const seals=new Map(volumes.map(v=>[v.floorRange[1],v.reason]))
  // 同 memory/chapters.mjs 的 readChapters，楼号、章号和封卷原因都取自核验结果。
  return new Map(chapters.map(({floorRange,volumeIndex},i)=>
    [floorRange[1],[floorRange,i+1,volumeIndex,seals.get(floorRange[1])??'']]))
}

export function normalizePoint(chat) {
  const rows=points.get(chat)
  if(!rows || chat.length!==rows.length || rows.some((r,i)=>JSON.stringify(r)!==JSON.stringify(chat[i])))
    fail('请先核验原始恢复点，验证后不能再修改分支。')
  const chapters=pointChapters(rows)
  const copy=structuredClone(rows)
  let parent,key=null
  for(const msg of copy) {
    const slot=msg.variables?.[msg.swipe_id??0]
    if(!slot)continue
    const meta=rebindParent(slot.remake_meta,parent,key)
    meta.swipe=0
    msg.swipe_id=0
    msg.swipes=[msg.mes]
    msg.variables={0:{...slot,remake_meta:meta}}
    parent=meta
    key=branchKey(meta)
    if(chapters && meta.chronicle) {
      const source=chapters.get(meta.floor)
      if(source)meta.chronicle.source=hashText(JSON.stringify([key,...source]))
      else delete meta.chronicle
    }
  }
  if(chapters && readMemoryBranch(copy).archive.chapters.length!==chapters.size)
    fail('恢复点改号后无法核对原章节，请保留原件。')
  return copy
}
