// 只截取本次行动允许阅读的字段。功法在进化时可能原位替换，前后必须分别查库。
import {人物气血上限,基数,层级} from '../lib/combat/rules.mjs'
import {单位集群} from '../lib/combat/companions.mjs'
import {品质表} from '../lib/companions/skills.mjs'
import {比分} from '../lib/noncombat/check.mjs'
import {读取场景辅助} from '../lib/noncombat/assist.mjs'

const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj?.[k]!=null).map(k=>[k,obj[k]]))
const elements=obj=>pick(obj,[...'金木水火土'])
const stats=u=>pick(u.属性,['悟性','根骨','气感','机敏','神魂'])
const realm=r=>r.大境界+(r.小境界||'')
function skill(save,id){
  const a=save.功法库[id]
  if(!a)return
  const effects=(a.特殊效果??[]).map(e=>({
    ...pick(e,['触发','目标','施加状态','层数','修正','数值','恢复气血']),
    ...(e.驱散&&{驱散:pick(e.驱散,['等级','状态','层数'])})
  }))
  return {...pick(a,['名称','描述','类型','品质','五行','大境界','消耗']),
    基础数值:Object.fromEntries(Object.entries(a.基础数值??{}).filter(([,v])=>Number.isFinite(v))),特殊效果:effects}
}
function limits(u){
  const r=u.修炼进度
  return {气血上限:人物气血上限(u),灵气上限:Math.floor(基数(层级(r.大境界,r.小境界))*(10+u.属性.气感)/10)}
}
function details(save,owner,kind,name){
  const u=save.人物[owner].持有[kind][name]
  const common={品质:u.品质,原型:u.成长?.原型??u.种族,五行:u.成长?.五行,技能:u.技能.map(id=>skill(save,id))}
  if(kind==='傀儡'){
    const {结构上限,灵气容量}=单位集群(kind,u,'随行').人物模板
    return {...common,数值:{结构上限,灵气容量},精华:{机体:elements(u.五行精华)}}
  }
  const parts=['天然攻击','天然防御']
  return {...common,数值:{...stats(u),...limits(u),寿命上限:u.寿元.寿命},
    部件:Object.fromEntries(parts.map(k=>[k,u[k].名称])),
    精华:Object.fromEntries(parts.map(k=>[u[k].名称,elements(u[k].五行精华)]))}
}

function sighting(save,who,name,identified){
  const u=save.野生灵兽[name],me=save.人物[who],r=u.修炼进度
  const entry={basic:{name,realm:realm(r),quality:u.品质,status:'尚未收服'},
    player:{境界:realm(me.修炼进度)},profile:pick(u,['种族','体型','描述'])}
  if(!identified)return entry
  const scene='驯服妖兽'
  const {主动方:a,目标:d,差值}=比分({scene},{...me,辅助:读取场景辅助(save,me,scene)},
    {修炼进度:r,属性:u.属性,额外难度:品质表.indexOf(u.品质)})
  const {气血上限,灵气上限}=limits(u)
  const combat=单位集群('灵兽',u,'野外').人物模板.技艺.战斗类
  const part=p=>({名称:p.名称,五行精华:elements(p.五行精华)})
  const gauge=(max,lost)=>[Math.max(0,max*u.数量-lost),max*u.数量]
  entry.player.神魂=me.属性.神魂
  entry.player.驯兽=a.永久
  entry.record={原型:u.成长?.原型,五行:u.成长?.五行,特长:pick(combat,u.特长??[]),属性:stats(u),
    天然攻击:part(u.天然攻击),天然防御:part(u.天然防御),寿元:pick(u.寿元,['年龄','寿命']),
    气血:gauge(气血上限,u.资源池.气血损失),灵气:gauge(灵气上限,u.资源池.灵气损失),修为:r.修炼进度,
    技能:u.技能.map(id=>skill(save,id)).filter(Boolean),
    对照:{驯服:a.合计,抵抗:d.合计,差值,技艺分:a.基础,自身修正:a.修正,辅助:Object.values(a.辅助).reduce((n,v)=>n+v,0),
      境界分:d.基础,灵兽修正:d.修正,品质加难:d.额外难度??0}}
  return entry
}

export function companionPanel(tool,args,before,who,out){
  const {npcName=who,kind,target,actorName=who,targetName}=args
  const after=out.save
  if(tool==='feed_beast'||tool==='teach_beast'&&out.生产.槽位){
    const old=before.人物[who].持有.灵兽[args.beast],now=after.人物[who].持有.灵兽[args.beast]
    const companion={原型:now.成长?.原型??now.种族,五行:now.成长?.五行,品质:now.品质}
    if(tool==='teach_beast'){
      const slot=args.slot-1
      return {companion,lesson:{before:skill(before,old.技能[slot]),after:skill(after,now.技能[slot])}}
    }
    const at=u=>({realm:realm(u.修炼进度),progress:u.修炼进度.修炼进度})
    return {companion,feeding:{previous:at(old),current:at(now),steps:out.生产.突破,
      food:pick(before.物品库[args.materialId],['名称','类型','子类','五行','品质','五行精华'])}}
  }
  if(tool==='evolve_companion'){
    return {evolution:{名称:target,类别:kind,主人:npcName,进化前:details(before,npcName,kind,target),进化后:details(after,npcName,kind,target)}}
  }
  if(tool==='encounter_beast')return {sighting:sighting(after,who,args.beast,false)}
  if(tool==='noncombat_check'&&args.scene==='辨识妖兽'&&targetName&&actorName===who&&out.非战斗.胜者===who)
    return {sighting:sighting(after,who,targetName,true)}
}
