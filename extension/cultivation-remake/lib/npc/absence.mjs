import { 补算离场时间, 时间戳 } from '../growth/clock.mjs'
import { activities, dailyPlan } from './activity.mjs'
import { allocateTime } from './time-budget.mjs'
import { findNpc } from './registry.mjs'
import { localWork } from './livelihood.mjs'
import { startGrowth } from './growth.mjs'
import { nameConnections } from './connections.mjs'
import { contactSchema, departureContact } from './outreach.mjs'

export const presenceSchema={
  type:'array',description:'仅核实主线中的分别或到场。切镜、传讯、听闻和管理指令不改变在场名单。',
  items:{type:'object',additionalProperties:false,required:['id','status','quote'],properties:{
    id:{type:'string'},status:{type:'string',enum:['离场','在场']},
    quote:{type:'string',description:'本轮主线连续原句，须确有分别、独自转场或当面相见。'},
    atStart:{type:'boolean',description:'只在本轮所有计时行动开始前已分别时填 true。未能确定时按楼末离场。'},
    contact:contactSchema,
    task:{type:'object',description:'只限正文明确交代的离场后首项限时安排，没有则省略。',
      properties:{activity:{type:'string',enum:activities},days:{type:'integer',minimum:1},quote:{type:'string'}},
      required:['activity','days','quote'],additionalProperties:false}
  }}
}

function depart(p,time,location,entry,nodes,task) {
  const plan=dailyPlan(p,entry?.role)
  p.npc信息.日常修炼占比=plan.日常修炼占比
  p.npc信息.离场={
    状态:'离场',离场时间:{...time},结算至:{...time},上次叙事时间:{...time},
    最后确认地点:location?{...location}:null,
    安排:plan,...(task && {优先事务:task})
  }
  allocateTime(p.npc信息.离场,0)
  const record=p.npc信息.离场
  record.条件=localWork(p,record,entry,nodes)
  startGrowth(p,record)
}

export function meet(p) {
  const record=p?.npc信息?.离场
  if (record?.状态!=='离场') return
  record.状态='重逢'
}

// 旧存档仅从有在场名单的最后一个确认时刻起算。不把主角所在地猜作远方人物的所在地。
export function openPresence(save,priorIds,catalog,dead,initialIds=[],nodes) {
  const present=priorIds ?? initialIds
  const start={time:{...save.时间},location:{...save.地点},present:[...present],provisional:priorIds==null,
    baseline:{},contacts:[],battle:[]}
  for (const [name,p] of Object.entries(save.人物)) {
    const id=p.人物ID
    if (!id || !p.npc信息 || dead(p)) continue
    if (present.includes(id)) {
      meet(p)
      start.baseline[id]={寿元:structuredClone(p.寿元),资源池:structuredClone(p.资源池)}
    } else if (priorIds) {
      if (p.npc信息.离场?.状态!=='离场') depart(p,save.时间,null,catalog.get(id),nodes)
      const record=p.npc信息.离场
      if (record.安排 && !record.收益) {
        record.条件=localWork(p,record,catalog.get(id),nodes)
        startGrowth(p,record)
      }
      补算离场时间(save,name)
    }
  }
  return start
}

export function presenceInstructions(start,plan,save) {
  const proposed=new Set(plan?.scene?.presentNpcIds ?? start.present)
  const refs=new Set((plan?.refs?.characters ?? []).map(r=>r.id))
  const leaving=[...new Set([...start.present,...refs,...start.contacts,...start.battle])].filter(id=>!proposed.has(id))
  const returning=[...refs].filter(id=>!start.present.includes(id) && findNpc(save,id)?.npc信息.离场)
  if (!leaving.length && !returning.length && !start.present.length && !refs.size) return []
  return [
    '## 主线在场核对。'+(start.provisional?'初始备选 ':'上轮末在场 ')+JSON.stringify(start.present)+'，拟离开 '+JSON.stringify(leaving)+'，拟重逢 '+JSON.stringify(returning)+'。',
    '按实际正文填 presenceReviews。上一楼在场者或本轮实际登场者有明确分别依据才填离场，漏写或没说话默认仍在场。前往别处须确认未同行。已离场者确实重逢填在场，临时相见后又分别填离场。只用主线连续原句，传讯、旁白与切镜不算见面。',
    '明确在本轮开始就分别且没参与后续行动可填 atStart。只有正文明确安排了随后几天做何事，才附 task 及原句。不得自行指定地点、时间戳、收益或损失。',
    '分别时明确约定了可用的传讯渠道或限时来访才附 contact 和连续原句。异地 nodeId 须有地名，同节点用符或玉简须明示 localLi。仅约好几日后发信或来访才填 days。猜想、拒绝、未配对或尚未取得的道具无效。'
  ]
}

function readTask(task,p,evidence) {
  if (task===undefined) return
  if (!activities.includes(task?.activity) || Object.keys(task).some(k=>!['activity','days','quote'].includes(k)) ||
      !Number.isSafeInteger(task.days) || task.days<1 ||
      !Number.isSafeInteger(task.days*86400) || !evidence(task.quote))
    throw Error('优先事务须有本轮原句、有效活动及明确的正整数天数')
  if (task.activity==='修炼' && p.修炼进度.大境界==='凡人') throw Error('凡人尚不能按修士安排打坐')
  return {活动:task.activity,时长秒:task.days*86400,依据:task.quote.trim()}
}

// 只修改结算副本。以实际出场 ID 为边界，重试从原草稿重新计算。
export function settlePresence(save,{start,plan,reviews=[],prose,catalog,panels,dead,nodes,world}) {
  const refs=new Set((plan?.refs?.characters ?? []).map(r=>r.id))
  const prior=new Set(start.present)
  const desired=new Set(plan?.scene?.presentNpcIds ?? start.present)
  const contacts=new Set([...start.contacts,...start.battle])
  const visible=prose.replace(/<panel\b[^>]*>/gi,'\n')
  const evidence=q=>typeof q==='string' && q.trim().length>=2 && q.length<=300 &&
    !/[<>]/.test(q) && visible.includes(q.trim())
  if (!Array.isArray(reviews)) throw Error('presenceReviews 必须是数组')
  const checked=new Map()
  for (const r of reviews) {
    const id=r?.id, p=findNpc(save,id)
    const replay=r?.atStart===true && start.baseline[id] && !contacts.has(id)
    if (!p || (dead(p) && !replay) || checked.has(id) || (!prior.has(id) && !refs.has(id) && !contacts.has(id)) ||
        !['离场','在场'].includes(r.status) || !evidence(r.quote))
      throw Error('请核对在场变动的人物、唯一 ID、状态和主线正文原句')
    if (Object.keys(r).some(k=>!Object.hasOwn(presenceSchema.items.properties,k)) ||
        (r.atStart!==undefined && typeof r.atStart!=='boolean') ||
        (r.status==='在场' && (r.atStart || r.task || r.contact!==undefined)) ||
        (r.atStart && !replay))
      throw Error('只有上轮末在场且本轮未参与行动的人可从起点离场，不能指定额外变更')
    checked.set(id,r)
  }

  const result=new Set()
  for (const [name,p] of Object.entries(save.人物)) {
    const id=p.人物ID
    if (!id || !p.npc信息) continue
    const record=p.npc信息.离场
    const review=checked.get(id)
    if (dead(p) && !review?.atStart) continue
    const wasHere=prior.has(id)
    const returnPanel=plan?.gradePlan?.returns?.find(r=>r.id===id)
    const confirmed=review || contacts.has(id) || (returnPanel && panels?.[returnPanel.panelId]?.kind==='return')
    if (record?.状态==='离场' && !confirmed) continue
    if (record?.状态==='离场') meet(p)
    const staying=review ? review.status==='在场' :
      (wasHere && !start.provisional) || desired.has(id) || refs.has(id) || contacts.has(id)
    if (staying) { result.add(id); continue }
    // 首楼样例自带的人物未必真的出场。只从楼末建立时钟，不猜测所在地。
    if (!review) {
      if (!record) depart(p,save.时间,null,catalog.get(id),nodes)
      continue
    }
    const task=readTask(review.task,p,evidence)
    if (review.atStart) {
      // 此人只受过旁人状态结算。用行动前的两项读数重放个人时钟，避免药效重复扣层。
      Object.assign(p,structuredClone(start.baseline[id]))
    }
    // 本轮跨节点且分别时点不明，不能自动认定同行到了目的地或留守原地。
    const moved=start.location.节点!==save.地点?.节点
    const location=review.atStart ? start.location : moved && wasHere ? null : save.地点
    const contact=departureContact(p,location,task,review.contact,world,evidence)
    depart(p,review.atStart ? start.time : save.时间,location,catalog.get(id),nodes,contact.task)
    if(contact.link) p.npc信息.离场.联络=contact.link
    补算离场时间(save,name)
  }
  // 保留楼末名单原顺序，再补上规划遗漏但并未离开的旧人。
  save.presentNpcIds=[...new Set([...desired,...result])].filter(id=>result.has(id))
  nameConnections(save,catalog,时间戳)
}
