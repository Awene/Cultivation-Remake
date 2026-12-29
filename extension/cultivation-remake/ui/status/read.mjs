// 从当前楼脱离出来的只读展示数据。持有表决定哪些定义属于玩家。
import { 战外读数 } from '../../lib/growth/clock.mjs'
import { 查阅典籍 } from '../../lib/growth/study.mjs'
import { hashText } from '../../lib/settlement/mvu-commit.mjs'
import { stateHash } from '../../src/opening-state.mjs'
import { 已故 } from '../../src/reincarnation.mjs'

export function selected(chat,i){
  const m=chat[i]
  if(!m || m.is_user || m.is_system || typeof m.mes!=='string')return
  const swipe=m.swipe_id??0
  const v=m.variables?.[swipe],meta=v?.remake_meta
  if(!meta?.commitVersion || v.remake_pending || !v.stat_data ||
      meta.floor!==i || meta.swipe!==swipe || (meta.textHash && meta.textHash!==hashText(m.mes)))return
  const input=chat[i-1]
  if(meta.inputHash && (!input?.is_user || input.is_system || typeof input.mes!=='string' || hashText(input.mes)!==meta.inputHash))return
  return v
}

export async function readFloor(slot,loadStatic){
  if(slot.remake_meta.statHash && slot.remake_meta.statHash!==stateHash(slot)) throw Error('存档校验不符')
  let s=slot.stat_data
  if(!s.玩家名){
    // 旧雪谷固定样例只保存增量，走原有还原逻辑。绝不把普通空档当成雪谷。
    if(!s.人物?.沈青舟?.持有 || !s.时间 || !s.地点?.节点) throw Error('存档不完整')
    const {createPlanDTurnSession}=await import('../../src/slice-session.mjs')
    s=createPlanDTurnSession(await loadStatic(),{previousStat:s}).exportRecoveryDraft().stagedSave
  }
  const name=s.玩家名??'沈青舟', p=s.人物[name], h=p.持有
  const {气血,气血上限,灵气,灵气上限}=战外读数(s,name)()
  const {性别,种族,身份=[],身世,寿元,灵根,体质,修炼进度,属性,先天属性,技艺,出战配置}=p
  const 功法=(h.功法??[]).map(id=>{
    const {名称,描述,类型,大境界,品质}=s.功法库[id]
    return {名称,描述,类型,大境界,品质,运转:Object.values(p.运转功法??{}).includes(id)}
  })
  const 物品=Object.entries(h.物品).filter(([,n])=>n>0).map(([id,数量])=>{
    const {名称,描述,类型,形式,大境界,品质}=s.物品库[id]
    let 研读
    if(类型==='典籍'){
      try{const q=查阅典籍(s,name,id);研读=q.限制||'可研读 · 需 '+q.需时辰+' 时辰'}
      catch{研读='暂无法核对研读条件'}
    }
    return {名称,数量,类型:形式||类型,描述,大境界,品质,研读}
  })
  const 装备=Object.entries(h.装备).filter(([,x])=>(x.来源??'正式')==='正式').map(([id,x])=>{
    const {名称,描述,大境界,品质}=s.物品库[x.物品ID]
    const 槽位=Object.entries(p.战斗配装?.装备栏??{}).find(([,v])=>(v?.装备ID??v?.名称??v)===id)?.[0]
    return {名称,描述,大境界,品质,槽位:槽位||'备用',完整度:x.完整度}
  })
  const units=kind=>Object.entries(h[kind]??{}).map(([名称,u])=>({名称,种族:u.种族||kind,数量:u.数量,品质:u.品质,
    境界:u.修炼进度?u.修炼进度.大境界+u.修炼进度.小境界:u.大境界,
    技能:(u.技能??[]).map(id=>s.功法库[id]?.名称).filter(Boolean)}))
  const 在场=[]
  for(const x of Object.values(s.人物)){
    if(!x.npc信息 || !x.人物ID || !s.presentNpcIds?.includes(x.人物ID))continue
    const info=x.npc信息,anonymous=x.人物ID==='npc_enemy_li' && !info.称呼
    const label=info.称呼 || (anonymous?'绿衫修士':x.人物ID==='npc_fj_04_002'?'韩映雪':'未识之人')
    在场.push([label,info.公开档案?.可见身份 || (x.人物ID==='npc_fj_04_002'?'飞雪剑脉脉主':'身份未明')])
  }
  const 状态=[...p.资源池.常规状态??[],...p.资源池.战斗状态??[]].map(x=>x.显示名||x.名称).filter(Boolean)
  if(已故(p)) 状态.unshift('此世已终')
  else if(s.战况) 状态.unshift('战斗中 · 已过 '+(s.战况.已过轮数??0)+' 轮')
  return {姓名:name,性别,种族,身份,身世,寿元,灵根,体质,修炼进度,属性,先天属性,技艺,出战配置,状态,
    功法,物品,装备,灵兽:units('灵兽'),傀儡:units('傀儡'),在场,灵石:h.灵石,气血,气血上限,灵气,灵气上限,
    时间:s.时间,地点:s.地点,历练:s.历练??{}}
}
