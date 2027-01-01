import { 攻击技艺, 动作费用, 技艺结果, 状态, 参数, 层级, 精神免疫, 有效攻击次数 } from './rules.mjs';
import { 战斗单效, 对敌效果, 符箓攻方 } from './consumables.mjs';
import { 读取物品 } from './items.mjs';
import { 行动限制, 强控 } from './status.mjs';
import { 可驱散 } from './effect-tools.mjs';
import { 进攻选择, 濒危, 输出能力, 目标权重, 控制收益, 预估联动, 试招 } from './tactics.mjs';
import { 公开攻势, 受击评估, 受伤预估, 命中预估 } from './preparation.mjs';
import { 局势, 余寿, 可付代价, 燃血费用, 用物门槛 } from './risk.mjs';
import { 攻阵选择, 结阵选择 } from './formation-strategy.mjs';

// 实际选招与付不起时的同类改令共用候选；只有正常托管比较所有敌人的实际防护。
function 攻击候选(v, 已学, { 缴械, 沉默, 封灵, 蓄力, 基础招式 = false, 试算 = 动作费用, 原招, reserve = 0, 可用灵气 = v.灵气, 自主 }) {
  const budget = 基础招式 || 封灵 ? 0 : 可用灵气 - reserve;
  const weapons = 缴械 || 原招?.装备 === null ? [] : v.配装.进攻.filter(x =>
    x.进攻设置 === '自动使用' || x.名称 === 原招?.装备);
  if (原招?.装备) weapons.sort((a,b) => Number(b.名称 === 原招.装备) - Number(a.名称 === 原招.装备));
  const candidates = [];
  for (const 方式 of 原招 ? [原招.方式] : ['近身','御物','咒术','神识']) {
    if (沉默 && 方式 === '咒术') continue;
    const physical = 方式 === '近身' || 方式 === '御物';
    const kind = physical ? 方式 : 攻击技艺[方式];
    const arts = [...已学].filter(([,x]) => x.类型 === kind);
    if (!physical && !原招 && !arts.length) continue;
    const options = physical ? weapons.filter(x => x.装备.攻击动作[方式]) : [undefined];
    const add = (item, id, 招式) => {
      const 武器 = item?.装备 ?? (方式 === '近身' ? v.天然攻击 : undefined);
      const costN = 招式?.消耗蓄力;
      const n = costN === '全部' ? 蓄力 : costN ?? 0;
      // 被动改令不替玩家消耗蓄力。正常托管按实有层数试算命中、费用与伤害。
      if (costN && (蓄力 === undefined || n > 蓄力)) return;
      const cost = 试算(v,[武器,招式],n);
      if (cost.灵气 > budget || (自主 ? !可付代价(自主,cost) : cost.气血 || cost.寿命)) return;
      const 动作 = { 类型:'攻击', 方式, ...(physical && { 装备:item?.名称 ?? null }), ...(id && { 功法:id }) };
      const 普通 = { 动作, 武器, 招式, ...cost, 消耗层数:n };
      candidates.push(普通);
      const 加力 = 自主 && 燃血费用(自主,cost);
      if (加力) candidates.push({ ...普通, ...加力, 动作:{...动作,燃血:true} });
    };
    const start = candidates.length;
    for (const item of options) {
      if (!基础招式) for (const [id,术] of arts) {
        if (id !== 原招?.功法) add(item,id,术);
      }
      add(item);
    }
    if (方式 === '近身' && !candidates.slice(start).some(x=>!x.寿命 && !x.气血)) {
      if (!基础招式 && !缴械) for (const [id,术] of arts) {
        if (id !== 原招?.功法) add(undefined,id,术);
      }
      add();
    }
  }
  return candidates;
}

export function 托管攻击(目标, v, 已学, options) {
  let best = -1, move;
  for (const { 动作, 招式 } of 攻击候选(v, 已学, options)) {
    if (精神免疫(options.对手, 动作.方式)) continue;
    const score = 技艺结果(v, 攻击技艺[动作.方式]).威力加值 + (招式?.基础数值.伤害 ?? 0);
    if (score > best) { best=score; move=动作; }
  }
  return { 目标, ...(move ?? { 类型:'攻击', 方式:'近身', 装备:null }) };
}
export function 托管额外(p) {
  return p.类别 !== '傀儡' && p.资源池.灵气损失 > 0 ? { 类型: '聚气' } : { 类型: '跳过' };
}

const has = (p,k) => 状态(p).some(x => x.名称 === k);
function 可用攻击(u, 蓄力, 可用灵气, 自主) {
  return 攻击候选(u.v, u.已学, {
    缴械:has(u.p,'缴械'), 沉默:has(u.p,'沉默'), 封灵:has(u.p,'封灵'),
    蓄力, 可用灵气, 自主, 试算:(_,sources,n) => u.试算(sources,n),
  });
}
const ratio = v => v.气血 / v.气血上限;
function 可用(ctx, source, mana = ctx.可用灵气 ?? ctx.v.灵气) {
  const cost = ctx.试算(source);
  return !cost.气血 && !cost.寿命 && (!cost.灵气 || (!has(ctx.p,'封灵') && cost.灵气 <= mana));
}

// 同一辅助效果只在目标确有需要时使用，分值用于比较动作，不参与实际强度计算。
function 受益(e, p, v) {
  const hp = ratio(v), loss = v.气血上限 - v.气血;
  if (e.恢复气血 || e.修复结构) {
    if (Boolean(e.修复结构) !== (p.类别 === '傀儡') || hp > 0.6 || (e.恢复气血 && has(p,'禁疗'))) return 0;
    return 90 + (1-hp)*30 + Math.min(loss,e.恢复气血 ?? e.修复结构)/v.气血上限*15;
  }
  if (e.驱散) {
    const affected = 状态(p).filter(x=>e.驱散.状态==='控制' ? 行动限制.includes(x.名称) : 可驱散(x,e.驱散));
    return affected.some(x=>强控.includes(x.名称)) ? 140 : affected.length ? 85 : 0;
  }
  if (e.获得护盾 && hp <= 0.75 && !has(p,'护盾')) return 80-hp*10;
  return 0;
}

// 增伤优先交给输出最高的可行动者，防护交给血少的队友。同类效果不重复覆盖。
function 强化收益(x, u, top) {
  if (状态(u.p).some(s => s.效果?.[x.参数])) return 0;
  if (x.参数 === '伤害') return top ? 60 * 输出能力(u) / top : 0;
  if (x.参数 === '受伤倍率') return 濒危(u) ? 100 : 40 * (1 - ratio(u.v));
  if (['遁速','控制抵抗'].includes(x.参数)) return 25;
  return 0;
}

function 筛选敌人(ctx) {
  const goal = ctx.目标;
  const enemies = ctx.敌队();
  if (!['俘获','击杀'].includes(goal?.类型)) return enemies;
  if (ctx.嘲讽者 && goal.类型 === '击杀') return enemies;
  return enemies.filter(x => x.id === goal.目标 || (x.集群 && x.集群 === goal.目标));
}

// 能否先解决威胁。只试自己的可用招式，队友按公开攻势折算，保留保护与集群的影响。
function 取胜估计(ctx) {
  const 招式 = ctx.可行动 ? 可用攻击(ctx,状态(ctx.p).find(x=>x.名称==='蓄力')?.层数 ?? 0,ctx.可用灵气,ctx) : [];
  const 协攻 = ctx.队伍().filter(u=>u.id !== ctx.id && u.可行动)
    .map(u=>({...公开攻势(u.v,u.上次出招),次数:1}));
  let 轮数 = 0, 可反杀 = false;
  for (const x of ctx.敌队()) {
    const hp = x.v.气血 + (状态(x.p).find(s=>s.名称==='护盾')?.层数 ?? 0);
    let damage = 0;
    for (const 招 of 招式) {
      const r = 试招(ctx,招,x);
      if (!r?.parts) continue;
      const value = r.parts.reduce((n,t)=>n+t.普通*r.hit.平击+t.暴击*r.hit.暴击,0)/r.parts.length;
      // 耗寿的关键一击可以反杀，但不当作每轮都能用的常规输出。
      if (!招.寿命 && !招.气血) damage = Math.max(damage,value);
      if (r.可击败 && r.hit.命中 >= 0.25 && !x.受保护 && x.数量 === 1) 可反杀 = true;
    }
    damage += 受击评估(x.p,x.v,协攻).预期承伤;
    轮数 += damage ? hp * 有效攻击次数(x.数量) / damage : Infinity;
  }
  return {轮数, 可反杀};
}

function 试用攻击符(v,item,敌人) {
  const 攻 = 符箓攻方(v,层级(item.大境界),item);
  const args = { 攻, 守:敌人.v, 方式:'咒术', 符箓:true, 招式:item };
  const hit = 命中预估(args);
  if (!item.效果.直接伤害) return { hit };
  const shield = 状态(敌人.p).find(x=>x.名称==='护盾')?.层数 ?? 0;
  const hp = 敌人.v.气血 + shield;
  const parts = 受伤预估(args,敌人.可格挡,hit.攻分);
  const 斩杀 = parts.every(x=>x.普通 >= hp);
  const loss = parts.reduce((n,x)=>n+hit.平击*Math.min(hp,x.普通)+hit.暴击*Math.min(hp,x.暴击),0)/parts.length;
  return { hit, 斩杀, 比例:loss/hp };
}

function 能救场(ctx,用物) {
  const { 周期,预期承伤 } = 局势(ctx);
  const 足量 = e => (e.恢复气血 && !has(ctx.p,'禁疗') && e.恢复气血 >= Math.max(周期,预期承伤 * 0.6))
    || (e.获得护盾 && !周期 && e.获得护盾 >= 预期承伤 * 0.6)
    || (e.驱散 && 周期 && 状态(ctx.p).some(x=>可驱散(x,e.驱散)))
    || (!周期 && ctx.敌队().length === 1 && 强控.includes(e.施加状态?.名称 ?? e.施加状态)
      && !has(ctx.敌队()[0].p,'霸体'));
  for (const u of ctx.队伍()) {
    if (!u.可行动) continue;
    for (const 术 of u.已学.values()) {
      if (['辅助','幻术'].includes(术.类型) && 术.特殊效果.some(足量) && 可用(u,[undefined,术])) return true;
    }
  }
  if (用物) for (const key of Object.keys(ctx.p.持有.物品 ?? {})) {
    const item = 读取物品(ctx.p.持有.物品,key,ctx.物品库);
    const e = 战斗单效(item);
    if (!e || item.副作用 || !可用(ctx,[item])) continue;
    if (足量(e)) return true;
    if (e.直接伤害 && !周期 && ctx.敌队().length === 1 && !ctx.敌队()[0].保留
      && 试用攻击符(ctx.v,item,ctx.敌队()[0]).斩杀) return true;
  }
  return false;
}

export function 明显劣势(ctx,用物) {
  if (ctx.目标?.类型 === '撤退') return false;
  const { 生存轮数,周期,最大单击,有效气血,受保护 } = 局势(ctx);
  if (周期 >= ctx.v.气血) return !能救场(ctx,用物);
  if (受保护 || (生存轮数 >= 2 && 最大单击 < 有效气血 && ctx.连续受控 < 2)) return false;
  const { 轮数,可反杀 } = 取胜估计(ctx);
  return !可反杀 && 轮数 > 生存轮数 * 1.5 && !能救场(ctx,用物);
}

function 决定撤退(ctx) {
  if (ctx.主人 || ctx.p.类别 === '傀儡' || has(ctx.p,'疯狂') || has(ctx.p,'恐惧')) return false;
  if (ctx.目标) return ctx.目标.类型 === '撤退';
  if (ctx.玩家侧 || ctx.集群 || ctx.类型 !== '死斗' || ctx.意愿 === '死战'
    || !ctx.已过轮数 || !ctx.已受创 || ctx.v.气血 >= ctx.v.气血上限) return false;
  const { 生存轮数,有效气血,受保护 } = 局势(ctx);
  if (受保护 || !Number.isFinite(生存轮数)) return false;
  const [血线,倍率] = { 惜命:[0.5,1], 正常:[0.3,1.5], 好战:[0.15,3] }[ctx.意愿];
  const { 轮数,可反杀 } = 取胜估计(ctx);
  if (可反杀 || 轮数 <= 生存轮数) return false;
  return (有效气血 <= ctx.v.气血上限 * 血线 || 轮数 > 生存轮数 * 倍率)
    && !能救场(ctx,ctx.允许用物);
}

export function 考虑求饶(ctx,失败) {
  if (ctx.目标 || !决定撤退(ctx)) return false;
  const { 难逃,生存轮数 } = 局势(ctx);
  return 难逃 || (失败 && 生存轮数 < 2);
}

export function 托管主行动(ctx, mana) {
  const {已学,目标} = ctx;
  const enemies = 筛选敌人(ctx);
  const capture = 目标?.类型 === '俘获';
  if (capture && ctx.嘲讽者 && !enemies.length) return { 类型:'挣脱', 状态:'嘲讽' };
  if (!enemies.length || (capture && ctx.类型 !== '死斗')) return { 类型:'跳过' };
  if (决定撤退(ctx)) {
    ctx.正在撤退 = true;
    const chaser = 局势(ctx).追兵;
    return chaser ? { 类型:'干扰',目标:ctx.嘲讽者 ?? chaser.id } : { 类型:'跳过' };
  }
  let best = -1, fee = Infinity, move;
  const choose = (score, action, cost = 0, 理由) => {
    ctx.候选?.push({动作:action,评分:score,灵气:cost,...(理由 && {理由})});
    if (score > best || (score === best && (cost < fee
        || (cost === fee && move?.功法 && action.类型 === '攻击' && !action.功法)))) {
      best=score; move=action; fee=cost;
    }
  };
  const friends = ctx.队伍();
  const 救急 = !濒危(ctx) && friends.some(u => u.id !== ctx.id && 濒危(u));
  const combo = 预估联动(ctx,enemies,可用攻击,mana);
  const candidates = 可用攻击(ctx,combo.蓄力(ctx),mana,ctx);
  let top;
  for (const [功法,术] of 已学) {
    if (!['辅助','幻术'].includes(术.类型) || !可用(ctx,[undefined,术],mana)) continue;
    if (术.类型 === '幻术') {
      candidates.push({ 动作:{ 类型:'攻击', 方式:'幻术', 功法 }, 招式:术, 灵气:ctx.试算([undefined,术]).灵气 });
      continue;
    }
    top ??= Math.max(...friends.map(输出能力));
    for (const ally of friends) {
      if (ally.p.类别 === '傀儡' && 术.特殊效果.some(e=>e.恢复气血)) continue;
      const fee = ctx.试算([undefined,术]).灵气;
      const score = Math.max(0,...术.特殊效果.map(e => e.获得蓄力
        ? combo.助蓄(ally,e.获得蓄力,fee) : e.施加状态?.类型 === '强化'
          ? 强化收益(e.施加状态, ally, top) : 受益(e,ally.p,ally.v)));
      if (score > 0) choose(score,{类型:'辅助',目标:ally.id,功法},fee);
    }
  }
  const bonus = 攻阵选择(ctx,enemies,candidates,choose);
  for (const x of enemies) 进攻选择(ctx,x,candidates,救急,choose,combo,bonus.get(x.id));
  // 留给同队擒拿者的目标不补刀。
  return move ?? { 类型:'干扰', 目标:enemies[0].id };
}

export function 托管副行动(ctx, 允许用物) {
  const {p,v,物品库,队伍} = ctx;
  const 指定目标 = ['击杀','俘获'].includes(ctx.目标?.类型);
  if (指定目标 && !筛选敌人(ctx).length) return { 类型:'跳过' };
  const 物品栏 = ctx.物品栏 ?? p.持有.物品;
  const retreat = ctx.正在撤退 || 决定撤退(ctx);
  const owner = ctx.主人 && 队伍().find(u=>u.id === ctx.主人);
  const escaping = retreat ? ctx : owner?.目标?.类型 === '撤退' ? owner : null;
  let best = 0, move, 门槛 = 0, 负担 = 0;
  let combo;
  const 联动 = () => combo ??= 预估联动(ctx,筛选敌人(ctx),可用攻击,ctx.可用灵气);
  const 选择 = (score,物品,目标,关键 = false) => {
    if (!(score > 0) || (!关键 && score < 门槛)) return;
    score -= 负担 + 门槛 * 0.15;
    ctx.候选?.push({动作:{类型:'使用',物品,目标},评分:score});
    if (score <= best) return;
    best=score;
    move={类型:'使用',物品,目标};
  };
  if (允许用物 && 物品栏) for (const key of Object.keys(物品栏)) {
    const item = 读取物品(物品栏,key,物品库);
    if (key === ctx.预留物品 && item.数量 <= 1) continue;
    const e = 战斗单效(item);
    if (!e) continue;
    const cost = ctx.试算([item]);
    if (cost.灵气 && (has(p,'封灵') || cost.灵气 > ctx.可用灵气)) continue;
    if (!可付代价(ctx,cost,item)) continue;
    const risky = cost.寿命 || cost.气血 || item.副作用;
    const escape = e.施加状态?.参数 === '逃跑速度';
    const 背水 = cost.寿命 && ['死战','好战'].includes(ctx.意愿) && e.直接伤害;
    if (risky && !局势(ctx).危急 && !(escape && retreat) && !背水) continue;
    const 绝命 = cost.寿命 > 0 && cost.寿命 >= 余寿(p);
    if (绝命 && !e.直接伤害) continue;
    门槛 = 用物门槛(ctx,item);
    负担 = (item.副作用 ? 10 : 0) + 40 * cost.气血 / Math.max(1,v.气血)
      + 10 * cost.灵气 / Math.max(1,ctx.可用灵气) + (cost.寿命 ? 12 : 0);
    if (escape) {
      if (escaping && (escaping !== ctx || (局势(ctx).难逃 && 局势(ctx).生存轮数 >= 1))
        && escaping.v.遁速 > 0 && !状态(escaping.p).some(x=>x.效果?.逃跑速度))
        选择(120,key,escaping.id,true);
      continue;
    }
    if (retreat) continue;
    if (对敌效果(e)) {
      for (const 敌人 of 筛选敌人(ctx)) {
        if (敌人.保留 || ctx.目标?.类型 === '俘获') continue;
        const {hit,斩杀,比例} = 试用攻击符(v,item,敌人);
        if (e.直接伤害) {
          if (!比例 || (!斩杀 && (绝命 || (risky && (比例 < 0.3 || !局势(ctx).危急))))) continue;
          const score = 20 + 75 * 比例 + (斩杀 ? 45 : 0);
          选择(score * 目标权重(敌人),key,敌人.id,斩杀 || (局势(ctx).危急 && 比例>=0.2));
        } else {
          const k = e.施加状态.名称;
          if (k === '印记') {
            选择(联动().施印(敌人,e.施加状态.层数,ctx.试算([item]).灵气),key,敌人.id);
            continue;
          }
          const bonus = 控制收益(k,敌人,!濒危(ctx) && 队伍().some(濒危));
          if (bonus) 选择((37 + bonus * 0.7) * 目标权重(敌人) * (0.5 + hit.命中),key,敌人.id,
            强控.includes(k) && 局势(ctx).危急);
        }
      }
    } else if (e.获得蓄力) {
      for (const ally of 队伍()) 选择(联动().助蓄(ally,e.获得蓄力,ctx.试算([item]).灵气),key,ally.id);
    } else if (e.恢复灵气) {
      for (const u of 队伍()) {
        const net = Math.min(e.恢复灵气,u.v.灵气上限-u.v.灵气) - cost.灵气;
        if (u.v.灵气 <= u.v.灵气上限 * 0.3 && net > Math.max(1,Math.floor(u.v.灵气上限 * 参数.聚气比例)))
          选择(u.id === ctx.主人 ? 75 : 65,key,u.id);
      }
    } else if (e.施加状态) {
      const x = e.施加状态;
      if (x.名称 === '霸体' && !has(p,'霸体')) 选择(40,key,ctx.id);
      if (x.类型 === '强化') {
        const top = Math.max(...队伍().map(输出能力));
        for (const u of 队伍()) 选择(强化收益(x,u,top),key,u.id);
      }
    } else {
      for (const ally of 队伍()) 选择(受益(e,ally.p,ally.v),key,ally.id);
    }
  }
  if (retreat) return move ?? {类型:'逃跑'};
  if (best >= 65) return move;
  const field = 结阵选择(ctx,()=>取胜估计(ctx).轮数);
  return field?.评分 > best ? field.动作 : move ?? 托管额外(p);
}
