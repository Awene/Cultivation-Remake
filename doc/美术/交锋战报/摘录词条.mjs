// file: 试阅只读离线文本。取样时沿用生成器文案，强度直接读战后物品定义。
import {isDeepStrictEqual} from 'node:util'
import {装备类型} from '../../../extension/cultivation-remake/lib/combat/items.mjs'
import {模板,附条件} from '../../../extension/cultivation-remake/lib/effects/catalog.mjs'
import {负面表} from '../../../extension/cultivation-remake/lib/effects/drawbacks.mjs'
import {词条描述,代价描述} from '../../../extension/cultivation-remake/lib/effects/wording.mjs'
import {战斗词池} from '../../../extension/cultivation-remake/lib/consumables/catalog.mjs'

function strength(value){
  return typeof value==='string'?Math.abs(parseFloat(value)):value
}

// 给正式模板代入本件已知强度，连同灵根、低血条件逐字段核对，避免同名词条误用。
function describe(type,item,raw){
  const e=item.触发效果?.[0]
  const root=e?.条件?.灵根
  const key=root?root+'灵根':e?.条件?.自身气血低于?'低血':null
  const n=strength(raw)
  for(const base of 模板){
    const t=key&&base.可附条件?附条件(base,key):base
    if(e&&t.触发!==e.触发)continue
    const test={}
    t.写入(test,n)
    if(isDeepStrictEqual(test,item,true))return [t.名称,词条描述(t,n,type)]
  }
  throw Error('该词条没有匹配的展示文案 '+JSON.stringify(item))
}

function equipment(x){
  const {附加状态=[],...base}=x.效果??{}
  const 词条=Object.entries(base).map(([k,v])=>describe(x.类型,{效果:{[k]:v}},v))
  for(const s of 附加状态)词条.push(describe(x.类型,{效果:{附加状态:[s]}},s.层数))
  for(const e of x.触发效果??[]){
    const {触发,条件,...action}=e
    const raw=e.追加伤害?.伤害??e.引爆?.每层伤害??e.驱散?.层数??
      e.转耗?.比例??e.施加状态?.数值??e.数值??Object.values(action)[0]
    词条.push(describe(x.类型,{触发效果:[e]},raw))
  }
  if(!x.代价)return {词条}
  const {编号}=负面表.find(d=>d.参数===x.代价.参数)
  return {词条,代价说明:代价描述({编号,代价值:x.代价.数值})}
}

export function 摘录词条(x){
  if(装备类型.includes(x.类型))return equipment(x)
  if(x.类型!=='消耗品'||!x.效果)return {}
  // 本批只有单效丹药和符箓。不能完整匹配的物品不凭名称推断功效。
  const v=Object.values(x.效果)[0]
  const n=strength(v?.数值??v?.层数??v)
  const t=战斗词池.find(t=>isDeepStrictEqual(t.生成(n),x.效果,true))
  if(!t)return {}
  const 词条=[[t.名称,t.描述(n)+'。']]
  if(!x.副作用)return {词条}
  return {词条,代价说明:'使用者承受 '+x.副作用.层数+' 层'+x.副作用.名称+'。'}
}
