import { 五维 } from './curves.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'
import { 五维偏向, 偏向权重 } from '../character/races.mjs'

const 维度参数=Object.fromEntries(五维.map(k=>[k,{type:'integer',minimum:0}]))
export const 分配工具={type:'function',function:{
  name:'allocate_attributes',
  description:'仅玩家明确指定时分配本人待分配的五维点数，可分次。points 填本次各项增加量。每次大境界奖励同项累计最多 2 点。与打坐、突破共用 step，不耗时。',
  parameters:{type:'object',additionalProperties:false,required:['step','points'],properties:{
    step:{type:'integer',minimum:1},
    points:{type:'object',additionalProperties:false,properties:维度参数,minProperties:1}
  }}
}}

const 合计=points=>Object.values(points).reduce((a,b)=>a+b,0)
const 非负=n=>Number.isSafeInteger(n) && n>=0
function 额度(p) {
  const 记录=Object.values(p.突破记录??{})
  const 批次=记录.map(x=>{
    if (!非负(x.五维点数) || x.五维点数<5 || x.五维点数>8 || !x.已分配 ||
        !Object.entries(x.已分配).every(([k,n])=>五维.includes(k) && 非负(n) && n<=2))
      throw Error('突破记录无效')
    const 余=x.五维点数-合计(x.已分配)
    if (余<0) throw Error('突破记录超额')
    return {余,已分配:x.已分配}
  }).filter(x=>x.余)
  if (!非负(p.待分配??0) || 批次.reduce((n,x)=>n+x.余,0)!==(p.待分配??0)) throw Error('待分配余额与突破记录不符')
  return 批次
}

export const 技艺偏向={
  炼体:['根骨','机敏'],御物:['机敏','气感'],咒法:['气感','悟性'],阵法:['悟性','神魂'],
  神识:['神魂','悟性'],幻术:['神魂','机敏'],炼器:['根骨','悟性'],驯兽:['神魂','机敏'],
  培育:['气感','悟性'],医术:['悟性','神魂'],炼丹:['悟性','气感'],制符:['机敏','悟性']
}

export function 自动加点(p,总点) {
  const 技艺={...p.技艺?.战斗类,...p.技艺?.生产类}
  const 主修=Object.keys(技艺偏向).filter(k=>技艺[k]>0).sort((a,b)=>技艺[b]-技艺[a])[0]
  const [主,次]=技艺偏向[主修]??[]
  const 种族偏向=五维偏向[p.种族]
  const 点数=Object.fromEntries(五维.map(k=>[k,0]))
  // 主修优先，兼顾种族既有倾向。同权先补低项，同一项第二点权重减半。
  const 权重=k=>(k===主?2.5:k===次?1.5:1)*(k===种族偏向?偏向权重:1)/(1+点数[k])
  for (let i=0;i<总点;i++) {
    const 首选=五维.filter(k=>点数[k]<2).sort((a,b)=>权重(b)-权重(a) || p.属性[a]-p.属性[b])[0]
    点数[首选]++
  }
  return Object.fromEntries(Object.entries(点数).filter(([,n])=>n))
}

export function 发放点数(p,目标,品质,五维点数) {
  额度(p)
  p.突破记录??={}
  if (Object.hasOwn(p.突破记录,目标)) throw Error('该境界已经发放过五维奖励')
  p.突破记录[目标]={品质,五维点数,已分配:{}}
  p.待分配=(p.待分配??0)+五维点数
  if (p.npc信息) {
    const 加点=自动加点(p,五维点数)
    for (const [k,n] of Object.entries(加点)) p.属性[k]+=n
    p.突破记录[目标].已分配=加点
    p.待分配-=五维点数
    return {...加点}
  }
}

export function 分配预览(p) {
  const 批次=额度(p)
  return {待分配:p.待分配??0,单项剩余额度:Object.fromEntries(五维.map(k=>[k,
    批次.reduce((n,x)=>n+Math.min(x.余,2-(x.已分配[k]??0)),0)]))}
}

// 玩家只看一个池。依次尝试从旧奖励中扣点，如果后面的属性受限，改用其他批次。
// 每个境界最多 8 点，每项最多 2 点。只操作本次结算副本。
function 分摊(批次,增加) {
  const 项目=五维.filter(k=>增加[k])
  function 分配(i,j,剩余) {
    if (!剩余) return i+1===项目.length || 分配(i+1,0,增加[项目[i+1]])
    if (j===批次.length) return false
    const k=项目[i], x=批次[j], 原=x.已分配[k]??0
    const 最大=Math.min(剩余,x.余,2-原)
    const 后续=批次.slice(j+1).reduce((n,y)=>n+Math.min(y.余,2-(y.已分配[k]??0)),0)
    for (let n=最大;n>=Math.max(0,剩余-后续);n--) {
      x.余-=n
      if (n) x.已分配[k]=原+n
      if (分配(i,j+1,剩余-n)) return true
      x.余+=n
      if (原) x.已分配[k]=原
      else delete x.已分配[k]
    }
    return false
  }
  return 分配(0,0,增加[项目[0]])
}

export function 分配结算(input,name,args) {
  if (!Number.isSafeInteger(args?.step) || args.step<1 || Object.keys(args).some(k=>!['step','points'].includes(k)))
    throw Error('分配仅接受 step 和 points')
  const 增加=args.points
  if (!增加 || Array.isArray(增加) || typeof 增加!=='object' ||
      !Object.entries(增加).every(([k,n])=>五维.includes(k) && 非负(n)) || !合计(增加))
    throw Error('请提供五维的非负整数增加量，至少分配 1 点')
  if (input.战况) throw Error('战斗中不可分配属性')
  const save=structuredClone(input), p=save.人物[name]
  if (p?.npc信息) throw Error('NPC 突破时已自动分配')
  if (!p || p.寿元.年龄>=p.寿元.寿命 || p.资源池.气血损失>=人物气血上限(p)) throw Error('人物不存在、死亡或寿尽')
  const 批次=额度(p)
  if (合计(增加)>(p.待分配??0)) throw Error('待分配点数不足')
  if (!分摊(批次,增加)) throw Error('每次突破同一属性累计至多加 2 点，请重新分配')
  for (const [k,n] of Object.entries(增加)) {
    if (!非负(p.属性[k]) || !非负(p.属性[k]+n)) throw Error('属性数值无效')
    p.属性[k]+=n
  }
  p.待分配-=合计(增加)
  return {save,elapsedSeconds:0,变化:{待分配:-合计(增加)},分配:{增加:{...增加},属性:{...p.属性},...分配预览(p)}}
}
