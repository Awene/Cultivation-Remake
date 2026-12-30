// 只导出独立试阅的显示字段。413、414 与人物卷开局器样本一致；另两只仅供 demo 试排。
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {generate} from '../../../extension/cultivation-remake/ui/opening/loadout.mjs'
import {原型库} from '../../../extension/cultivation-remake/lib/companions/catalog.mjs'
import {生产词条表} from '../../../extension/cultivation-remake/lib/combat/items.mjs'
import {单位集群} from '../../../extension/cultivation-remake/lib/combat/companions.mjs'
import {生产辅助} from '../../../extension/cultivation-remake/lib/crafting/production.mjs'
import {大境界} from '../../../extension/cultivation-remake/lib/balance/prices.mjs'
import {人物气血上限,基数,层级,傀儡参数} from '../../../extension/cultivation-remake/lib/combat/rules.mjs'
const specs=[
  ['灵兽','黄','金丹',413],
  ['灵兽','地','元婴',621,'赤火灵狐','炼丹'],
  ['灵兽','天','元婴',622,'白泽鹿','医术'],
  ['傀儡','玄','金丹',414]
]
function describe(x){
  if(x.施加状态)return x.触发+'施加 '+x.层数+' 层「'+x.施加状态+'」。'
  if(x.修正)return x.触发+'，'+x.修正+' '+x.数值+'。'
  if(x.恢复气血)return x.触发+'恢复 '+x.恢复气血+' 点气血。'
  throw Error('未识别的随行技能词条 '+JSON.stringify(x))
}
// 只取当前伙伴独立参与同境工序时的参考值。实际工序还会折算境界差、同名词条和辅助上限。
function production(kind,u){
  if(!u.生产特长)return {}
  const level=大境界.indexOf(u.大境界??u.修炼进度.大境界)
  const {明细,效果}=生产辅助(level,u.生产特长,{[kind]:u})
  const [,单位,说明]=生产词条表[u.生产词条]??[]
  return {同境辅助:明细[kind],词条值:效果[u.生产词条],词条单位:单位,生产说明:说明}
}
export function companion([kind,quality,realm,seed,prototypeName='',craft=''],print){
  const {name,def:u,skills,element}=generate({kind,quality,realm,prototypeName,craft},seed,4)
  const {成长,资源池,技能,...fields}=u
  const r=u.修炼进度
  const hp=r?人物气血上限(u):傀儡参数(u).结构上限
  const mp=r?Math.floor(基数(层级(r.大境界,r.小境界))*(10+u.属性.气感)/10):u.灵气容量
  // 试阅用生成种子区分个体。四景中的画位只供主动试画，不按原型自动套用。
  const 形=原型库.find(x=>x.类别===kind&&x.名.includes(成长.原型))?.形
  const 战斗技艺=单位集群(kind,u,'我方').人物模板.技艺.战斗类
  return {id:'su:'+kind+':'+seed,画位:print,形,...fields,战斗技艺,...production(kind,u),
    名称:name,类别:kind,原型:成长.原型,五行:element,战斗倾向:成长.战斗倾向,hp,mp,
    技能:技能.map(k=>{
      const {特殊效果=[],...art}=skills[k]
      return {...art,词条:特殊效果.map(describe)}
    })}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const list=specs.map(companion)
  writeFileSync(new URL('./随行试样.js',import.meta.url),'// 由生成随行试样.mjs 生成。\nconst escortCatalog='+JSON.stringify(list,null,2)+'\n')
}
