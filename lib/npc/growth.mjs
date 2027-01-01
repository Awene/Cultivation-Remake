// 只推进离场者的个人数据。状态、衰老和死亡由同一个时钟按实际经过的秒数处理。
import { 层级 } from '../combat/rules.mjs'
import { 境界标尺, 每年秒数, 打坐试算, 灵根倍率, 研习倍率 } from '../growth/cultivation.mjs'
import { 突破预览, 突破结算 } from '../growth/breakthrough.mjs'
import { 技艺基数 } from '../growth/scales.mjs'
import { 写入技艺 } from '../growth/proficiency.mjs'
import { 自练后, 专精年数 } from '../growth/self-training.mjs'
import { timeBudget, divide } from './time-budget.mjs'
import { earn } from './livelihood.mjs'

function studyBase(p,r) {
  const {生产方向,战斗方向}=r.安排
  const first=战斗方向[0] ?? 生产方向[0]
  const second=战斗方向.length ? 生产方向[0] ?? 战斗方向[1] : 生产方向[1]
  r.研习权重=first ? {[first]:2,...(second && {[second]:1})} : {}
  r.研习起点=r.累计秒.技艺研习
  r.研习基准={}
  for (const k of new Set([first,second,r.条件.委托?.技艺])) {
    if (!k) continue
    const 组=生产方向.includes(k)?'生产类':'战斗类'
    const 整点=p.技艺[组][k]
    if (整点>0) r.研习基准[k]={组,整点,余量:p.技艺余量?.[k]??0}
  }
}

export function startGrowth(p,r) {
  if (r.收益) return
  // 旧版只记工时，升级后的首次读档以已有累计数为起点，不补发历史奖励。
  r.起算秒={...r.累计秒}
  r.条件??={}
  r.收益={修为:0,排毒:0,技艺:{},工钱:0,俸禄:0,完工:0,突破:[]}
  studyBase(p,r)
}

function study(save,p,r) {
  const stage=境界标尺(p.修炼进度)
  const K=技艺基数(层级(stage.大境界,stage.小境界))
  const 倍率=研习倍率(save,p)
  const seconds=divide(r.累计秒.技艺研习-r.研习起点,r.研习权重)
  for (const [k,b] of Object.entries(r.研习基准)) {
    // 委托只增加实践基准。自练以该基准及本阶累计工时重算，不能把上楼自练所得再次作为起点。
    const t=seconds[k]??0
    if (!t && !r.收益.完工) continue
    let gain=b.余量
    if (t) gain+=自练后(b.整点+b.余量,K,t/每年秒数*倍率,专精年数(stage))-(b.整点+b.余量)
    if (Math.abs(gain-Math.round(gain))<1e-9) gain=Math.round(gain)
    const next=b.整点+Math.floor(gain)
    const added=next-p.技艺[b.组][k]
    if (added) r.收益.技艺[k]=(r.收益.技艺[k]??0)+added
    写入技艺(p,b.组,k,next,gain-Math.floor(gain))
  }
}

// 不使用主角的当前位置、战况或聚灵阵。本人未选丹，不必扫描其他人物的物品。
function personal(p,progress=p.修炼进度) {
  return {人物:{本人:{...p,修炼进度:progress}},物品库:{}}
}

function meditation(save,name,r) {
  const p=save.人物[name], old=p.修炼进度
  if (old.大境界==='凡人' || !Object.hasOwn(灵根倍率,p.灵根?.品阶)) return
  const 地点={世界:r.最后确认地点?.世界,灵气浓度:r.条件.灵气浓度}
  const rate=打坐试算({...save,地点},{人物:name,时长秒:每年秒数})
  const 年进度=rate.年进度,排毒倍率=2*rate.根基.排毒*rate.排毒效率
  const b=r.打坐基准
  if (!b || b.年进度!==年进度 || b.排毒倍率!==排毒倍率) {
    r.打坐基准={年进度,排毒倍率,起点:r.累计秒.修炼,进度:old.修炼进度,丹毒:old.丹毒,
      累计修为:r.收益.修为,累计排毒:r.收益.排毒}
  }
  const base=r.打坐基准
  return seconds=>{
    const amount=年进度*((seconds-base.起点)/每年秒数)
    const 修为=Math.min(100-base.进度,amount)
    const 排毒=Math.min(base.丹毒,amount*排毒倍率)
    return {进度:{...old,修炼进度:base.进度+修为,丹毒:base.丹毒-排毒},
      修为:base.累计修为+修为,排毒:base.累计排毒+排毒}
  }
}

// 在两个限时状态边界之间，找第一个实际投入修炼且可突破的小境界节点。
export function growthSpan(save,name,r,elapsed,limit) {
  const p=save.人物[name]
  const budget=n=>timeBudget(r,elapsed+n)
  const end=budget(limit)
  const before=r.累计秒.修炼
  if (end.修炼===before) return {span:limit,budget:end}
  const project=meditation(save,name,r)
  if (!project) return {span:limit,budget:end}
  const ready=(x,seconds)=>seconds>before && x.进度.小境界!=='后期' && x.进度.修炼进度===100 &&
    突破预览(personal(p,x.进度),'本人').达标
  const result=project(end.修炼)
  if (!ready(result,end.修炼)) return {span:limit,budget:end,result}
  let lo=1,hi=limit
  while (lo<hi) {
    const mid=lo+Math.floor((hi-lo)/2)
    const seconds=budget(mid).修炼
    if (ready(project(seconds),seconds)) hi=mid
    else lo=mid+1
  }
  const actual=budget(lo)
  return {span:lo,budget:actual,result:project(actual.修炼)}
}

export function applyGrowth(save,name,r,{budget,result},alive) {
  const p=save.人物[name]
  r.累计秒=budget
  earn(save,p,r)
  study(save,p,r)
  if (!result) return false
  p.修炼进度=result.进度
  r.收益.修为=result.修为
  r.收益.排毒=result.排毒
  if (result.进度.修炼进度<100) return false
  // 同秒先判寿尽、致命伤和状态到期。后期不擅自冲大境界。
  if (!alive) return false
  if (result.进度.小境界==='后期') {
    r.停留原因='等待大境界突破'
    return false
  }
  const input=personal(p)
  const check=突破预览(input,'本人')
  if (!check.达标) {
    r.停留原因=check.原因??'小境界突破条件不足'
    return false
  }
  const out=突破结算(input,'本人',{step:1})
  const next=out.save.人物.本人
  for (const k of ['修炼进度','境界','寿元','资源池']) if (next[k]) p[k]=next[k]
  r.收益.突破.push({至:out.突破.当前境界,增寿:out.突破.增寿,时间:{...r.结算至}})
  delete r.打坐基准
  delete r.停留原因
  studyBase(p,r)
  return true
}
