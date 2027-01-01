// 日常时间只表示投入。修为、物品和收入须由各自的结算系统另行核算。
import { 修炼时间占比 } from '../character/age.mjs'
import { hashText } from '../settlement/mvu-commit.mjs'
import { 自然恢复周期 } from '../growth/clock.mjs'
import { divide } from './time-budget.mjs'
import { holdsOffice } from './livelihood.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'

export const activities=['修炼','生产经营','技艺研习','采集游历','其他事务','赶路','养伤']

function priorities(skills,order=[]) {
  const rank=k=>order.includes(k)?order.indexOf(k):order.length
  return Object.keys(skills ?? {}).filter(k=>skills[k]>0)
    .sort((a,b)=>rank(a)-rank(b) || skills[b]-skills[a])
}

export function dailyPlan(p,role='') {
  const tags=new Set(p.生平 ?? [])
  const has=(...keys)=>keys.some(k=>tags.has(k))
  const base=p.npc信息.日常修炼占比 ?? p.日常修炼占比 ??
    修炼时间占比([...tags],parseInt(hashText(p.人物ID).slice(-8),16)/2**32)
  const production=priorities(p.技艺?.生产类,p.生产倾向)
  const combat=priorities(p.技艺?.战斗类,p.战斗倾向)
  const merchant=has('商贾出身','商贾世家') || /掌柜|商人|商会/.test(role)
  const office=holdsOffice(role)
  const mortal=p.修炼进度.大境界==='凡人'
  const poor=p.持有?.灵石===0 || has('家境贫寒','家道中落')
  const job=production.length>0 || merchant
  // 万分比。留出研习时间后，用个人资历和职责分配其余时间。
  const 修炼=mortal ? 0 : Math.round(base*10000)
  const 技艺研习=has('潜心钻研','专精一道','百艺傍身') ? 1500 : 1000
  const rest=divide(10000-修炼-技艺研习,{
    生产经营:job ? 3+Number(merchant)*5+Number(has('匠人传承'))*3+Number(poor)*3 : 0,
    采集游历:2+Number(has('常年采集'))*5+Number(has('身经百战','散修出身','游学散修'))*2+Number(poor&&!job)*3,
    其他事务:3+Number(office)*5
  })
  const hp=人物气血上限(p)
  const missing=p.资源池.气血损失 ?? 0
  const restSeconds=missing>0 ? Math.ceil((自然恢复周期.气血*Math.min(hp,missing)-(p.资源池.恢复余量?.气血 ?? 0))/hp) : 0
  return {
    日常修炼占比:base,万分比:{修炼,生产经营:rest.生产经营,技艺研习,采集游历:rest.采集游历,其他事务:rest.其他事务},
    生产方向:production,战斗方向:combat,初始休养秒:restSeconds,
    ...(role && {职务:role}),
    ...(p.npc信息.公开档案?.近期打算 && {近期打算:p.npc信息.公开档案.近期打算})
  }
}
