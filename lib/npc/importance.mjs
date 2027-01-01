// 人物书只提供建档初值。升级条件由规划提出，实际写入只在结算副本中进行。
import { gradeFields, hashText } from '../settlement/mvu-commit.mjs'
import { findNpc } from './registry.mjs'

export const levels = ['普通人物','重要人物','核心人物']
const rank = level => levels.indexOf(level)
const groups = [
  ['identity'],
  ['history','habit','goal','connections'],
  ['aspiration','values','plans','relationship','experience']
]

export const promotionSchema = {
  type:'array', description:'仅自动升级。每人一次，既有等级或玩家手动调级无需填。初见指首次登场时已有关系，本轮指本轮新成立的关系。',
  items:{type:'object',additionalProperties:false,required:['id','target','source','evidence'],properties:{
    id:{type:'string'},target:{type:'string',enum:levels.slice(1)},
    source:{type:'string',enum:['初见','本轮','上轮','旧档']},
    evidence:{type:'string',description:'初见或本轮填具体关系条件，上轮填已选正文原句，旧档填与玩家的关系原文。'}
  }}
}

export const promotionReviewSchema = {
  type:'array',description:'按预留的 ID 核验升级。未成立时 quote 留空，玩家手动升级只需审核公开字段。',
  items:{type:'object',additionalProperties:false,required:['id','quote'],properties:{
    id:{type:'string'},quote:{type:'string'},
    discard:{type:'array',items:{type:'string',enum:Object.keys(gradeFields)}}
  }}
}

export function initImportance(save,catalog,han) {
  const defaults = new Map((catalog ?? []).map(c=>[c.id,c.importance]))
  if (han?.importance) defaults.set('npc_fj_04_002',han.importance)
  for (const p of Object.values(save.人物)) {
    const info=p.npc信息
    if (!info) continue
    if (rank(info.重要性)<0) info.重要性=defaults.get(p.人物ID) ?? levels[0]
    info.重要性锁定 ??= false
  }
}

// 输入框与授权解析共用同一份精确指令。只按玩家已知称呼列出人物，重名时不猜。
export function managementOptions(save) {
  const list=Object.entries(save?.人物 ?? {}).flatMap(([name,p])=>{
    const info=p.npc信息
    if (!p.人物ID || !info) return []
    const label=info.称呼 || name
    const level=info.重要性, locked=!!info.重要性锁定
    return [{id:p.人物ID,label,level,locked,followed:!!info.特别关注,actions:[]}]
  })
  for (const item of list) {
    const {label,level,locked,actions}=item
    if (rank(level)<0 || !label || /[\r\n（）]/.test(label) || list.some(x=>x!==item && (x.label===label || x.id===item.id))) continue
    for (const target of levels.slice(rank(level)+1)) {
      actions.push({title:'升为'+target,command:'（将'+label+'的人物重要性提升为'+target+'）',target})
    }
    if (rank(level)>0) actions.push({title:'降低一档',command:'（降级'+label+'人物重要性）',target:levels[rank(level)-1]})
    // 旧降级指令仍只降一档。跨档必须由玩家在独立一行明确指定目标。
    if (level==='核心人物') actions.push({title:'降为普通人物',command:'（将'+label+'的人物重要性降低为普通人物）',target:'普通人物'})
    const op=locked?'解锁':'锁定'
    actions.push({title:op+'等级',command:'（'+op+label+'人物重要性）',lock:!locked})
    actions.push({title:item.followed?'取消关注':'⭐ 关注',follow:!item.followed,
      command:'（'+(item.followed?'取消特别关注':'特别关注')+label+'）'})
  }
  return list
}

export function playerOrders(save,input) {
  const lines=new Set(String(input).split(/\r?\n/).map(x=>x.trim()))
  const orders=[]
  for (const {id,label,level,actions} of managementOptions(save)) {
    const chosen=actions.filter(a=>lines.has(a.command))
    if (!chosen.length) continue
    const targets=chosen.filter(a=>a.target)
    if (targets.length>1) throw Error(label+'有多条冲突的调级指令，请只保留一个目标等级')
    orders.push({id,label,from:level,target:targets[0]?.target,lock:chosen.find(a=>a.lock!=null)?.lock,
      follow:chosen.find(a=>a.follow!=null)?.follow,commands:chosen.map(a=>a.command)})
  }
  return orders
}

export function gradeContext(save,present,orders) {
  const lines=managementOptions(save).filter(x=>present.includes(x.id)).map(x=>
    x.label+' ['+x.id+'] '+x.level+(x.locked?'（已锁定）':'')+'，关系 '+findNpc(save,x.id).npc信息.关系)
  if (orders.length) lines.push('本轮管理指令由程序办理，不写成剧情或自动升级，不改变关系与在场名单。'+JSON.stringify(orders))
  return lines.join('\n')
}

function available(info,level) {
  return groups.slice(0,rank(level)+1).flat().filter(k=>!info.公开档案?.[gradeFields[k]])
}

function previousBasis(info,source,evidence,lastStory) {
  if (source==='上轮') {
    if (!lastStory.includes(evidence) || info.刚降级) throw Error('上轮引文无效或玩家刚执行降级')
  } else if (source==='旧档') {
    if (info.关系!==evidence || ['初见','初识',info.降级时关系].includes(evidence))
      throw Error('旧档关系不匹配或早于玩家降级')
  } else return
  if (info.已用升级依据?.includes(hashText(evidence))) throw Error('这条升级依据已使用')
}

// 同楼初见和后来的升级用不同的档案块编号。条件未满足时仍可独立结算初见。
export function planGrades(plan,save,drafts,{present,orders,lastStory,startPanel}) {
  const refs=new Set((plan.refs.characters ?? []).map(r=>r.id))
  const requests=plan.profilesToGenerate
  const changes=[], returns=[]
  let next=startPanel+drafts.length
  const auto=plan.promotions ?? []
  if (!Array.isArray(auto)) throw Error('promotions 应为数组')
  for (const a of auto) {
    const {id,target,source}=a ?? {}
    if (orders.some(o=>o.id===id && (o.target || o.lock!=null))) continue
    const draft=drafts.find(d=>d.id===id)
    const p=draft?.人物 ?? findNpc(save,id)
    if (!p || !refs.has(id)) throw Error('自动升级只限本轮出场者，请核对 ID '+id)
    const info=p.npc信息
    if (changes.some(c=>c.id===id) || info.重要性锁定 || rank(target)<=rank(info.重要性))
      throw Error('重复、锁定或非升级请求，DS 无权降级 '+id)
    const evidence=typeof a.evidence==='string' ? a.evidence.trim() : ''
    if (!['初见','本轮','上轮','旧档'].includes(source) || evidence.length<2 || evidence.length>300 || /[<>]/.test(evidence)
      || (source==='初见' && !draft) || (source==='旧档' && draft)) throw Error('请核对升级依据与来源 '+id)
    previousBasis(info,source,evidence,lastStory)
    changes.push({id,from:info.重要性,target,source,evidence})
  }
  for (const o of orders) {
    if (rank(o.target)>rank(o.from)) changes.push({id:o.id,from:o.from,target:o.target,source:'玩家'})
  }
  for (const d of drafts) {
    const info=d.人物.npc信息
    const direct=changes.find(c=>c.id===d.id && c.source!=='本轮')
    const grade=direct?.target ?? info.重要性
    let r=requests.find(r=>r.id===d.id)
    // 定稿人物已有完整公开形象时直接使用面板，除非本轮明确要求补充新资料。
    if (!r && !direct && d.fixed && !d.supplement) continue
    if (!r) {
      r={id:d.id,name:d.name,fields:[],panelId:d.panelId}
      requests.push(r)
    }
    r.grade=grade
    r.fields.push(...available(info,grade))
    if (direct) {
      direct.direct=true
      direct.panelId=d.panelId
      direct.profileId=d.id
      direct.extra=available(info,grade).filter(k=>!available(info,info.重要性).includes(k))
    }
  }
  for (const c of changes) {
    if (c.direct) continue
    const d=drafts.find(d=>d.id===c.id)
    const info=(d?.人物 ?? findNpc(save,c.id)).npc信息
    c.panelId=String(next++)
    c.profileId=d ? c.id+':up' : c.id
    const first=requests.find(r=>r.id===c.id)
    const fields=available(info,c.target).filter(k=>!d || !first.fields.includes(k))
    // 旧人的升级只补公开档案，原外貌和数值不借此重写。
    if (!d && first) requests.splice(requests.indexOf(first),1)
    c.offstage=!refs.has(c.id)
    if (c.offstage) fields.length=0
    requests.push({id:c.profileId,characterId:c.id,name:info.称呼 || d?.name || Object.keys(save.人物).find(n=>save.人物[n].人物ID===c.id),
      grade:c.target,panelId:c.panelId,fields,upgrade:true})
  }
  for (const id of refs) {
    if (present.includes(id) || drafts.some(d=>d.id===id) || changes.some(c=>c.id===id)) continue
    const info=findNpc(save,id).npc信息
    returns.push({id,panelId:String(next++),grade:orders.find(o=>o.id===id)?.target ?? info.重要性})
  }
  return {changes,orders,returns}
}

export function gradeReviewInstructions({changes,orders}) {
  return [
    ...(orders.length ? ['玩家管理指令不构成剧情，不据此更新关系、好感、离场或记忆。'] : []),
    ...(changes.length ? [
      '## 核验分级。每项自动升级在 promotionReviews 填 id 和 quote。仅以此人与玩家实际成立的关系为准。初见、本轮摘录当前正文原句，上轮、旧档核实后逐字返回给出的依据，无需本轮重演。未成立或证据不足填空字符串。玩家指定升级若有补录同样审核，quote 填空字符串。',
      '审核面板新增公开叙述，未在正文复述也可成立。秘密、臆测、与原档冲突的字段名放入 discard。初见档案块的字段由 appearanceReviews 一并审核。',
      ...changes.map(c=>'- '+c.id+' '+c.from+' → '+c.target+' 来源 '+c.source+' '+(c.evidence || '')+'，档案块 '+c.profileId)
    ] : [])
  ]
}

function rememberBasis(info,quote,relation) {
  const used=new Set(info.已用升级依据 || [])
  for (const text of [quote,info.关系,relation]) if (text) used.add(hashText(text))
  info.已用升级依据=[...used]
}

export function publicFields(profile,info,exclude=[]) {
  const data={}
  for (const [tag,key] of Object.entries(gradeFields)) {
    if (exclude.includes(tag)) continue
    if (profile?.[key] && !info.公开档案?.[key]) data[key]=profile[key]
  }
  if (Object.keys(data).length) info.公开档案={...info.公开档案,...data}
  return data
}

function oldPanel(info) {
  return {外貌:info.隐藏预设外貌 ? undefined : info.外貌,着装:info.着装,...info.公开档案}
}

// 只操作本次结算的私有副本。校验失败或改选其他候选时，不触碰上楼存档。
export function settleGrades(grades,{save,proposal,visible,prose,profiles,panels,omitted,requests}) {
  const {changes,orders,returns}=grades
  const reviews=proposal.promotionReviews ?? []
  if (!Array.isArray(reviews) || reviews.some(r=>!changes.some(c=>c.id===r?.id))
    || new Set(reviews.map(r=>r.id)).size!==reviews.length) throw Error('核验了未规划或重复的升级')
  for (const p of Object.values(save.人物)) if (p.npc信息) delete p.npc信息.刚降级
  for (const order of orders) {
    const info=findNpc(save,order.id)?.npc信息
    if (!info || info.重要性!==order.from) throw Error('手动调级原档不匹配')
    if (order.lock!=null) info.重要性锁定=order.lock
    if (order.follow!=null) info.特别关注=order.follow
    if (order.target && rank(order.target)<rank(order.from)) {
      info.重要性=order.target
      info.降级时关系=info.关系
      info.刚降级=true
    }
  }
  for (const c of changes) {
    const review=reviews.find(r=>r.id===c.id)
    const manual=c.source==='玩家'
    const request=requests.find(r=>r.id===c.profileId)
    const profile=profiles.find(p=>p.id===c.profileId)
    if (omitted.has(c.id)) { omitted.add(c.profileId); continue }
    const p=findNpc(save,c.id),info=p?.npc信息
    if (!info || info.重要性!==c.from || rank(c.target)<=rank(c.from) || (!manual && info.重要性锁定))
      throw Error('目标、等级方向或锁定状态不符 '+c.id)
    if (manual && !orders.some(o=>o.id===c.id && o.target===c.target)) throw Error('缺少玩家升级指令')
    if ((!manual || profile || review) && typeof review?.quote!=='string') throw Error('缺少升级核验 '+c.id)
    const quote=review?.quote?.trim() ?? ''
    if (!manual && !quote) {
      if (c.direct) {
        if (profile) for (const key of c.extra) delete profile[gradeFields[key]]
      } else omitted.add(c.profileId)
      continue
    }
    if (!manual) {
      const previous=['上轮','旧档'].includes(c.source)
      if (quote.length<2 || (previous ? quote!==c.evidence : !visible.includes(quote))
        || info.已用升级依据?.includes(hashText(quote))) throw Error('升级引文不匹配或已使用 '+c.id)
      const update=Array.isArray(proposal.npcUpdates) && proposal.npcUpdates.findLast(u=>save.人物[u?.name]===p && typeof u?.fields?.关系==='string')
      rememberBasis(info,quote,update?.fields?.关系.trim())
    }
    info.重要性=c.target
    if (!Array.isArray(review?.discard ?? [])) throw Error('discard 必须是字段列表')
    for (const key of review?.discard ?? []) {
      if (!(c.direct ? c.extra : request.fields).includes(key)) throw Error('未授权的补录字段 '+key)
      if (profile) delete profile[gradeFields[key]]
    }
    if (c.direct) {
      panels[c.panelId].grade=c.target
      Object.assign(panels[c.panelId].data,publicFields(profile,info))
      continue
    }
    const history=oldPanel(info)
    const data={称呼:info.称呼 || p.姓名 || c.id,...publicFields(profile,info)}
    panels[c.panelId]={id:c.panelId,characterId:c.id,type:'character',grade:c.target,kind:'promotion',data,history}
  }
  for (const r of returns) {
    const info=findNpc(save,r.id).npc信息
    if (new RegExp('<panel\\s+id=["\']'+r.panelId+'["\']','i').test(prose))
      panels[r.panelId]={id:r.panelId,characterId:r.id,type:'character',kind:'return',grade:r.grade,
        data:{称呼:info.称呼 || findNpc(save,r.id).姓名,...oldPanel(info)}}
  }
}
