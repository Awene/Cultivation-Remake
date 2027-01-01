import {
  参数, 基数, 技艺结果, 攻击技艺, 攻击来源, 状态, 精神免疫, 防守结算, 范围修正, 覆盖数量, 印记增伤,
} from './rules.mjs';
import { 实际精华 } from './equipment.mjs';
import { 命中预估, 受伤预估 } from './preparation.mjs';
import { 行动限制, 强控, 打断蓄力 } from './status.mjs';
import { 余寿, 局势, 燃血费用 } from './risk.mjs';

const has = (p, name) => 状态(p).some(x => x.名称 === name);
const 层数 = (u,name) => u.p.资源池.战斗状态.find(x => x.名称 === name)?.层数 ?? 0;
const 耐受 = enemy => enemy.v.气血 + (状态(enemy.p).find(x => x.名称 === '护盾')?.层数 ?? 0);
const 生命比 = u => 耐受(u) / u.v.气血上限;
export const 濒危 = u => 生命比(u) <= 0.35;

// 友方可以交流配装。用可行动者的实战技艺和武器估计谁最能利用强化。
export function 输出能力(u) {
  if (!u.可行动) return 0;
  const v = u.v;
  let best = 0;
  for (const mode of ['近身','御物','咒术','神识']) {
    const 武器 = v.配装.进攻.filter(x => x.进攻设置 === '自动使用' && x.装备.攻击动作[mode]);
    if (mode === '御物' && !武器.length) continue;
    const 金 = 武器.length ? Math.max(...武器.map(x => 实际精华(x.装备).金))
      : mode === '近身' ? 实际精华(v.天然攻击).金 ?? 0 : 0;
    best = Math.max(best, 技艺结果(v,攻击技艺[mode]).威力加值 + 金);
  }
  return (基数(v.L) * 参数.攻击倍率 + best) * (u.待行动 ? 1.1 : 1);
}

export function 目标权重(x) {
  const threat = Math.min(1, (x.上次出招?.攻击 ?? 0) / x.v.气血上限);
  return (x.主人 ? 0.85 : x.有随从 ? 1.2 : 1) * (x.可行动 ? 1 : 0.85)
    * (1 + threat * 0.2 + (x.已用辅助 ? 0.18 : 0));
}

export function 控制收益(name, enemy, 救急) {
  if (typeof name !== 'string' || name === '印记' || has(enemy.p,name)) return 0;
  if (行动限制.includes(name) && (has(enemy.p,'霸体') || 强控.some(x => has(enemy.p,x)))) return 0;
  if (name === '嘲讽') return 救急 ? 120 : 8;
  if (强控.includes(name)) return 救急 ? 92 : 45;
  if (行动限制.includes(name)) return 救急 ? 60 : 28;
  return 6;
}

function 破蓄收益(enemy) {
  // 只用敌人在本场实际释放过的层数。没见过释放，不能推断他会哪一招。
  const seen = enemy.已见释放层数, n = 层数(enemy,'蓄力');
  if (!seen || !n || !enemy.可行动) return 0;
  return (n >= seen ? 32 + Math.min(24,4*n) : 12*n/seen) * (enemy.待行动 ? 1 : 0.7);
}

function 附效(招, enemy, 救急, combo, 速胜) {
  const { 招式, 武器 } = 招;
  let bonus = 0, marks = 0, clear = false;
  function apply(name, count = 1) {
    if (name === '印记') marks += count;
    else {
      bonus += 控制收益(name,enemy,救急);
      if (打断蓄力.includes(name) && !has(enemy.p,'霸体')) clear = true;
    }
  }
  for (const x of 招式?.特殊效果 ?? []) {
    if (x.触发 !== '命中后') continue;
    if (x.施加状态?.类型 === '弱化') bonus += 10;
    else if (x.清空状态 === '蓄力') clear = true;
    else apply(x.施加状态,x.层数);
  }
  for (const item of [武器,...combo.饰品]) {
    const refs = item?.效果?.附加状态;
    if (Array.isArray(refs)) for (const x of refs) apply(x.状态,x.层数);
    else if (refs) apply(refs);
  }
  if (clear && !速胜) bonus += 破蓄收益(enemy);
  if (marks && !速胜) bonus += combo.施印(enemy,marks,招.灵气);
  return bonus;
}

// 按实扣价值截断溢出，额外奖励本次让敌方少一个行动单位的概率。
function 伤害收益(hit, parts, enemy) {
  const hp = 耐受(enemy);
  const value = n => 100 * Math.min(n, hp) / enemy.v.气血上限 + (n >= hp ? 110 : 0);
  let sum = 0;
  for (const x of parts) sum += hit.平击 * value(x.普通) + hit.暴击 * value(x.暴击);
  return sum / parts.length;
}

export function 招式参数(v, { 动作, 武器, 招式, 消耗层数 }, enemy, 印记 = 层数(enemy,'印记')) {
  const 方式 = 动作.方式;
  const 攻 = { ...v, 消耗层数, 燃血:动作.燃血 === true };
  if (招式?.代价?.参数 === '命中') 攻.修正源 = [...v.修正源, { 装备代价:招式.代价 }];
  攻.出招源 = 攻击来源({ 攻, 武器, 招式 });
  const bonus = 印记增伤(招式,印记);
  if (bonus) 攻.出招源.push(bonus);
  if (招式?.代价?.参数 === '伤害') 攻.出招源.push({ 装备代价:招式.代价 });
  if (!enemy.阵法 && 招式?.基础数值?.攻击范围) Object.assign(攻, 范围修正(enemy.体型));
  return { 攻, 方式, 武器, 招式, 守:enemy.v };
}

export function 试招(u,招,enemy,印记) {
  if (enemy.同群保留 && 招.招式?.基础数值?.攻击范围) return;
  if (精神免疫(enemy.p,招.动作.方式)) return;
  const args = 招式参数(u.v,招,enemy,印记);
  const hit = 命中预估(args);
  if (args.方式 === '幻术') return { 招,args,hit };
  const parts = 受伤预估(args,enemy.可格挡,hit.攻分);
  const hp = 耐受(enemy);
  return { 招,args,hit,parts,收益:伤害收益(hit,parts,enemy),
    可击败:parts.every(x => x.普通 >= hp),
    普攻两击:!招.招式 && parts.every(x => x.普通 * 2 >= hp) };
}

// 只比较一次接招和直接出伤。固定层数还差一次积累时可再看一轮，不递归模拟对手。
export function 预估联动(ctx,enemies,可用攻击,mana) {
  const 蓄力 = u => 层数(u,'蓄力');
  const cache = new Map();
  function 比较(u,enemy,气,蓄,印) {
    const key = JSON.stringify([u.id,enemy.id,气,蓄,印]);
    if (cache.has(key)) return cache.get(key);
    let 分 = 0, 可击败 = false, 普攻两击 = false;
    for (const 招 of 可用攻击(u,蓄,气)) {
      if (u.指定 && (u.指定.功法 !== 招.动作.功法 || u.指定.方式 !== 招.动作.方式
        || (u.指定.装备 !== undefined && u.指定.装备 !== 招.动作.装备))) continue;
      const r = 试招(u,招,enemy,印);
      if (!r) continue;
      分 = Math.max(分,r.收益);
      可击败 ||= r.可击败;
      普攻两击 ||= r.普攻两击 && 招.灵气 * 2 <= 气;
    }
    const result = { 分,可击败,普攻两击 };
    cache.set(key,result);
    return result;
  }
  function 接招(u,enemy,加蓄,加印,fee,可再蓄 = false) {
    if (enemy.保留 || ctx.目标?.类型 === '俘获' || !u.可行动 || u.目标?.类型 === '俘获'
        || has(u.p,'疯狂') || has(u.p,'迷惑')) return 0;
    const 指向 = id => id === enemy.id || (enemy.集群 && id === enemy.集群);
    if (u.指定 && (!['攻击','精准','留手','以伤换伤'].includes(u.指定.类型)
        || u.指定.目标类型 === '阵法' || !指向(u.指定.目标))) return 0;
    if (u.目标?.类型 === '击杀' && !指向(u.目标.目标)) return 0;
    if (u.p.资源池.战斗状态.some(x => x.名称 === '嘲讽' && !指向(x.来源))) return 0;
    const learned = [...u.已学.values()];
    if (!learned.some(术 => 加蓄 ? 术.消耗蓄力 : 术.特殊效果?.some(e => e.消耗印记))) return 0;
    const own = u.id === ctx.id, 气 = own ? mana : u.可用灵气;
    const 现蓄 = 蓄力(u), 现印 = 层数(enemy,'印记');
    const now = 比较(u,enemy,气,现蓄,现印);
    if (now.可击败 || (own && now.普攻两击)) return 0;
    const after = steps => 比较(u,enemy,气-(own ? fee*steps : 0),现蓄+加蓄*steps,现印+加印*steps);
    let gain = Math.max(0,after(1).分-now.分);
    if (!gain && 可再蓄 && own && fee*2 <= 气 && learned.some(x =>
      x.消耗蓄力 > 现蓄+加蓄 && x.消耗蓄力 <= 现蓄+2*加蓄)) gain = Math.max(0,after(2).分-now.分)/2;
    return Math.min(65,gain) * (u.待行动 ? 0.95 : 0.75);
  }
  function 助蓄(u,amount,fee) {
    let best = 0;
    for (const enemy of enemies) {
      if (u.id !== ctx.id && 比较(ctx,enemy,mana,蓄力(ctx),层数(enemy,'印记')).可击败) continue;
      best = Math.max(best,接招(u,enemy,amount,0,fee));
    }
    return best;
  }
  function 施印(enemy,amount,fee) {
    // 一份印记只计一名接招者的收益，不能把全队的增伤相加。
    let best = 0;
    for (const u of ctx.队伍()) best = Math.max(best,接招(u,enemy,0,amount,fee));
    return best;
  }
  function 蓄势(招,enemy,速胜) {
    const gain = 招.招式?.特殊效果?.find(e=>e.触发==='动作后' && e.施加状态==='蓄力');
    if (!gain || 速胜 || has(ctx.p,'疯狂')) return 0;
    const amount = (gain.层数 ?? 1) - 招.消耗层数;
    let value = amount > 0 ? 接招(ctx,enemy,amount,0,招.灵气,true) : 0;
    // 动作后蓄力即使落空也能触发落雷，每轮已用过的词条不重复计价。
    const data = { 目标:enemy.承受者, 武器:招.动作.装备, 招式:招.动作.功法, 方式:招.动作.方式 };
    for (const {e} of ctx.触发('获得蓄力后',data)) if (e.追加伤害) {
      const args = { 方式:'追加', 攻:{常驻:[]}, 守:enemy.v, 招式:e.追加伤害 };
      const loss = 防守结算(args,'上身').最终.值.气血伤害;
      value += 100 * Math.min(loss,耐受(enemy)) / enemy.v.气血上限;
    }
    return value;
  }
  return { 蓄力,助蓄,施印,蓄势,饰品:ctx.v.配装.饰品 };
}

// 穿透普通护甲本就会伤甲。只有正面难以奏效时，才专门挑落能显著改变战局的武器。
function 挑落(args, enemy) {
  if (enemy.受保护 || args.方式 === '神识' || args.攻.范围命中 !== undefined) return;
  const hit = 命中预估(args, 参数.精准难度);
  let best;
  for (const x of enemy.v.配装.按槽.values()) {
    if (x.装备.类型 !== '武器' || !x.装备.攻击动作) continue;
    const ratio = 实际精华(x.装备).金 / 基数(enemy.v.L);
    if (ratio < 0.3 || (best && best.比例 >= ratio)) continue;
    const r = 防守结算(args, x.槽, hit.攻分, enemy.可格挡 ? () => 11 : null, x);
    if (r.破甲.length && !r.格挡?.成功) best = { 比例:ratio, 名称:x.名称, 概率:hit.命中 };
  }
  return best;
}

export function 进攻选择(ctx, enemy, 候选, 救急, 选择, combo, 断阵收益 = 0) {
  const 目标 = enemy.id;
  const 权重 = 目标权重(enemy);
  const 俘获 = ctx.目标?.类型 === '俘获' && ctx.类型 === '死斗';
  if (俘获) {
    if (enemy.受保护) return 选择(180, { 类型:'干扰', 目标 });
    // 气血尚足时只用可控的徒手留手削弱。再打一击可能让目标离场时直接擒拿。
    if (enemy.v.气血 > 0.5 * enemy.v.气血上限 && !ctx.v.天然攻击 && !has(ctx.p,'迷惑')) {
      const args = { 攻:ctx.v, 方式:'近身', 守:enemy.v };
      const hit = 命中预估(args, 参数.留手难度);
      const parts = 受伤预估(args, false, hit.攻分);
      if (parts.every(x => x.暴击 < 耐受(enemy)) && parts.some(x => x.普通 > 0))
        return 选择(130, { 类型:'留手', 目标, 方式:'近身', 装备:null });
    }
    const cost = ['死战','好战'].includes(ctx.意愿) && 局势(ctx).危急
      && 燃血费用(ctx,{寿命:0,气血:0});
    const 加力 = cost && cost.寿命 < 余寿(ctx.p);
    return 选择(180, { 类型:'俘获', 目标, ...(加力 && {燃血:true}) });
  }
  if (enemy.保留) return;
  let best = 0;
  const weak = [];
  const options = 候选.map(招=>试招(ctx,招,enemy)).filter(Boolean);
  const 常招 = options.filter(x=>!x.招.寿命 && !x.招.气血);
  const 速胜 = 常招.some(x=>x.可击败);
  const 常招收益 = Math.max(0,...常招.map(x=>x.收益 ?? 0));
  for (const { 招,args,hit,parts,收益,可击败 } of options) {
    const { 动作, 招式 } = 招;
    let 代价 = 0;
    if (招.寿命 || 招.气血) {
      if (速胜) continue;
      const { 危急, 预期承伤 } = 局势(ctx);
      if (招.寿命) {
        const 剩余 = 余寿(ctx.p);
        // 只有死战才有耗尽余寿的候选。能以更小代价击败目标时不选绝命招。
        if (招.寿命 >= 剩余 && !可击败) continue;
        if (options.some(x=>x.可击败 && !x.招.气血 && (x.招.寿命 ?? 0) < 招.寿命)) continue;
        if (ctx.意愿 === '惜命' && !可击败) continue;
        if (!可击败 && (!危急 || 收益 < 常招收益 + 10)) continue;
        代价 += ({惜命:28,正常:17,好战:10,死战:5}[ctx.意愿] + 15 * 招.寿命 / 剩余);
      }
      if (招.气血 && !可击败 && ctx.v.气血 - 招.气血 <= 预期承伤) continue;
      代价 += 100 * (招.气血 ?? 0) / ctx.v.气血;
    }
    const bonus = 可击败 ? 0 : 附效(招,enemy,救急,combo,速胜);
    const setup = combo.蓄势(招,enemy,速胜);
    const submit = (score, a) => {
      score -= 代价;
      if (score <= 0 && 代价) return;
      best = Math.max(best, score);
      const 断阵 = 可击败 && 断阵收益 > 0;
      选择(score * 权重 + (断阵 ? 断阵收益 * hit.命中 : 0), { ...a, 目标 }, 招.灵气, 断阵 ? '击败唯一维持者可同时消阵' : undefined);
    };
    if (动作.方式 === '幻术') {
      if (bonus) submit((bonus + (ctx.p.战斗倾向?.includes('幻术') ? 38 : 0)) * hit.命中, 动作);
      continue;
    }
    const range = 招式?.基础数值?.攻击范围;
    const count = range ? 覆盖数量(range, enemy.数量, enemy.体型) : 1;
    submit((收益 + hit.命中 * bonus) * count + setup, 动作);
    if (range) continue;
    if (parts.some(x => x.普通 !== parts[0].普通 || x.暴击 !== parts[0].暴击)) {
      const aim = 命中预估(args, 参数.精准难度);
      for (const x of parts) submit(伤害收益(aim,[x],enemy) + aim.命中 * bonus + setup, { ...动作, 类型:'精准', 部位:x.部位 });
    }
    if (best < 8 && !代价 && ctx.类型 === '死斗') weak.push([args,招]);
  }
  if (best < 8) for (const [args,招] of weak) {
    const disarm = 挑落(args,enemy);
    if (disarm) 选择(40 * disarm.概率 * Math.min(1, disarm.比例) * 权重,
      { ...招.动作, 目标, 类型:'破甲', 目标装备:disarm.名称, 破甲目的:'挑落' }, 招.灵气);
  }
}
