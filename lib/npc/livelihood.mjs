// 仅选择已核对的公开产地和工坊。地点的灵气、五行、常驻名单本身都不授予采集权。
import { 大境界 } from '../balance/prices.mjs'
import { 层级 } from '../combat/rules.mjs'
import { 分析生产, 配方判定, 生产成长 } from '../crafting/production.mjs'
import { 估值 } from '../economy/value.mjs'
import { 每年秒数 } from '../growth/cultivation.mjs'
import { 生成定义 } from '../inventory/generate.mjs'

const 日=86400
export const holdsOffice=role=>/长老|脉主|宗主|门主|执事|掌门|坊主|阁主|守将|住持|方丈|首座|堂主|管事|府主|法王|金刚/.test(role)
// 只取普通材料，最后一项为物品大境界上限。未开放的矿井、官田、猎场和秘境不发货。
const 产地={
  loc_fj_04_051:['鸣沙丘','金砂','金',1],
  loc_fj_04_080:['冰隙苔原','冰隙灵苔','木',1],
  loc_fj_04_082:['丹枫药谷','红叶草','木',1],
  loc_fj_04_083:['红叶岭','硬红枫木','木',1],
  loc_fj_04_085:['磨骨荒滩','磨骨石','土',1],
  loc_fj_04_086:['万年松海','铁心松木','木',2],
  loc_fj_04_087:['雪脂松','雪松脂','木',1],
  loc_fj_04_091:['寄舟蟹滩','寄舟蟹壳','水',1],
  loc_fj_17_073:['冥火腐菇坪','冥火腐菇','火',1],
  loc_fj_17_075:['雾泽青鲤渊','青鲤胆','水',1]
}
const 市镇={
  千帆港:['炼器','制符','驯兽'],松津城:['医术','炼丹','培育'],东陵城:['炼器','医术','炼丹'],
  剑麓迎仙镇:['炼器','制符','医术','炼丹'],陨铁铸坊:['炼器'],
  烟雨梵京:['炼丹','医术'],北岸烟雨港:['炼丹','制符','医术']
}

export function localWork(p,record,entry,nodes) {
  const where=record.最后确认地点
  // 只有出发点而无目的地时，保留历史位置，不能继续在原地领俸或采集。
  if (record.优先事务?.活动==='赶路') return {}
  const node=nodes?.[where?.节点]
  const env={灵气浓度:where?.灵气浓度 ?? node?.qi?.level}
  if (env.灵气浓度==null) delete env.灵气浓度
  if (!node || node.hidden || node.id!==where.节点 || (where.节点名 && node.name!==where.节点名)) return env
  const k=大境界.indexOf(p.修炼进度.大境界)
  const source=产地[node.id]
  if (source && node.name===source[0] && node.template==='资源生态') {
    const [,名称,五行,上限]=source
    env.采集={名称,五行,境界:大境界[Math.min(k,上限)]}
  }
  // 按现行目录名定位职务，不能让本局沿用的旧姓名从同名接任者那里领俸。
  const rows=node.roster?.filter(n=>n.name===(entry?.catalogName??entry?.name))??[]
  const member=node.template==='势力宗门' && entry?.homeNodeId===node.id && entry.id===p.人物ID &&
    (entry.faction ? entry.faction.startsWith(node.name) : entry.home===node.name) &&
    rows.length===1 && (Object.hasOwn(rows[0],'npcId') ? rows[0].npcId===entry.id : rows[0].mode==='blueprint')
  if (member && holdsOffice(entry.role)) env.职务=entry.role
  const shop=node.template==='城镇枢纽' ? 市镇[node.name] : undefined
  const tasks=member ? ['炼器','炼丹','制符','医术','驯兽','培育'] : shop
  const skill=record.安排.生产方向.find(k=>tasks?.includes(k))
  if (skill) {
    const L=Math.min(k,2)
    // 工坊提供普通来料和工序，成品归委托人。无私有配方、辅助工具或首创奖励。
    if (['炼器','炼丹','制符'].includes(skill)) {
      const x=原料({名称:'来料',五行:skill==='炼器'?'金':'木',境界:大境界[L]})
      const a=分析生产({人物L:层级(p.修炼进度.大境界,p.修炼进度.小境界),技艺:skill,
        熟练度:p.技艺.生产类[skill],素材:[{...x,物品ID:'来料'}]})
      if (!配方判定(a,'凡').可复刻) return env
    }
    env.委托={技艺:skill,来源L:L}
  } else if (shop && entry?.homeNodeId===node.id && /商人|掌柜|行商/.test(entry.role)) {
    env.委托={来源L:Math.min(k,2)}
  }
  return env
}

function 原料({名称,五行,境界}) {
  const tmp={物品库:{}}
  const id=生成定义(tmp,{form:'素材',name:名称,realm:境界,quality:'凡',element:五行})
  return tmp.物品库[id]
}

function 增加(表,key,n) {
  const total=(表[key]??0)+n
  if (!Number.isSafeInteger(total) || total<0) throw Error('离场收益超出范围 '+key)
  表[key]=total
}

export function gatherPeriod(price,realm) {
  return Math.max(30*日,Math.ceil(4*price*每年秒数/10**大境界.indexOf(realm)))
}

// 只有实际花在该项活动上的整份工时才结算。以本次离场的累计工时算差额，重试和跨年不刷新。
export function earn(save,p,r) {
  const {条件,收益,累计秒,起算秒}=r
  const work=k=>累计秒[k]-起算秒[k]
  const k=大境界.indexOf(p.修炼进度.大境界)
  const credit=(key,amount)=>{
    const diff=amount-收益[key]
    if (diff>0) {
      增加(p.持有,'灵石',diff)
      收益[key]=amount
    }
  }
  if (条件.职务) {
    // 满三十日门务才结一次，每十二期取得本境基数的一成。
    const months=Math.floor(work('其他事务')/(30*日))
    credit('俸禄',Math.floor(months*10**k/120))
  }
  const job=条件.委托
  if (job) {
    const orders=Math.floor(work('生产经营')/(90*日))
    credit('工钱',Math.floor(orders*10**job.来源L/20))
    const count=orders-收益.完工
    if (count && job.技艺) {
      // 生产实践和自练可以指向同一门技艺。只推进新增委托，保留下次计算用的实践读数。
      const skill=r.研习基准[job.技艺]
      const {新值,余量}=生产成长({人物L:层级(p.修炼进度.大境界,p.修炼进度.小境界),
        L:job.来源L,熟练度:skill.整点,助力:{效果:{熟练:0,传承:0}}},{成品数:count,余量:skill.余量})
      Object.assign(skill,{整点:新值,余量})
    }
    收益.完工=orders
  }
  const site=条件.采集
  if (!site || work('采集游历')<30*日) return
  const id='离场采集/'+r.最后确认地点.节点+'/'+site.境界+'/'+site.名称
  const {单价}=估值({类型:'素材',大境界:site.境界,品质:'凡'})
  // 每有效年实物总值至多本境基数的四分之一，并有独立采集周期。
  const period=gatherPeriod(单价,p.修炼进度.大境界)
  const n=Math.floor(work('采集游历')/period)-(收益.素材?.数量??0)
  if (n<=0) return
  const material=原料(site)
  if (Object.hasOwn(save.物品库,id) && JSON.stringify(save.物品库[id])!==JSON.stringify(material))
    throw Error('离场素材定义冲突 '+id)
  save.物品库[id]??=material
  增加(p.持有.物品??={},id,n)
  收益.素材??={物品ID:id,名称:site.名称,单价,数量:0}
  增加(收益.素材,'数量',n)
}
