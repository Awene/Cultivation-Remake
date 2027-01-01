import { 取样 } from '../crafting/names.mjs'
import { 扣除一件 } from '../combat/items.mjs'
import { hashText } from '../settlement/mvu-commit.mjs'
import { timeBudget } from './time-budget.mjs'
import { makeConnection } from './connections.mjs'

const day=86400
// 只累计在外办事的有效时间。修炼、研习、休养、耽搁均不参与抽取。
function exposure(x) {
  return x.赶路+x.采集游历+Math.floor(x.生产经营/4)+Math.floor(x.其他事务/10)
}
function interval(key,i,travel) {
  const roll=取样([key,i,'间隔'])()
  if (!i) return (1+Math.floor(roll*(travel?30:180)))*day
  return (120+Math.floor(roll*241))*day*Math.min(4,i)
}

export function startEncounters(p,r,limits) {
  if (r.遭遇) return
  const t=r.离场时间
  const key=hashText(JSON.stringify([p.人物ID,t.年,t.月,t.日,t.时辰,t.秒]))
  r.遭遇={
    标识:key,序号:0,下次:exposure(r.累计秒)+interval(key,0,r.优先事务?.活动==='赶路'),
    上限:{气血:Math.floor(limits.气血上限*3/10),灵气:Math.floor(limits.灵气上限/2)},
    累计:{气血:0,灵气:0,寿命:0,耽搁秒:0},最近:[]
  }
}

// 二分查找实际触发的那一秒。突破、状态到期或寿尽都可能先发生。
export function encounterSpan(r,elapsed,limit) {
  const due=r.遭遇.下次
  if (exposure(timeBudget(r,elapsed+limit))<due) return limit
  let lo=1,hi=limit
  while (lo<hi) {
    const mid=lo+Math.floor((hi-lo)/2)
    if (exposure(timeBudget(r,elapsed+mid))<due) lo=mid+1
    else hi=mid
  }
  return lo
}

const safeKeys=['名称','描述','类型','形式','品质','大境界','五行精华','效果']
const safeEffects=['恢复气血','恢复灵气','获得护盾']
// 只认可生成器或定稿自带的普通防护与补给丹药。外部交接过的同编号整叠受保护。
function supplies(save,p) {
  for (const [id,n] of Object.entries(p.持有?.物品??{})) {
    if (!Number.isSafeInteger(n) || n<1 || p.npc信息.外来随身品?.includes(id)) continue
    if (!id.endsWith('/随身1')) continue
    const owner=id.slice(0,-'/随身1'.length)
    if (owner!==p.人物ID && save.人物[owner]!==p) continue
    const item=save.物品库?.[id]
    if (item?.类型!=='消耗品' || item.品质!=='凡' || item.形式!=='丹药' ||
        Object.keys(item).some(k=>!safeKeys.includes(k)) || /信物|寄存|受托|托付|借|代管|突破|任务/.test(item.名称+item.描述)) continue
    const effects=Object.keys(item.效果??{})
    if (effects.length===1 && safeEffects.includes(effects[0]) && item.效果[effects[0]]>0) return {id,item}
  }
}

// 一次只有一种结果。不扣装备、灵石、素材，不施加持续伤害或永久状态。
export function resolveIncident(save,p,r,limits,kind,key,elapsed) {
  const log=r.遭遇,loss=log.累计,pool=p.资源池
  if (['友人','弟子','仇敌'].includes(kind)) return makeConnection(p,r,kind,key)
  if (kind==='耽搁') {
    const delay=Math.min(7*day-loss.耽搁秒,(1+Math.floor(取样([key,'绕路'])()*3))*day)
    if (delay<=0) return
    log.受阻={开始秒:elapsed,此前秒:loss.耽搁秒}
    loss.耽搁秒+=delay
    return {类型:kind,事由:'前路塌方，需绕路另寻通道。',耽搁秒:delay}
  }
  if (kind==='负伤') {
    // 既有毒伤、潜伏或禁疗期间不另添伤势，避免随机损失间接致死。
    if (pool.潜伏?.length || pool.常规状态?.length) return
    const max=limits.气血上限
    const cost=Math.min(log.上限.气血-loss.气血,Math.ceil(max/10),
      max-pool.气血损失-Math.ceil(max*3/10))
    if (cost<=0) return
    pool.气血损失+=cost
    loss.气血+=cost
    return {类型:kind,事由:'避让坠石时受了轻伤，已脱险。',气血:cost}
  }
  if (kind==='耗灵') {
    const max=limits.灵气上限
    const cost=Math.min(log.上限.灵气-loss.灵气,Math.ceil(max/5),max-pool.灵气损失)
    if (cost<=0) return
    pool.灵气损失+=cost
    loss.灵气+=cost
    return {类型:kind,事由:'误入残阵，耗费灵气破开阵障。',灵气:cost}
  }
  if (kind==='耗物' && !loss.消耗品) {
    const found=supplies(save,p)
    if (!found) return
    const {id,item}=found
    扣除一件(p.持有.物品,id)
    loss.消耗品={物品ID:id,名称:item.名称,数量:1}
    return {类型:kind,事由:'撤离险地时遗失一枚随身丹药。',消耗品:loss.消耗品}
  }
  if (kind==='损寿' && !loss.寿命) {
    p.寿元.寿命--
    loss.寿命=1
    if (p.寿元.年龄>=p.寿元.寿命) r.状态='坐化'
    return {类型:kind,事由:'被卷入灵力乱流，燃耗一年寿元脱身。',寿命:1,寿限:p.寿元.寿命,
      ...(r.状态==='坐化' && {坐化:true})}
  }
}

function choose(roll) {
  if (roll<0.25) return '耽搁'
  if (roll<0.42) return '负伤'
  if (roll<0.56) return '耗灵'
  if (roll<0.66) return '耗物'
  if (roll<0.68) return '损寿'
  if (roll<0.84) return '友人'
  if (roll<0.92) return '弟子'
  return '仇敌'
}

export function checkEncounter(save,p,r,limits,elapsed) {
  const log=r.遭遇
  if (exposure(r.累计秒)<log.下次) return
  const i=++log.序号
  log.下次+=interval(log.标识,i)
  const key=log.标识+'/'+i
  const kind=choose(取样([key,'遭遇'])())
  const outcome=resolveIncident(save,p,r,limits,kind,key,elapsed)
  if (!outcome) return
  const receipt={id:'off_'+key,时间:{...r.结算至},...outcome}
  log.最近.push(receipt)
  if (log.最近.length>6) log.最近.shift()
  if (receipt.寿命) log.损寿回执=receipt
  return receipt
}
