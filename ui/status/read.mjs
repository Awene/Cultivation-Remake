// 从当前楼脱离出来的只读展示数据。持有表决定哪些定义属于玩家。
import '../item-icons.mjs'
import { 战外读数 } from '../../lib/growth/clock.mjs'
import { 查阅典籍 } from '../../lib/growth/study.mjs'
import { hashText } from '../../lib/settlement/mvu-commit.mjs'
import { hasSnapshot,readStat } from '../../src/history.mjs'
import { stateHash, checkSnapshot } from '../../src/snapshot.mjs'
import { classifyStat, decodeStat } from '../../src/save-codec.mjs'
import { 已故 } from '../../src/reincarnation.mjs'

// 切换页签不重复扫描长正文。改文、换候选或输入变化时重新核对。
const checked=new WeakMap()
function matches(row,hash){
  if(typeof row?.mes!=='string')return false
  const old=checked.get(row)
  if(old?.text===row.mes)return old.hash===hash
  const actual=hashText(row.mes)
  checked.set(row,{text:row.mes,hash:actual})
  return actual===hash
}

export function selected(chat,i){
  const m=chat[i]
  if(!m || m.is_user || m.is_system || typeof m.mes!=='string')return
  const swipe=m.swipe_id??0
  const v=m.variables?.[swipe],meta=v?.remake_meta
  if(!meta?.commitVersion || v.remake_pending || !hasSnapshot(v) ||
      meta.floor!==i || meta.swipe!==swipe || (meta.textHash && !matches(m,meta.textHash)))return
  const input=chat[i-1]
  if(meta.inputHash && (!input?.is_user || input.is_system || !matches(input,meta.inputHash)))return
  return v
}

export async function readSnapshot(slot,loadStatic){
  if (!slot?.remake_meta?.commitVersion || slot.remake_pending || slot.remake_expired) throw Error('本楼没有可读取的已提交快照。')
  const meta=slot.remake_meta
  checkSnapshot(meta)
  const raw=await readStat(slot)
  if (meta.statHash && meta.statHash!==stateHash({...slot,stat_data:raw})) throw Error('存档校验不符')
  const kind=classifyStat(raw,meta.saveSchema)
  const data=kind==='legacy-valley' ? await loadStatic(meta) : undefined
  return decodeStat(raw,data,meta.saveSchema)
}

export async function readFloor(slot,loadStatic){
  const s=await readSnapshot(slot,loadStatic)
  const name=s.玩家名??'沈青舟', p=s.人物[name], h=p.持有
  const {气血,气血上限,灵气,灵气上限}=战外读数(s,name)()
  const {性别,种族,身份=[],身世,寿元,灵根,体质,修炼进度,属性,先天属性,技艺,出战配置}=p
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
    ...possessions(s,name),在场,灵石:h.灵石,气血,气血上限,灵气,灵气上限,
    时间:s.时间,地点:s.地点,历练:s.历练??{}}
}

// 只投影持有物的展示字段。图标只留查图所需的公开字段，展开对应页签才绘制。
export function possessions(s,name){
  const p=s.人物[name],h=p.持有
  const 功法=(h.功法??[]).map(id=>{
    const {名称,描述,类型,大境界,品质}=s.功法库[id]
    const 图标=RemakeIcons.ref(s.功法库[id],{kind:'功法'})
    return {名称,描述,类型,大境界,品质,图标,运转:Object.values(p.运转功法??{}).includes(id)}
  })
  const 物品=Object.entries(h.物品).filter(([,n])=>n>0).map(([id,数量])=>{
    const def=s.物品库[id]
    const {名称,描述,类型,形式,大境界,品质,内容}=def
    const recipe=内容?.配方ID && s.配方库?.[内容.配方ID]
    const product=recipe && s.物品库[recipe.产物ID]
    const skill=内容?.功法ID && s.功法库[内容.功法ID]
    const kind=内容?.配方ID?'配方':类型==='典籍'?'典籍':'物品'
    const element=product?RemakeIcons.ref(product).element:skill?.五行
    const 图标=RemakeIcons.ref(def,{kind,element})
    let 研读
    if(类型==='典籍'){
      try{const q=查阅典籍(s,name,id);研读=q.限制||'可研读 · 需 '+q.需时辰+' 时辰'}
      catch{研读='暂无法核对研读条件'}
    }
    return {名称,数量,类型:形式||类型,描述,大境界,品质,研读,图标}
  })
  const 装备=Object.entries(h.装备).filter(([,x])=>(x.来源??'正式')==='正式').map(([id,x])=>{
    const {名称,描述,大境界,品质}=s.物品库[x.物品ID]
    const 槽位=Object.entries(p.战斗配装?.装备栏??{}).find(([,v])=>(v?.装备ID??v?.名称??v)===id)?.[0]
    const 图标=RemakeIcons.ref(s.物品库[x.物品ID],{kind:'装备'})
    return {名称,描述,大境界,品质,图标,槽位:槽位||'备用',完整度:x.完整度}
  })
  const units=kind=>Object.entries(h[kind]??{}).map(([名称,u])=>({名称,种族:u.种族||kind,数量:u.数量,品质:u.品质,
    境界:u.修炼进度?u.修炼进度.大境界+u.修炼进度.小境界:u.大境界,
    图标:RemakeIcons.ref(u,{kind,name:名称}),
    技能:(u.技能??[]).map(id=>s.功法库[id]).filter(x=>x?.名称)
      .map(x=>({名称:x.名称,图标:RemakeIcons.ref(x,{kind:'功法'})}))}))
  return {功法,物品,装备,灵兽:units('灵兽'),傀儡:units('傀儡')}
}
