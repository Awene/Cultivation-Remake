import { 基数, 状态, 修正, 连续修正, 有效攻击次数, 层级, 基础寿耗 } from './rules.mjs';
import { 公开攻势, 受击评估 } from './preparation.mjs';
import { 每次消耗 } from './status.mjs';
import { 周期项目, 周期基础量 } from './periodic.mjs';

const 有盾 = p => 状态(p).find(x => x.名称 === '护盾')?.层数 ?? 0;
export const 余寿 = p => p.寿元 ? p.寿元.寿命 - p.寿元.年龄 : 0;
export const 可叠加耗寿 = ctx => ctx.意愿 === '死战' || (ctx.意愿 === '好战' && 局势(ctx).危急);
export const 追逃速度 = (v,key) => v.遁速 && 连续修正(v.遁速,key,v.修正源);

// 只估计已知损耗，不替试算触发效果、投骰或扣层。流血按下一次主动出手预留。
export function 持续损耗(ctx, 轮数, 副作用) {
  const { p,v } = ctx;
  const entries = [...p.资源池.常规状态.map(x => ({ 状态:{...x}, 战斗:false })),
    ...p.资源池.战斗状态.map(x => ({ 状态:{...x}, 战斗:true }))];
  if (副作用) entries.push({ 状态:{...副作用}, 战斗:副作用.名称 !== '中毒' });
  let 气血 = v.气血;
  for (let i=0; i<轮数 && 气血>0; i++) {
    const active = entries.filter(x => x.状态.层数 > 0);
    const bleed = active.reduce((n,x) => n + (x.状态.名称 === '流血' ? x.状态.层数 : 0),0);
    for (const x of 周期项目(active,bleed,基数(v.L))) {
      if (x.恢复 || x.资源 !== '气血') continue;
      气血 -= 修正(周期基础量(x,{...v,气血}),'周期效果量',v.修正源);
      if (气血 <= 0) return v.气血;
    }
    for (const x of active) x.状态.层数 -= 每次消耗(x.状态);
  }
  return v.气血 - 气血;
}

// 每次决策重建上下文。攻势只看已展示招式和当前可见战力。
export function 局势(ctx) {
  if (ctx.估计) return ctx.估计;
  const { v,p } = ctx;
  const foes = ctx.威胁().filter(x=>x.可行动);
  const 追兵 = foes.sort((a,b) => 追逃速度(b.v,'追击速度') - 追逃速度(a.v,'追击速度'))[0];
  const 追速 = 追兵 ? 追逃速度(追兵.v,'追击速度') : 0;
  const 逃速 = 追逃速度(v,'逃跑速度');
  const incoming = foes.map(x=>({...公开攻势(x.v,x.上次出招),次数:有效攻击次数(x.数量)}));
  const { 预期承伤,最大单击 } = 受击评估(p,v,incoming);
  const 周期 = 持续损耗(ctx,1);
  const 有效气血 = v.气血 + 有盾(p);
  const 受保护 = 状态(p).some(x=>x.名称 === '被保护' && ctx.队伍().some(u=>u.id===x.来源 && u.可行动));
  const 伤害 = (受保护 ? 0 : 预期承伤) + 周期;
  const 生存轮数 = 伤害 ? 有效气血 / 伤害 : Infinity;
  const 危急 = 生存轮数 < 2 || 有效气血 <= v.气血上限 * 0.3;
  return ctx.估计 = { 有效气血, 周期, 受保护, 预期承伤, 最大单击, 生存轮数, 危急,
    追兵, 逃速, 追速, 难逃:!!追兵 && 逃速 <= 追速 * 0.6 };
}

// 只对本次决策开放允许的代价。明确指定的下一动作优先留费。
export function 可付代价(ctx, cost, 物品) {
  const { p,v,意愿,玩家侧,类型,预留 } = ctx;
  const 负担 = cost.气血 || cost.寿命 || 物品?.副作用;
  if (!负担) return true;
  if (玩家侧 || 类型 !== '死斗' || (p.类别 === '傀儡' && (cost.气血 || cost.寿命))) return false;
  if (cost.寿命) {
    const spare = 余寿(p) - cost.寿命 - (预留?.寿命 ?? 0);
    if (p.类别 || spare < 0 || (!spare && (意愿 !== '死战' || 预留))) return false;
    if ((ctx.已耗寿 || 预留?.寿命) && !可叠加耗寿(ctx)) return false;
    if (!['好战','死战'].includes(意愿) && !局势(ctx).危急 && 物品?.效果?.施加状态?.参数 !== '逃跑速度') return false;
  }
  if (!cost.气血 && !物品?.副作用) return true;
  const left = v.气血 - cost.气血 - (预留?.气血 ?? 0) - 持续损耗(ctx,2,物品?.副作用);
  return left > 0;
}

export function 燃血费用(ctx,cost) {
  if (ctx.玩家侧 || ctx.p.类别 || ctx.类型 !== '死斗' || ctx.目标?.类型 === '撤退') return;
  if (cost.寿命 && !可叠加耗寿(ctx)) return;
  const 新费用 = { ...cost, 寿命:cost.寿命 + 基础寿耗(ctx.v.L) };
  if (可付代价(ctx,新费用)) return 新费用;
}

// 稀有度是取用门槛，不改物品实际强度。越阶物和同阶地天品留给关键时机。
export function 用物门槛(ctx,item) {
  const diff = item.大境界 ? 层级(item.大境界) - Math.floor(ctx.v.L) : 0;
  const last = item.数量 === 1 ? 5 : 0;
  if (diff < 0) return 0;
  if (diff > 0) return 80 + last;
  return ({ 凡:0, 黄:5, 玄:25, 地:67, 天:75 }[item.品质] ?? 0) + last;
}
