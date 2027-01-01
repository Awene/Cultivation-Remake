import { 层级 } from '../combat/rules.mjs'
import { 估值, 品质表 } from '../economy/value.mjs'

// 沿用旧卡委托三档。任务层级按实际差事取值，与接单人和奖品的境界无关。
export const 赏金倍率={常规:1,危险:3,极险:10}
export const 奖品预算加成=10
const 品质降序=[...品质表].reverse()

// 只算标准价，不创建物品、分配编号或消耗随机数。各项是可替代的单件示例。
export function 参考报酬({realm,stage,difficulty}) {
  if(!realm || !Object.hasOwn(赏金倍率,difficulty) || (realm==='凡人' && stage))
    throw Error('报价需填任务 realm 和 difficulty，凡人不填 stage')
  const L=层级(realm,stage)
  const 参考总额=Math.floor(10**L*赏金倍率[difficulty])
  const 同境单件示例=[]
  for(const 类别 of ['素材','丹药','符箓','防具','武器']){
    const 模板=['丹药','符箓'].includes(类别)?{类型:'消耗品',形式:类别}:{类型:类别==='防具'?'上装':类别}
    for(const 品质 of 品质降序){
      const {单价}=估值({...模板,大境界:realm,品质,制造加成:类别==='素材'?0:奖品预算加成})
      if(单价<=参考总额){
        同境单件示例.push({类别,品质,单价})
        break
      }
    }
  }
  return {任务境界:realm+(L===0?'':stage??'前期'),难度:difficulty,参考总额,同境单件示例,
    说明:'单位为灵石，现金和实物合计参考。示例各选一件独立估算，普通装备和消耗品已含奖品加成。按剧情议定，不限价。'}
}

// 仅供规划核对。剧情回报和未定价杂物不折现，私人装备按承诺时的实际完整度估价。
export function 奖品估价(save,q) {
  const 奖品=(q.奖品??[]).map(x=>{
    const item=save.物品库[x.物品ID]
    const detail={...x,境界:item.大境界,品质:item.品质,制造加成:item.制造加成??0}
    if(item.类型==='杂物' && item.价值==null) return detail
    const 完整度=q.人物ID && x.类别==='装备'?save.人物[q.委托方].持有.装备[x.编号].完整度:100
    return {...detail,单价:估值(item,{完整度}).单价}
  })
  const 合计=奖品.reduce((sum,x)=>sum+(x.单价??0)*x.数量,q.灵石??0)
  return {灵石:q.灵石??0,奖品,...(Number.isSafeInteger(合计)&&{可估价合计:合计}),
    ...(q.剧情回报||奖品.some(x=>x.单价==null)?{说明:'剧情回报和未定价杂物未折价。'}:{})}
}
