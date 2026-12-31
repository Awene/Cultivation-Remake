// 仅将制作选择需要的公开名称、作用、适用范围和上限带入独立试阅。数值结算仍在游戏内完成。
import {生产说明,药效说明,主效说明,战斗说明} from './百工释义.mjs'
import {writeFileSync} from 'node:fs'
import {外形,穿戴外形,特有外形} from '../../../prototype/equipment/appearances.mjs'
import {限定外观} from '../../../prototype/equipment/appearance-category.mjs'
import {衣橱} from '../../../prototype/character/wardrobe.mjs'
import {负面表,可搭配} from '../../../prototype/effects/drawbacks.mjs'
import {模板,适用装备,类型表,方向} from '../../../prototype/effects/catalog.mjs'
import {子类模板} from '../../../prototype/equipment/types.mjs'
import {战斗词池,形式表} from '../../../prototype/consumables/catalog.mjs'
import {修炼药类} from '../../../prototype/consumables/pills.mjs'
import {功法词池} from '../../../prototype/arts/effects.mjs'
import {生产词条表,生产词条预算,工具技艺} from '../../../prototype/combat/items.mjs'
import {改铸工序} from '../../../prototype/crafting/evolve.mjs'
import {大境界,品质系数,预算} from '../../../prototype/balance/prices.mjs'

const grades=Object.keys(品质系数)
const table=(list,f)=>Object.fromEntries(list.map(t=>[t,f(t)]))
function term(name,dir,help,aliases=[],group){
  if(!help)throw Error('缺少词条说明 '+name)
  return {name,dir,help,aliases:aliases.join(' '),group}
}
const effect=t=>term(t.名称,t.编号==='P51'?'判定':t.倾向,战斗说明(t),t.别名,t.编号)
// 与结算使用相同的分类覆盖顺序。仅「行」型外形可能锁定器型，衣橱推荐的子类可改。
const names=new Set([...Object.values(衣橱).flat().map(x=>x.分类),
  ...[外形,穿戴外形,特有外形].flatMap(x=>Object.values(x).flat().map(row=>row[0]))])
const shapes=[...names].map(name=>{
  const {位置:slot,子类:subtype,行}=限定外观({}, {描述分类:name},()=>0.5)
  return {name,slot,subtype:subtype||'常服',fixed:!!(行&&subtype)}
})
const index={
  shapes,biases:方向,
  motions:table(Object.keys(子类模板),k=>子类模板[k].动作||子类模板.其他.动作),
  debts:负面表.map(x=>({name:x.名称,aliases:x.别名,weapon:x.使用时,exclude:[...new Set(模板.filter(t=>!可搭配(t,x)).map(t=>t.编号))]})),
  forms:['丹药','灵酒','符箓','装备',...Object.keys(形式表).filter(x=>!['丹药','灵酒','符箓'].includes(x)),'器具','火焰','傀儡'],
  ops:改铸工序,realms:大境界,grades,specialties:工具技艺,
  slots:table(Object.keys(子类模板),k=>子类模板[k].默认),
  capacity:table(grades,品质=>预算({境界:'筑基',品质}).词条上限),
  toolCapacity:table(grades,g=>生产词条预算(g).条数),
  tools:Object.entries(生产词条表).map(([word,x])=>term(word,'生产',生产说明[word],[x[2]])),
  pills:修炼药类.filter(x=>x.名称!=='筑基丹').map(x=>term(x.名称,'修炼',药效说明(x),x.别名)),
  consumables:战斗词池.map(t=>term(t.名称,t.倾向,主效说明(t),t.别名)),
  puppet:功法词池('近身').filter(t=>!t.专用).map(effect),
  gear:模板.map(t=>({...effect(t),conditional:!!t.可附条件,attack:适用装备(t,'足部',true)&&!适用装备(t,'足部',false)})),
  allowed:table(类型表,k=>[false,true].map(active=>模板.flatMap((t,i)=>适用装备(t,k,active)?[i]:[])))
}
writeFileSync(new URL('百工词录.js',import.meta.url),'// 由生成百工词录.mjs 从原型词表生成。\nconst craftCatalog={\n'+
  Object.entries(index).map(([k,v])=>'  '+k+':'+JSON.stringify(v)).join(',\n')+'\n}\n')
