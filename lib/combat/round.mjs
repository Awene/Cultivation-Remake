import {
  参数, 部位, 攻击技艺, 基数, 层级, 状态, 读数, 速度分, 境界分, 命中, 防守结算, 阵法伤害, 有效攻击次数, 覆盖数量, 范围修正,
  动作费用, 攻击来源, 修正, 连续修正, 基础寿耗, 燃血加分, 精神免疫, 印记增伤, 恢复资源,
} from './rules.mjs';
import { 属性修正, 判定取整, 越阶 } from '../growth/scales.mjs';
import { 种族加成 } from '../character/races.mjs';
import { 附器中 } from '../character/spirits.mjs';
import { 来源列表, 可驱散, 可转移, 补充层数, 转换费用 } from './effect-tools.mjs';
import { 本轮触发器, 校验触发效果 } from './triggers.mjs';
import { 周期项目, 周期基础量 } from './periodic.mjs';
import { 登记潜伏, 推进潜伏 } from './status.mjs';
import { 展开参战集群, 收回参战集群 } from './groups.mjs';
import { 建立功法索引, 展开数值状态 } from './arts.mjs';
import { 管理阵法, 注灵上限 } from './formations.mjs';
import { 出战调度, 回写出战单位 } from './deployment.mjs';
import { 环境目标, 校验环境伤害 } from './environment.mjs';
import { 托管攻击, 托管额外, 托管主行动, 托管副行动, 考虑求饶, 明显劣势 } from './autoplay.mjs';
import { 目击出招, 计划准备, 指定准备 } from './preparation.mjs';
import { 追逃速度 } from './risk.mjs';
import { 读取物品, 扣除一件 } from './items.mjs';
import { 战斗单效, 校验单效, 对敌效果, 符箓攻方, 是突破丹药 } from './consumables.mjs';
import { 是修炼丹药 } from '../consumables/pills.mjs';
import { 选择进攻装备, 定位装备, 完整度损失, 损伤装备 } from './equipment.mjs';
import { 打断蓄力, 行动限制, 强控, 强控上限, 控制抵抗率, 整理状态, 整理状态组, 合入状态, 每次消耗, 按行动消耗, 按量叠加 } from './status.mjs';

const 攻击类型 = ['攻击', '精准', '留手', '破甲', '以伤换伤'];
const 对敌 = [...攻击类型, '俘获', '干扰'];
const 跳过 = { 类型: '跳过' };
const 对阵法 = a => a.目标类型 === '阵法' || a.方式 === '破阵';
const has = (p, name) => 状态(p).some(x => x.名称 === name);
const own = (map, key) => Object.hasOwn(map, key) ? map[key] : undefined;
const 装备名 = 项 => 项.装备.名称 ?? 项.名称;
function 效果数值(来源, key, min = -Infinity) {
  const n = Number(来源.效果?.[key] ?? 0);
  if (!Number.isSafeInteger(n) || n < min) throw new Error(key + ' 效果值无效');
  return n;
}

// 默认随轮数变化，同一轮读档重放保持一致。
export const 轮次种子 = (轮次, 初值 = 1) => (初值 + Math.imul(轮次, 0x9e3779b9)) >>> 0;

// 一次调用只消费一份指令。输入不变，调用方可丢弃本轮或用同一输入重放。
export function resolveRound(战况, 指令, {
  种子 = 轮次种子(战况.已过轮数 ?? 0), 骰序 = [], 战斗事件, 玩家名, 玩家声明以伤换伤, 保留名, 自动战斗 = false,
  物品库 = 战况.物品库 ?? {}, 自动用物 = '仅NPC', 托管检查, 记录决策 = false, 常驻参战者, 记录实践, 轮末寿尽,
} = {}) {
  if (!['仅NPC','全部','关闭'].includes(自动用物)) throw new Error('自动用物应为仅NPC、全部或关闭');
  if (![false, true, '改令'].includes(自动战斗)) throw new Error('自动战斗应为布尔值或改令');
  if (战况.结束) throw new Error('战斗已经结束');
  if (!['切磋', '死斗'].includes(战况.类型)) throw new Error('战斗类型应为切磋或死斗');
  if (!Number.isInteger(种子)) throw new Error('种子必须为整数');
  const next = structuredClone(战况);
  for (const [name, def] of Object.entries(next.状态库 ?? {})) 整理状态(def, name, true);
  if (next.环境伤害 !== undefined) {
    if (!Array.isArray(next.环境伤害)) throw new Error('战况.环境伤害应为事件数组');
    next.环境伤害.forEach(校验环境伤害);
  }
  const rosters = 展开参战集群(next);
  const { 参战, 人物 } = next;
  const names = Object.keys(参战);
  const groups = new Map();
  for (const id of names) {
    if (附器中(人物[id]) && (!参战[id].离场 || Object.hasOwn(指令, id)))
      throw new Error(id + ' 附器中，不能独立参战或执行战斗指令');
    const team = 参战[id].集群;
    if (!team) continue;
    if (!groups.has(team)) groups.set(team, []);
    groups.get(team).push(id);
  }
  const events = [];
  // 调试信息只随已结算的战报返回，不进入战况，也不为展示重新选招。
  const 决策 = 记录决策 ? [] : undefined;
  function trace(动作,来源,ctx) {
    if (!决策) return;
    const 候选 = ctx?.候选?.sort((a,b)=>b.评分-a.评分).slice(0,5);
    决策.push(structuredClone({行动者:actor,阶段:phase,来源,动作,
      ...(ctx?.正在撤退 && {撤退:true}), ...(候选?.length && {候选})}));
  }
  const 逃跑失败 = new Set(), 受创 = new Set(), 本轮撤退 = new Set();
  const attemptedBlock = new Set();
  const usedGroupHazards = new Set();
  let actor = '', phase = '准备', seed = 种子 >>> 0, rolls = 0;
  const log = (事件, 文本, data = {}) => events.push({ 行动者: actor, 阶段: phase, 事件, 文本, ...data });
  const fail = msg => log('无效', msg);
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  // 进位独立取样。属性变化不会挪动后续原骰、随机部位和控制抵抗骰。
  let fractionalSeed = (seed ^ 0xa5b35705) >>> 0;
  const fractionalRoll = () => (fractionalSeed = (Math.imul(fractionalSeed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = array => array[Math.floor(random() * array.length)];
  function d20() {
    const n = rolls < 骰序.length ? 骰序[rolls] : Math.floor(random() * 20) + 1;
    rolls++;
    if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error('d20 必须为 1～20 的整数');
    return n;
  }

  const learned = 建立功法索引(next);
  let fields;
  const stats = n => 读数(人物[n], 参战[n], learned.get(n), 物品库, fields?.sources(n));
  const allies = (a, b) => 参战[a].阵营 === 参战[b].阵营;
  const present = n => Object.hasOwn(参战, n) && !参战[n].离场;
  // 失能限制行动和追击，胜负只看哪些阵营仍有人在场。
  const 断控 = new Set();
  const free = n => present(n) && !断控.has(n) && !强控.some(k => has(人物[n], k));
  const served = new Set(), bleeds = new Map();
  // 仅登记实际完成的动作。后手新加的层数不追溯到已完成的动作。
  function triggerBleed(n) {
    const layers = 状态(人物[n]).filter(x => x.名称 === '流血').reduce((sum, x) => sum + x.层数, 0);
    if (layers && !bleeds.has(n)) bleeds.set(n, layers);
  }
  let restricted = false, executed = false;
  const teams = new Map();
  function count(n, delta) {
    if (delta < 0) {
      fields?.withdraw(n);
      // 收回同伴也会经过这里。保留其他状态，离场清空不算施放或消耗。
      const pool = 人物[n].资源池;
      pool.战斗状态 = pool.战斗状态.filter(x => x.名称 !== '蓄力');
    }
    const team = 参战[n].阵营;
    const size = (teams.get(team) ?? 0) + delta;
    if (size) teams.set(team, size);
    else teams.delete(team);
  }
  for (const n of names.filter(present)) count(n, 1);
  let stop, 个人认输;
  const over = () => !!stop || teams.size <= 1;
  const snapshot = () => Object.fromEntries(names.map(n => {
    const { L, 气血, 气血上限, 灵气, 灵气上限, 遁速, 完整度 } = stats(n);
    const body = 人物[n].类别 === '傀儡' ? { 结构: 气血, 结构上限: 气血上限, 完整度 }
      : { 气血, 气血上限, 寿命: 人物[n].寿元.寿命 };
    return [n, { L, ...body, 灵气, 灵气上限, 遁速,
      状态: 状态(人物[n]).map(x => x.显示名 ?? x.名称), 蓄力: charge(n)?.层数 ?? 0, 离场: 参战[n].离场 }];
  }));
  const listeners = new Set();
  const 越阶功法 = (p,id) => id != null && 越阶(p.修炼进度.大境界, next.功法库?.[id]?.大境界);
  function validate(n, state, index) {
    const p = own(state.人物, n), slot = state.参战[n];
    if (!p || slot.阵营 == null) throw new Error(n + ' 缺少人物或阵营');
    if (slot.战斗意愿 != null && !['惜命','正常','好战','死战'].includes(slot.战斗意愿))
      throw new Error(n + ' 战斗意愿无效');
    for (const key of ['战斗状态', '常规状态']) p.资源池[key] = 整理状态组(p.资源池[key]);
    if (slot.连续受控 != null && (!Number.isSafeInteger(slot.连续受控) || slot.连续受控 < 0))
      throw new Error(n + ' 连续受控记录无效');
    if (slot.抵抗骰 != null && (!Number.isInteger(slot.抵抗骰) || slot.抵抗骰 < 1 || slot.抵抗骰 > 100))
      throw new Error(n + ' 抵抗骰无效');
    const pool = p.资源池;
    if (slot.离场) pool.战斗状态 = pool.战斗状态.filter(x => x.名称 !== '蓄力');
    if (pool.战斗状态.filter(x => x.名称 === '蓄力').length > 1) throw new Error(n + ' 的蓄力重复');
    if (!slot.离场 && p.资源池.常规状态.some(x => x.名称 === '被拘禁'))
      throw new Error(n + ' 被拘禁，解除拘禁后才能参战');
    slot.装备栏 ??= {};
    for (const k of ['气血损失', '灵气损失']) {
      if (!Number.isSafeInteger(p.资源池[k]) || p.资源池[k] < 0) throw new Error(n + ' 的' + k + '无效');
    }
    for (const [位置,id] of Object.entries(p.运转功法 ?? {})) {
      if (!越阶功法(p,id)) continue;
      p.运转功法[位置] = null;
      log('境界不足', n + ' 停止运转' + next.功法库[id].名称, { 持有者:n, 功法:id });
    }
    const v = 读数(p, slot, index.get(n), 物品库);
    for (const 位置 of v.配装.越阶槽) {
      delete slot.装备栏[位置];
      log('境界不足', n + ' 卸下越阶装备，保留在背包', { 持有者:n, 位置 });
    }
    for (const { 装备 } of v.配装.按槽.values()) {
      校验触发效果(装备.触发效果);
      for (const e of 装备.触发效果 ?? []) listeners.add(e.触发);
    }
    for (const art of index.get(n).values()) for (const e of art.特殊效果 ?? []) listeners.add(e.触发);
    const lifespan = p.类别 === '傀儡' ? [] : [p.寿元?.寿命, p.寿元?.年龄];
    if (![v.气血, v.灵气, v.遁速, v.神魂, ...lifespan, ...Object.values(v.技艺)].every(Number.isFinite))
      throw new Error(n + ' 战斗数据不完整');
    if (!slot.离场 && (v.气血 <= 0 || (lifespan.length && p.寿元.寿命 <= p.寿元.年龄))) throw new Error(n + ' 已无参战能力');
  }
  for (const n of names) validate(n, next, learned);
  const deploy = 出战调度(next, { names, learned, validate, count, log, 保留名 });
  if (!next.已过轮数) {
    for (const n of [...names]) {
      if (!present(n) || !人物[n].出战配置) continue;
      actor = n;
      deploy.change(n, 人物[n].出战配置);
    }
    actor = '';
  }
  // 持有者先离场，器灵再归器，可能在两轮之间结束战斗。只执行战后回写。
  if (over()) {
    if (!next.已过轮数 || !names.some(n => 参战[n].离场 === '归器' && 附器中(人物[n])))
      throw new Error('需要至少两个在场的敌对阵营');
    stop = { 结束原因: '自然结束', 胜方: teams.keys().next().value ?? null };
  }
  // 两次主要行动之间只投一次抵抗骰，跨轮保留。控制失败不会撤销命中和伤害。
  function resists(n) {
    const slot = 参战[n];
    const v = stats(n);
    const chance = has(人物[n], '霸体') ? 100 : Math.min(100,控制抵抗率(v.修正源, slot.连续受控) + (v.种族加成.状态抵抗 ?? 0));
    if (!chance) return false;
    if (chance === 100) return true;
    slot.抵抗骰 ??= 1 + Math.floor(random() * 100);
    return slot.抵抗骰 <= chance;
  }
  function 来源层级(n, source) {
    const field = fields.get(source);
    return field ? 层级(fields.art(field).大境界) : own(参战, source) ? stats(source).L : stats(n).L;
  }
  function controlLimit(n, source, 物品层级) {
    const limit = 强控上限(物品层级 ?? 来源层级(n, source), stats(n).L);
    return Math.max(0, limit - (参战[n].连续受控 ?? 0));
  }
  if (战斗事件 && !stop) {
    const { 类型, 同意阵营, 求饶方, 求饶者, 求饶范围, 接受方, 原因 } = 战斗事件;
    const agreed = list => Array.isArray(list) && [...teams.keys()].every(team => list.includes(team));
    if (类型 === '停战') {
      if (agreed(同意阵营)) stop = { 结束原因: '停战', 胜方: null };
      else log('停战', '尚有阵营未同意停战');
    } else if (类型 === '求饶') {
      if (!teams.has(求饶方)) throw new Error('求饶方不在场');
      const others = [...teams.keys()].filter(team => team !== 求饶方);
      if (求饶者 != null && (!present(求饶者) || 参战[求饶者].阵营 !== 求饶方 || 人物[求饶者].类别 || 参战[求饶者].集群))
        throw new Error('求饶者须是该队在场的独立人物');
      if (求饶范围 === '个人' && !求饶者) throw new Error('个人求饶需指定求饶者');
      if (Array.isArray(接受方) && agreed([求饶方, ...接受方])) {
        if (求饶者 && 求饶范围 !== '全队') 个人认输 = 求饶者;
        else stop = { 结束原因: '求饶获准', 求饶方, 胜方: others.length === 1 ? others[0] : null };
      } else log('求饶', (求饶者 ?? 求饶方) + '求饶，未获各方接受');
    } else if (类型 === '剧情中断' && typeof 原因 === 'string' && 原因.trim()) {
      stop = { 结束原因: '剧情中断', 原因, 胜方: null };
    } else throw new Error('战斗事件无效或缺少中断原因');
  }
  const triggers = 本轮触发器({
    读取来源(n, ctx, event) {
      if (!listeners.has(event)) return [];
      if (!present(n) && !ctx.离场事件) return [];
      const v = stats(n);
      ctx.自身读数 = v;
      if (ctx.目标 && 参战[ctx.目标]) ctx.目标读数 = stats(ctx.目标);
      return 来源列表(v, 人物[n], learned.get(n), {...ctx, 运转阵法:fields.running(n)}, event);
    },
    选择目标: (n, target) => present(target) && !allies(n, target) ? target
      : names.find(id => present(id) && !allies(n, id)),
    记录(n, e, 来源, ctx) {
      log('触发', 来源 + ' · ' + e.触发, { 持有者: n, 来源, 时机: e.触发, 目标: ctx.目标 });
    },
    执行(n, e, ctx) {
      const target = ctx.目标;
      if (e.吸血) {
        const value = Math.floor(ctx.实扣气血 * parseFloat(e.吸血) / 100);
        const actual = restore(n, '气血', value, undefined, ctx);
        log('吸血', n + ' 气血+' + actual, { 目标: n, 实回气血: actual });
      } else if (e.反伤) {
        if (!present(target)) return;
        const value = Math.floor(ctx.实扣气血 * parseFloat(e.反伤) / 100);
        const loss = hurt(target, absorb(target, value));
        log('反伤', n + ' 反伤 ' + loss, { 目标: target, 来源: n, 实扣: loss });
      } else if (e.获得蓄力 || e.每层蓄力) {
        gainCharge(n, e.获得蓄力 ?? e.每层蓄力 * ctx.层数, ctx);
      } else if (e.恢复灵气 || e.每层回灵 || e.恢复气血) {
        const key = e.恢复气血 ? '气血' : '灵气';
        const actual = restore(n, key, e.恢复气血 ?? e.恢复灵气 ?? e.每层回灵 * ctx.层数, undefined, ctx);
        log('恢复', n + ' ' + key + '+' + actual, { 目标: n, 资源: key, 实回: actual });
      } else if (e.获得护盾) {
        grantShield(n, e.获得护盾, ctx.来源);
      } else if (e.施加状态) {
        const targets = e.触发 === '放出后' ? ctx.成员 : [e.触发 === '本件损坏后' ? target : n];
        for (const id of targets) if (present(id)) {
          apply(id, e.施加状态, n, undefined, undefined, { 施加者: n });
        }
      } else if (e.驱散) dispel(n, e.驱散);
      else if (e.补充状态) {
        const x = 状态(人物[n]).find(s => s.名称 === e.补充状态.状态 || s.显示名 === e.补充状态.状态);
        if (!x || ['蓄力', '印记', '被保护', '被拘禁', '护盾'].includes(x.名称)) return;
        if (行动限制.includes(x.名称) && resists(n)) return;
        const count = 补充层数(x, e.补充状态.层数, controlLimit(n, x.来源, x.物品层级));
        if (count) log('补充状态', x.名称 + ' +' + count, { 目标: n, 层数: count });
      } else if (e.追加伤害) extraHit(n, target, e.追加伤害, ctx);
    },
  });

  function grantShield(n, value, source) {
    const list = 人物[n].资源池.战斗状态;
    const shield = list.find(x => x.名称 === '护盾');
    if (!shield) list.push({ 名称: '护盾', 来源: source, 效果: {}, 层数: value });
    else if (shield.层数 < value) Object.assign(shield, { 层数: value, 来源: source });
    return shield?.层数 ?? value;
  }

  function absorb(n, value) {
    if (!value) return 0;
    const list = 人物[n].资源池.战斗状态;
    const shield = list.find(x => x.名称 === '护盾');
    if (!shield) return value;
    const actual = Math.min(value, shield.层数);
    shield.层数 -= actual;
    if (!shield.层数) list.splice(list.indexOf(shield), 1);
    log('护盾', n + ' 护盾吸收 ' + actual, { 目标: n, 吸收: actual, 剩余: shield.层数 });
    return value - actual;
  }

  function dealtDamage(n, ctx) {
    if (!(ctx.实扣气血 > 0)) return;
    triggers.emit(n, '造成气血伤害后', ctx);
    const record = next.出战记录?.[参战[n].集群 ?? n];
    if (record?.类别 === '灵兽' && present(record.主人))
      triggers.emit(record.主人, '灵兽造成伤害后', { 目标: ctx.目标, 实扣气血: ctx.实扣气血 });
  }

  function extraHit(n, target, spell, ctx) {
    if (!present(target) || 精神免疫(人物[target], ctx.方式)) return;
    const guard = stats(target);
    const defense = 防守结算({ 方式: '追加', 攻: { 常驻: [] }, 守: guard, 招式: spell }, '上身');
    const loss = suffer(target, '上身', guard, defense, { extra: spell, spare: ctx.留手, origin: n });
    if (!guard.结构上限) dealtDamage(n, { 目标: target, 实扣气血: loss, 留手: ctx.留手 });
  }

  // 在一次判定前取齐数值修正，再交由原来的格挡和破甲试算复用。
  function modifiers(n, event, ctx) {
    const result = [];
    for (const item of triggers.候选(n, event, ctx)) {
      const { 修正: key, 数值, 按层数 } = item.e;
      let value = 数值;
      if (按层数) {
        if (!present(ctx.目标)) continue;
        const count = 状态(人物[ctx.目标]).find(x => x.名称 === 按层数)?.层数;
        if (!count) continue;
        const scaled = parseFloat(数值) * count / (count + 0.3 * 基数(ctx.目标读数.L));
        value = Number(scaled.toFixed(10)) + (数值.endsWith('%') ? '%' : '');
      }
      if (triggers.提交(n, item, ctx)) result.push({ 效果: { [key]: value } });
    }
    return result;
  }

  function removeLayers(n, x, count, reason) {
    const removed = count === '全部' ? x.层数 : Math.min(x.层数, count);
    x.层数 -= removed;
    if (!x.层数) for (const key of ['战斗状态', '常规状态']) {
      const list = 人物[n].资源池[key], i = list.indexOf(x);
      if (i >= 0) list.splice(i, 1);
    }
    log(reason, n + ' ' + x.名称 + ' −' + removed, { 目标: n, 名称: x.名称, 层数: removed });
    if (reason === '驱散') triggers.emit(n, '驱散后', { 状态: x.名称, 层数: removed });
    return removed;
  }

  function dispel(n, spec) {
    for (const x of 状态(人物[n])) {
      if (可驱散(x, spec)) removeLayers(n, x, spec.层数, '驱散');
    }
  }

  function deployed(owner, id) {
    const 成员 = (groups.get(id) ?? [id]).filter(present);
    const 类别 = next.出战记录?.[id]?.类别;
    for (const n of 成员) triggers.emit(n, '入场', { 类别 });
    triggers.emit(owner, '放出后', { 目标: 成员[0], 类别, 成员 });
  }

  const elapsed = stop || 个人认输 ? 0 : 1;
  fields = 管理阵法(next, { names, learned, present, random, stats, log, emit:(...args)=>triggers.emit(...args) });
  const 交涉前 = 个人认输 && snapshot();
  if (个人认输) {
    leave(个人认输, '认输');
    if (over()) stop = { 结束原因:'求饶获准', 求饶方:参战[个人认输].阵营, 胜方:teams.keys().next().value ?? null };
  }
  const planFor = n => own(指令, n) ?? (参战[n].集群 && own(指令, 参战[n].集群)) ?? {};
  const 换装 = new Map();
  if (elapsed) for (const n of names.filter(present)) {
    const { 准备, 战斗目标 } = planFor(n);
    if (战斗目标 !== undefined) 参战[n].战斗目标 = structuredClone(战斗目标);
    if (准备) 换装.set(n, 指定准备(人物[n], 参战[n], learned.get(n), 物品库, 准备));
  }
  let 托管保护;
  if (elapsed && 自动战斗 === true) {
    const 单位 = names.filter(present).map(id => ({
      id, p:人物[id], slot:参战[id], v:stats(id), 已学:learned.get(id), 可行动:free(id),
      主人:next.出战记录?.[参战[id].集群 ?? id]?.主人, 指令:planFor(id),
    }));
    托管保护 = 计划准备(单位, 物品库, 玩家名, 换装);
  }
  for (const [id, { 装备栏, 运转功法, 格挡策略 }] of 换装) {
    actor = id;
    trace({类型:'换装',装备栏,运转功法,格挡策略},planFor(id).准备 ? '指定' : '托管');
    参战[id].装备栏 = 装备栏;
    if (格挡策略) 参战[id].格挡策略 = 格挡策略;
    人物[id].运转功法 = 运转功法;
    validate(id, next, learned);
    log('换装', id + ' 调整战斗配装', { 装备栏:structuredClone(装备栏), 运转功法:{ ...运转功法 } });
  }
  actor = '';
  if (elapsed) fields.begin();
  if (elapsed) for (const n of names.filter(present)) {
    if (参战[n].待入场 && next.已过轮数) triggers.emit(n, '入场');
    delete 参战[n].待入场;
    if (!next.已过轮数) {
      if (!next.出战记录?.[参战[n].集群 ?? n]) triggers.emit(n, '入场');
      triggers.emit(n, '战斗开始');
      if (参战[n].当前出战) deployed(n, 参战[n].当前出战);
    }
    triggers.emit(n, '轮初');
  }
  // 多层控制跨过一次行动后，再次给目标抵抗机会。收回的同伴没有新的行动机会。
  if (elapsed) for (const n of names.filter(present)) {
    const pool = 人物[n].资源池;
    pool.战斗状态 = pool.战斗状态.filter(x => {
      if (!行动限制.includes(x.名称)) return true;
      const limit = 强控.includes(x.名称) ? controlLimit(n, x.来源, x.物品层级) : 2;
      if (!limit || resists(n)) {
        log('控制抵抗', n + ' 解除' + x.名称, { 目标: n, 名称: x.名称 });
        return false;
      }
      x.层数 = Math.min(limit, x.层数);
      return true;
    });
  }
  const playerReady = free(玩家名);
  if (elapsed) {
    phase = '阵法';
    fields.pulse(pulseField,over);
    actor = '';
    phase = '准备';
    // 只在准备结束时读取一次主人。操控中断不写入机体状态，也不再投抵抗或挣脱骰。
    for (const [id, { 主人, 类别 }] of Object.entries(next.出战记录 ?? {})) {
      if (类别 !== '傀儡' || !present(主人) || 参战[主人].当前出战 !== id) continue;
      const 原因 = 强控.find(k => has(人物[主人], k));
      if (!原因) continue;
      for (const n of groups.get(id) ?? [id]) {
        if (!present(n)) continue;
        断控.add(n);
        log('操控中断', 主人 + 原因 + '，' + n + ' 本轮失能', { 主人, 目标: n, 原因 });
      }
    }
  }
  // 放弃防御在开轮即生效，明确声明来自调用端，不能从攻击指令反推。
  let trading;
  for (const name of elapsed ? Object.keys(指令) : []) {
    if (!Object.hasOwn(参战, name) && !groups.has(name)) throw new Error('非参战者 ' + name);
    const a = 指令[name]?.主要;
    if (a?.类型 !== '以伤换伤') continue;
    if (name === 玩家名 && playerReady && !free(name)) continue;
    if (玩家声明以伤换伤 !== true || name !== 玩家名 || !free(name) || 人物[name].类别 || 参战[name].集群)
      throw new Error('以伤换伤仅限能行动且明确声明放弃防御的玩家');
    if (!['近身', '御物', '咒术', '神识'].includes(a.方式) || 对阵法(a))
      throw new Error('以伤换伤须选择伤害招式攻击单位');
    trading = name;
    log('以伤换伤', name + '本轮放弃闪避和格挡', { 目标: name });
  }
  if (elapsed) for (const n of names) {
    if (charge(n) && (断控.has(n) || 打断蓄力.some(k => has(人物[n], k)))) spendCharge(n, '控制');
  }
  const before = 交涉前 ?? snapshot();
  for (const n of 断控) {
    if (!before[n].状态.includes('失能')) before[n].状态.push('失能');
  }
  const order = !elapsed || over() ? [] : names.filter(present).sort((a, b) => before[b].遁速 - before[a].遁速);

  function leave(n, 原因) {
    const owner = next.出战记录?.[参战[n].集群 ?? n]?.主人;
    if (托管检查 && 玩家名 && owner === 玩家名 && present(n)) {
      if (原因 === '损坏') 托管检查.傀儡损坏 = true;
      if (['被俘获','死亡','寿尽'].includes(原因)) 托管检查.同伴遇险 = true;
    }
    if (owner && present(owner)) triggers.emit(owner, '同伴离场后', { 原因, 类别: 人物[n].类别 });
    if (present(n)) count(n, -1);
    参战[n].离场 = 原因;
    deploy.leave(n);
    if (listeners.has('队友离场后')) for (const id of names) {
      if (present(id) && allies(n, id)) triggers.emit(id, '队友离场后', { 原因 });
    }
    人物[n].资源池.战斗状态 = [];
    delete 参战[n].连续受控;
    delete 参战[n].抵抗骰;
    log('离场', n + ' ' + 原因, { 目标: n, 原因 });
  }

  function hurt(n, damage, spare = false) {
    const { 气血 } = stats(n);
    if (damage > 0) 受创.add(n);
    const stop = spare || next.类型 === '切磋';
    const loss = Math.min(气血 - (stop ? 1 : 0), damage);
    人物[n].资源池.气血损失 += loss;
    if (damage >= 气血) leave(n, stop ? '落败' : 人物[n].类别 === '傀儡' ? '损坏' : '死亡');
    return loss;
  }

  function restore(n, key, value, item, ctx) {
    if (!value || (key === '气血' && has(人物[n], '禁疗'))) return 0;
    const pool = 人物[n].资源池;
    const amount = 恢复资源(pool, key, 修正(value, '本次恢复量', [...stats(n).修正源, item]));
    if (key === '气血' && amount > 0 && 人物[n].类别 !== '傀儡')
      triggers.emit(n, '恢复气血后', ctx);
    return amount;
  }

  function charge(n) {
    return 人物[n].资源池.战斗状态.find(x => x.名称 === '蓄力');
  }

  function spendCharge(n, 原因, cost) {
    const old = charge(n);
    if (!old) return 0;
    const 消耗层数 = cost ?? old.层数;
    old.层数 -= 消耗层数;
    const 层数 = old.层数;
    if (!层数) {
      const pool = 人物[n].资源池;
      pool.战斗状态 = pool.战斗状态.filter(x => x !== old);
    }
    log('蓄力', `${n}·${原因} 消耗蓄力 ${消耗层数} 层，剩余 ${层数} 层`, { 目标: n, 原因, 消耗层数, 层数 });
    return 消耗层数;
  }

  function gainCharge(n, amount = 1, ctx) {
    if (!present(n) || 断控.has(n) || 打断蓄力.some(k => has(人物[n], k))) return;
    const old = charge(n);
    if (old) old.层数 += amount;
    else 人物[n].资源池.战斗状态.push({ 名称: '蓄力', 来源: '自身', 层数: amount, 效果: {} });
    const 层数 = charge(n).层数;
    if (!Number.isSafeInteger(层数)) throw new Error('蓄力层数超出范围');
    log('蓄力', n + '蓄力至 ' + 层数 + ' 层', { 目标: n, 层数 });
    triggers.emit(n, '获得蓄力后', ctx);
  }

  function apply(n, ref, 来源 = actor, definition, mods, context = {}) {
    const 名称 = typeof ref === 'string' ? ref : ref.类型;
    definition ??= typeof ref === 'string' ? own(next.状态库 ?? {}, ref) : 展开数值状态(ref);
    if (名称 === '蓄力') return gainCharge(n);
    if (!definition && 行动限制.includes(名称)) definition = { 类别: '战斗状态' };
    if (!definition) throw new Error('状态库未定义 ' + 名称);
    const { 类别: group, ...data } = definition;
    const list = 人物[n].资源池[group];
    const entry = { 层数: 1, 效果: {}, ...structuredClone(data), 名称, 来源 };
    if (mods) entry.层数 = 修正(entry.层数, '待施加层数', mods);
    if (!entry.层数) return;
    const from = context.施加者 ?? actor;
    const ctx = { ...context, 目标: n, 状态: 名称 };
    const old = list.find(x => x.名称 === 名称)?.层数 ?? 0;
    if (!['被保护', '被拘禁'].includes(名称)) {
      const targetCtx = { 目标: from, 状态: 名称 };
      for (const item of triggers.候选(n, '受到状态前', targetCtx))
        if (triggers.提交(n, item, targetCtx)) return;
      const base = entry.层数;
      if (present(from)) for (const item of triggers.候选(from, '施加状态前', ctx)) {
        if (triggers.提交(from, item, ctx)) entry.层数 += item.e.追加层数 === '本次' ? base : item.e.追加层数;
      }
      if (!Number.isSafeInteger(entry.层数)) throw new Error('状态层数超出范围');
    }
    if (行动限制.includes(名称)) {
      const limit = 强控.includes(名称) ? controlLimit(n, from, entry.物品层级) : 2;
      if (!limit || resists(n)) {
        const 原因 = limit ? '抵抗' : '连续强控达到上限';
        return log('控制抵抗', n + ' 免受' + 名称 + '（' + 原因 + '）', { 目标: n, 名称, 原因 });
      }
      entry.来源 = from;
      entry.层数 = Math.min(entry.层数, limit);
    } else if (名称==='印记' || 可驱散(entry,{等级:'强',状态:'全部'})) {
      const chance = 种族加成(人物[n]).状态抵抗;
      if (chance && random()*100<chance)
        return log('状态抵抗', n+' 抵抗'+(entry.显示名??名称),{目标:n,名称,来源,抵抗率:chance});
    }
    if (!合入状态(list, entry, served)) return;
    const 显示名 = entry.显示名 ?? 名称;
    log('状态', n + ' 获得' + 显示名, { 目标: n, 类别: group, 名称: 显示名, 来源, 层数: entry.层数,
      ...(entry.类型 && { 类型: entry.类型, 效果: entry.效果 }) });
    if (打断蓄力.includes(名称)) spendCharge(n, 名称);
    if (!可转移(名称) || !present(from) || from === n) return;
    for (const item of triggers.候选(from, '施加状态后', ctx)) {
      const spec = item.e.引爆;
      const threshold = spec.阈值 === '3S' ? Math.ceil(0.3 * 基数(stats(n).L)) : spec.阈值;
      if (old >= threshold || entry.层数 < threshold || !present(n)) continue;
      if (!triggers.提交(from, item, { ...ctx, 批次: undefined })) continue;
      const layers = removeLayers(n, entry, spec.消耗, '引爆消耗');
      extraHit(from, n, { ...spec, 伤害: layers * spec.每层伤害 }, ctx);
    }
  }

  // 每个集群成员各占一次行动机会。按实际承受者累计，换队名不重置次数。
  const focus = new Map();
  function joinFocus(n, field) {
    const unit = 参战[actor];
    if (!unit.集群 && !unit.计入集火) return true;
    const kind = field ? '阵法' : '人物';
    const key = JSON.stringify([unit.阵营, phase, n, kind]);
    if (!focus.has(key)) focus.set(key, {
      阵营: unit.阵营, 阶段: phase, 目标: n, 目标类型: kind, 参与数: 0, 出手数: 0,
    });
    const group = focus.get(key);
    group.参与数++;
    if (group.出手数 >= 有效攻击次数(group.参与数)) return false;
    group.出手数++;
    return true;
  }

  // 先验资，再判断是否实际出手。未轮到的集群成员不扣费、不消耗骰值。
  function convertCost(n, v, sources, stacks, weaponId) {
    const [first, second] = sources;
    const 武器 = weaponId ?? (first && [...v.配装.按槽.values()].find(x => x.装备 === first)?.名称);
    const 招式 = second && [...learned.get(n)].find(([, art]) => art === second)?.[0];
    const mods = triggers.候选(n, '支付前', { 武器, 招式 });
    return 转换费用(动作费用(v, sources, stacks), mods);
  }
  function pay(sources, burn = false, { reserveMana = 0, focusTarget, field, weaponId, insufficient = fail, stacks = 0 } = {}) {
    const p = 人物[actor], v = stats(actor);
    const { 费用: cost, 转耗项 } = convertCost(actor, v, sources, stacks, weaponId);
    if (has(p, '封灵') && (cost.灵气 || reserveMana)) {
      if (phase === '主要') {
        log('改令', '封灵，改为挣脱');
        main({ 类型: '挣脱', 状态: '封灵' });
      } else fail('封灵，跳过消耗灵气的额外动作');
      return false;
    }
    // 功法燃寿已随标价结算。通用燃血由动作显式声明，独立计费。
    const 燃血年数 = burn === true ? 基础寿耗(v.L) : 0;
    cost.寿命 += 燃血年数;
    if (p.类别 === '傀儡' && (cost.寿命 || cost.气血)) {
      fail('傀儡无法燃血或支付气血、寿命');
      return false;
    }
    const source = 行动灵气(v);
    if (cost.气血 >= v.气血 || cost.灵气 + reserveMana > source.可用) {
      insufficient('气血或灵气不足，未扣费');
      return false;
    }
    if (focusTarget !== undefined && !joinFocus(focusTarget, field)) return false;
    for (const item of 转耗项) triggers.提交(actor, item, {});
    if (phase === '主要') executed = true;
    p.资源池.气血损失 += cost.气血;
    支付灵气(source, cost.灵气);
    if (cost.寿命) p.寿元.寿命 -= cost.寿命;
    if (Object.values(cost).some(Boolean)) {
      const parts = Object.entries(cost).filter(([, v]) => v).map(([k, v]) => k + '−' + v);
      if (燃血年数) {
        const other = cost.寿命 - 燃血年数;
        parts.push(`其中通用燃血${燃血年数}年` + (other ? `、动作标价实付${other}年` : ''));
      }
      log('消耗', parts.join('，'), { 消耗: cost, ...(燃血年数 && { 燃血年数 }) });
    }
    return true;
  }

  // 仅主动支出允许代付。偏转、削灵、恢复和战报读数始终用机体自身的资源池。
  function 行动灵气(v, id = actor) {
    const owner = 人物[id].类别 === '傀儡' ? 持有者(id) : undefined;
    const 主人 = owner && !has(人物[owner], '封灵') ? owner : undefined;
    return { 自身: v.灵气, 主人, 可用: v.灵气 + (主人 ? stats(主人).灵气 : 0) };
  }
  function 支付灵气({ 自身, 主人 }, amount) {
    const 机体支付 = Math.min(自身, amount);
    人物[actor].资源池.灵气损失 += 机体支付;
    const 主人支付 = amount - 机体支付;
    if (主人支付) {
      人物[主人].资源池.灵气损失 += 主人支付;
      log('借灵', `机体支付${机体支付}灵气，${主人}补足${主人支付}灵气`, { 主人, 机体支付, 主人支付 });
    }
  }

  // 持有者决定库存、装备槽与托管权限。动作、命中、费用修正及副作用仍属于行动者。
  function 持有者(n) {
    if (!['灵兽', '傀儡'].includes(人物[n].类别)) return n;
    const id = 参战[n].集群 ?? n;
    const owner = next.出战记录?.[id]?.主人;
    if (owner && present(owner) && 参战[owner].当前出战 === id) return owner;
  }
  function 物品栏(n) {
    const owner = 持有者(n);
    return owner == null ? {} : 人物[owner].持有.物品;
  }
  function take(name) {
    const owner = 持有者(actor);
    const bag = 人物[owner].持有.物品;
    const count = 扣除一件(bag, name);
    log('物品', (物品库[name]?.名称 ?? name) + ' −1，剩余 ' + count, {
      物品: name, 剩余: count, ...(owner !== actor && { 持有者: owner }),
    });
  }

  const nextEnemy = () => names.find(x => present(x) && !allies(actor, x));
  // 保护已经公开生效。选招时只看实际承受者，目标仍指向原人物，正式结算照常触发拦截。
  function 预计受击者(id) {
    const guard = 人物[id]?.资源池.战斗状态.find(x => x.名称 === '被保护' && free(x.来源));
    return guard?.来源 ?? id;
  }
  // 只筛选托管决策，明示的招式与持续效果仍使用完整索引。
  function 自动候选(id) {
    const all=learned.get(id), off=人物[id].停用功法;
    return off?.length ? new Map([...all].filter(([key])=>!off.includes(key))) : all;
  }
  function autoAttack(目标, 基础招式 = false, 原招, reserve = 0) {
    const v = stats(actor);
    const receiver = 原招 ? 目标 : 预计受击者(目标);
    return 托管攻击(目标, v, 自动候选(actor), {
      对手: { 类别:人物[receiver]?.类别 }, 可用灵气: 行动灵气(v).可用,
      试算: (v, sources) => convertCost(actor, v, sources).费用,
      缴械: has(人物[actor], '缴械'), 沉默: has(人物[actor], '沉默'), 封灵: has(人物[actor], '封灵'), 基础招式, 原招, reserve,
    });
  }
  function autoContext() {
    // 仅队友共享可用招式与已确定的行动。所有试算仅读取触发候选，不占用效果次数。
    const unit = id => {
      const v = stats(id), pending = 待行动.has(id) && !guarded.has(id);
      const plan = pending ? planFor(id) : {};
      const owner = 持有者(id);
      const u = { id, p:人物[id], v, 可行动:free(id), 待行动:pending, 已学:自动候选(id),
        玩家侧:!!玩家名 && owner === 玩家名, 主人:owner !== id ? owner : undefined,
        意愿:参战[id].战斗意愿 ?? '正常', 上次出招:参战[id].上次出招,
        已受创:参战[id].已受创 || 受创.has(id), 连续受控:参战[id].连续受控 ?? 0,
        已过轮数:next.已过轮数 ?? 0, 集群:参战[id].集群, 已耗寿:before[id]?.寿命 > 人物[id].寿元?.寿命,
        目标:参战[id].战斗目标, 指定:plan.主要, 可用灵气:行动灵气(v,id).可用,
        试算:(sources,stacks)=>convertCost(id,v,sources,stacks).费用,
        触发:(event,ctx)=>triggers.候选(id,event,ctx) };
      if (plan.额外) u.可用灵气 = 主行动灵气(u,plan.额外);
      return u;
    };
    const self = unit(actor), team = 参战[actor].阵营;
    const 目标 = 参战[actor].战斗目标;
    const 活捉 = new Set();
    if (next.类型 === '死斗') for (const id of names) {
      const goal = 参战[id].战斗目标;
      if (goal?.类型 === '俘获' && goal.目标 && present(id) && allies(actor,id)) 活捉.add(goal.目标);
    }
    const 嘲讽者 = tauntTarget()?.来源;
    let friends, enemies;
    function 敌队() {
      if (enemies) return enemies;
      enemies = [];
      // 匿名同群按剩余气血取一个代表，避免每个成员与整个敌群逐对试招。
      const rosters = new Map();
      for (const id of names) {
        if (!present(id) || allies(actor,id) || (嘲讽者 && id !== 嘲讽者)) continue;
        const group = 参战[id].集群;
        const key = !group || id === 目标?.目标 || 活捉.has(id) ? id : group;
        const last = rosters.get(key);
        if (!last || 人物[id].资源池.气血损失 > 人物[last].资源池.气血损失) rosters.set(key,id);
      }
      for (const id of [...rosters.values()].sort()) {
        const n = 预计受击者(id), slot = 参战[n];
        const { 类别, 资源池, 体型 } = 人物[n];
        const p = { 类别, 资源池:{ 战斗状态:资源池.战斗状态, 常规状态:资源池.常规状态 } };
        const group = 参战[id].集群;
        enemies.push({ id, 阵营:参战[id].阵营, 承受者:n, p, v:stats(n), 体型, 集群:group,
          数量:group ? groups.get(group).filter(present).length : 1,
          受保护:n !== id, 保留:活捉.has(n) || 活捉.has(id) || 活捉.has(group),
          同群保留:!!group && groups.get(group).some(other => 活捉.has(other)),
          主人:next.出战记录?.[slot.集群 ?? n]?.主人, 有随从:!!slot.当前出战,
          可行动:free(n), 可格挡:free(n) && !attemptedBlock.has(n) && !has(p,'缴械'),
          待行动:待行动.has(n) && !guarded.has(n), 已用辅助:slot.已用辅助, 上次出招:slot.上次出招,
          已见释放层数:slot.已见释放层数 });
      }
      return enemies;
    }
    // 局势估计包含嘲讽者以外的敌人。每个集群只取一次公开读数。
    function 威胁() {
      const units = new Map();
      for (const id of names) {
        if (!present(id) || allies(actor,id)) continue;
        const slot = 参战[id], key = slot.集群 ?? id;
        if (units.has(key)) { units.get(key).数量++; continue; }
        units.set(key,{ id, v:stats(id), 数量:1, 可行动:free(id), 上次出招:slot.上次出招 });
      }
      return [...units.values()];
    }
    return { ...self, 物品库, fields, 阵营:team, 威胁, 正在撤退:本轮撤退.has(actor), 候选:决策 && [],
      允许用物:自动用物 === '全部' || (自动用物 === '仅NPC' && !self.玩家侧),
      目标, 嘲讽者, 类型:next.类型, 敌队,
      队伍:() => friends ??= [self,...names.filter(n=>n!==actor && present(n) && allies(n,actor)).sort().map(unit)],
    };
  }
  // 自己选招和为队友铺垫均预留明确指定的额外动作费用。
  function 主行动灵气(ctx,secondary) {
    const item = ['使用','服丹','符箓'].includes(secondary?.类型)
      && 读取物品(物品栏(ctx.id),secondary.物品,物品库);
    const fee = item?.类型 === '消耗品' ? ctx.试算([item]).灵气 : 0;
    return ctx.可用灵气 - (fee <= ctx.可用灵气 ? fee : 0);
  }
  function autoPrimary(secondary) {
    const ctx=autoContext();
    const item = ['使用','服丹','符箓'].includes(secondary?.类型) && 读取物品(物品栏(actor),secondary.物品,物品库);
    if (item?.类型 === '消耗品') ctx.预留 = ctx.试算([item]);
    const action = 托管主行动(ctx,主行动灵气(ctx,secondary));
    trace(action,'托管',ctx);
    if (ctx.正在撤退) 本轮撤退.add(actor);
    return action;
  }
  function spentAttack(a) {
    if (!a?.物品 || !['使用','服丹','符箓'].includes(a.类型) || 对阵法(a)) return false;
    const def = own(物品库,a.物品), e = 战斗单效(def);
    if (e ? !对敌效果(e) : a.类型 !== '符箓' && def?.形式 !== '符箓') return false;
    const targets = groups.get(a.目标) ?? [a.目标];
    return targets.some(n => Object.hasOwn(参战,n) && !allies(actor,n))
      && !读取物品(物品栏(actor),a.物品,物品库)?.数量;
  }
  function changeOrder(原因, 动作) {
    log('改令', 原因 + '，改为' + (动作.方式 ?? 动作.类型) + (动作.目标 ? ' → ' + 动作.目标 : ''), { 原因, 动作 });
    return 动作;
  }
  function replaceExtra(reason) {
    if (!自动战斗) return fail(reason);
    return extra(changeOrder(reason, 托管额外(人物[actor])));
  }

  function target(action, confused = false) {
    let n = action.目标;
    if (对阵法(action) && (攻击类型.includes(action.类型) || action.类型 === '符箓')) {
      const id = fields.get(n) ? n : fields.slot(n);
      const f = fields.get(id);
      if (!f || (!confused && f.阵营 === 参战[actor].阵营)) return;
      return { n:id };
    }
    if (confused) {
      n = pick(names.filter(x => x !== actor && present(x)));
      log('迷惑', '随机目标 ' + n);
    } else if (!Object.hasOwn(参战, n) && groups.has(n)) {
      const enemies = groups.get(n).filter(x => present(x) && !allies(actor, x));
      if (new Set(enemies.map(x => 参战[x].阵营)).size > 1) return;
      n = enemies[0];
    }
    if (!present(n) && 自动战斗 && !对阵法(action)
      && ['攻击', '留手', '精准', '符箓', '以伤换伤'].includes(action.类型)) {
      const original = groups.get(action.目标) ?? [action.目标];
      if (original.every(id => Object.hasOwn(参战, id) && !present(id) && !allies(actor, id))) {
        n = nextEnemy();
        changeOrder('原目标离场', { ...action, 目标: n });
      }
    }
    if (!present(n) || (!confused && allies(actor, n))) return;
    return intercept(n, action);
  }

  function intercept(n, action) {
    const guards = 人物[n].资源池.战斗状态;
    for (const g of guards.filter(x => x.名称 === '被保护')) {
      if (!free(g.来源)) {
        guards.splice(guards.indexOf(g), 1);
      } else if (!allies(actor, n)) {
        if (action.类型 === '破甲') return { n, interceptor: g.来源 };
        return { n: g.来源, protectedName: n };
      }
    }
    return { n };
  }

  function afterDeflect(n, art) {
    for (const [slot, e] of (art?.特殊效果 ?? []).entries()) {
      if (e.触发 !== '偏转后') continue;
      for (const group of ['战斗状态', '常规状态']) {
        const list = 人物[n].资源池[group];
        const index = list.findIndex(x => x.名称 === e.移除状态);
        if (index < 0) continue;
        if (!triggers.once(n, ['护体', 人物[n].运转功法.护体], slot)) break;
        removeLayers(n, list[index], 1, '驱散');
        log('偏转后', art.名称 + ' 移除一层' + e.移除状态, { 目标: n, 名称: e.移除状态 });
        break;
      }
    }
  }

  function commitWear(n, breaches, guard, attackSources = [], purpose, origin = actor) {
    for (const { 项, 值 } of breaches) {
      const base = 完整度损失(值.总伤, 值.耐久, purpose === '损坏' ? 参数.主动破甲倍率 : 1);
      const loss = 修正(base, '完整度损失', [...attackSources, ...guard.常驻, 项.装备]);
      if (!loss && purpose !== '挑落') continue;
      const change = 损伤装备(人物[n].持有, 参战[n].装备栏, 项, loss, purpose === '挑落');
      const text = change.状态 === '消失' ? '消失'
        : `完整度 ${change.原完整度}% → ${change.完整度}%，${change.状态}${change.卸下 ? '，已卸下并保留在原主背包' : ''}`;
      log('破甲', `${n}·${装备名(项)} 试算伤害 ${值.总伤} > 承力 ${值.耐久}，${text}`,
        { 目标: n, 破甲目的: purpose, 试算: 值, ...change });
      const event = { 本件: 项, 目标: origin };
      if (present(n)) {
        if (change.损失 > 0) triggers.emit(n, '本件受损后', event);
        if (change.卸下) triggers.emit(n, '本件卸下后', event);
      }
      // 同一击致死并击碎时仍按受击前的装备触发，环境损耗没有攻击者。
      if (change.原完整度 > 0 && change.完整度 === 0 && present(origin))
        triggers.emit(n, '本件损坏后', { ...event, 离场事件: true });
    }
  }

  function suffer(n, pos, guard, defense, { spare, range, hazard, extra, attackSources, origin = actor } = {}) {
    const { 防具, 值: result } = defense.最终;
    const pool = 人物[n].类别 === '傀儡' ? '结构' : '气血';
    if (result.应偏转 > result.偏转) log('偏转失败', `${n} 需要灵气${result.偏转代价}，仅余${guard.灵气}，伤害全部结算至${pool}`);
    人物[n].资源池.灵气损失 += result.实扣灵气;
    const remaining = absorb(n, result.气血伤害);
    const actual = hurt(n, remaining, spare);
    const prefix = extra ? extra.名称 + ' → ' + n + ' ' : hazard ? `${hazard.名称}(L=${hazard.L}) → ${n} ` : '';
    log(extra ? '追加伤害' : hazard?.阵法ID ? '阵法伤害' : hazard ? '环境伤害' : '伤害', `${prefix}${pos}·${defense.最终.项?.装备.名称 ?? 防具 ?? '无甲'} 攻击${result.攻击} 穿透${result.穿透} 减免${result.减免} ×生克${result.生克} ×暴击${result.暴击倍率}${result.受伤倍率 !== 1 ? ' ×受伤' + result.受伤倍率 : ""}${range ? ' ×范围' + range : ''} = ${result.总伤}，偏转${result.偏转}，灵气−${result.实扣灵气}，${pool}−${actual}`,
      { 目标: n, 部位: pos, 防具, ...result, ['实扣' + pool]: actual, ...hazard, ...(extra && { 名称: extra.名称, 五行: extra.五行 }) });
    if (present(n) && result.偏转 > 0) afterDeflect(n, guard.护体);
    commitWear(n, defense.破甲, guard, attackSources, undefined, hazard ? null : origin);
    if (!extra && !hazard && actual > 0 && present(n) && present(origin) && !guard.结构上限)
      triggers.emit(n, '受到攻击伤害后', { 目标: origin, 实扣气血: actual });
    if (hazard && present(n)) triggers.emit(n, '环境伤害后', { 环境: hazard.名称 });
    return actual;
  }

  function pulseField(id, spell, e, n) {
    actor = id;
    if (e.目标 === '友方') {
      if (e.恢复气血 && 人物[n].类别 === '傀儡') return;
      return support(n,e);
    }
    if (e.施加状态) {
      const def = own(next.状态库 ?? {}, e.施加状态) ?? { 类别:e.施加状态 === '中毒' ? '常规状态' : '战斗状态' };
      return apply(n, e.施加状态, id, {...def, 层数:e.层数});
    }
    const guard = stats(n);
    if (e.削减灵气) {
      const loss = Math.min(guard.灵气, e.削减灵气);
      人物[n].资源池.灵气损失 += loss;
      return log('削减灵气',spell.名称 + ' → ' + n + ' 灵气−' + loss, { 阵法ID:id,目标:n,实扣灵气:loss });
    }
    let value = e.伤害;
    if (e.引爆灼烧) {
      const burn = 状态(人物[n]).find(x=>x.名称 === '灼烧');
      if (!burn || burn.层数 < Math.ceil(0.3 * 基数(guard.L))) return;
      value = e.引爆灼烧 * removeLayers(n,burn,'全部','引爆消耗');
    }
    const pos = pick(Object.keys(部位)), 五行 = e.引爆灼烧 ? '火' : spell.五行;
    const mods = modifiers(n,'环境伤害前',{环境:spell.名称,部位:pos});
    const defense = 防守结算({方式:'追加',攻:{常驻:[]},守:{...guard,常驻:[...guard.常驻,...mods]},招式:{五行,伤害:value}},pos);
    suffer(n,pos,guard,defense,{hazard:{名称:spell.名称,阵法ID:id,L:层级(spell.大境界),五行}});
  }

  function hazard(event) {
    const targets = 环境目标(event, { names, groups, present, pick });
    const L = 层级(event.大境界, event.小境界);
    for (const n of targets) {
      const guard = stats(n);
      const pos = event.部位 ?? pick(Object.keys(部位));
      const mods = modifiers(n, '环境伤害前', { 环境: event.名称, 部位: pos });
      const defense = 防守结算({ 方式: '环境', 攻: { L }, 守: { ...guard, 常驻: [...guard.常驻, ...mods] }, 招式: { 五行: event.五行 } }, pos);
      suffer(n, pos, guard, defense, { hazard: { 名称: event.名称, L } });
    }
    if (!targets.length) log('环境', event.名称 + '未波及在场单位');
  }

  function attack(a, recipient, talisman, replaced = false) {
    const { n, protectedName, interceptor } = recipient;
    // 仅在出手前改招一次。沿用已判定的实际受击者，保护与迷惑不重复判定。
    function substitute(reason, 付不起功法 = false) {
      if (replaced || (!自动战斗 && !付不起功法)) return fail(reason);
      if (talisman) return replaceExtra(reason);
      if (mode === '破阵') return fail(reason);
      if (mode === '幻术') {
        if (!付不起功法) return fail(reason);
        return contest(changeOrder(reason, { 类型: '干扰', 目标: n }), recipient, v);
      }
      const { 方式, 装备, 功法 } = autoAttack(n, !a.功法, {
        方式: mode, 装备: selected?.名称 ?? a.装备, 功法: a.功法,
      });
      const alt = { ...a, 方式, 装备, 功法 };
      delete alt.燃血;
      return attack(changeOrder(reason, alt), recipient, undefined, true);
    }
    let mode = talisman ? '咒术' : a.方式;
    if (!Object.hasOwn(攻击技艺, mode)) return fail('未知攻击方式');
    const sunder = a.类型 === '破甲';
    const purpose = sunder ? a.破甲目的 ?? '损坏' : undefined;
    if (sunder && (!['近身', '御物', '咒术'].includes(mode) || !['损坏', '挑落'].includes(purpose)))
      return fail('破甲需选择近身、御物或咒术，目的为损坏或挑落');
    if (!sunder && (a.目标装备 !== undefined || a.目标位置 !== undefined || a.破甲目的 !== undefined))
      return fail('指定目标装备时请使用破甲意图');
    const usesGear = mode === '近身' || mode === '御物';
    let spell = talisman ?? learned.get(actor).get(a.功法);
    const kind = usesGear ? mode : 攻击技艺[mode];
    if (!talisman && a.功法 != null && (mode === '破阵' || spell?.类型 !== kind)) return fail('未学此功法或类型不符');
    if (!usesGear && mode !== '破阵' && !spell) {
      if (mode === '幻术' || ![...learned.get(actor).values()].some(art => art.类型 === kind))
        return fail('缺少攻击功法');
    }
    if (mode === '幻术' && !spell.特殊效果?.length) return fail('叙事幻术请用「使用」');
    if (a.目标类型 != null && !(sunder ? ['装备'] : ['人物', '阵法']).includes(a.目标类型)) return fail('目标类型无效');
    if (mode === '破阵' && a.目标类型 === '人物') return fail('破阵需要阵法目标');
    const field = 对阵法(a) ? fields.get(n) : undefined;
    if (对阵法(a) && !field) return fail('目标没有阵法');
    if (field && (mode === '幻术' || a.类型 === '精准')) return fail('阵法不适用幻术或部位攻击');
    const formation = field && fields.art(field);
    if (a.类型 === '精准' && (!Object.hasOwn(部位, a.部位) || (mode === '神识' && a.部位 !== '头部')))
      return fail('精准部位无效');
    const v = stats(actor), guard = field ? fields.guard(n) : stats(n);
    const aimed = sunder ? 定位装备(guard.配装, a, 部位) : undefined;
    if (sunder && !aimed) return fail('目标装备与目标位置二选一，且须指向当前已装备的物品');
    const selected = usesGear ? 选择进攻装备(v.配装, mode, a.装备, pick) : undefined;
    if (a.装备 != null && !selected) return substitute('指定装备不可用或缺少对应攻击动作');
    if (mode === '御物' && !selected) {
      mode = '近身';
      spell = undefined;
      log('改令', '未选用可御物的装备，改为' + (v.天然攻击?.名称 ?? '徒手近身'));
    }
    const weapon = selected?.装备 ?? (mode === '近身' ? v.天然攻击 : undefined);
    const motion = selected?.装备.攻击动作[mode] ?? (usesGear ? weapon?.名称 ?? '徒手' : undefined);
    const L = talisman ? 层级(talisman.大境界) : v.L;
    const atk = talisman ? 符箓攻方(v,L,talisman) : { ...v, L, 燃血:a.燃血 === true, 以伤换伤:a.类型 === '以伤换伤' };
    if (spell?.代价?.参数 === '命中') atk.修正源 = [...v.修正源, { 装备代价: spell.代价 }];
    const effects = talisman ? [] : spell?.特殊效果 ?? [];
    const cost = talisman ? undefined : spell?.消耗蓄力;
    const available = charge(actor)?.层数 ?? 0;
    const required = cost === '全部' ? available : cost ?? 0;
    if (required > available) return substitute(`蓄力不足，需要 ${required} 层，现有 ${available} 层`);
    if (!pay([weapon, spell], a.燃血, { focusTarget: n, field, weaponId: selected?.名称,
      insufficient: reason => substitute(reason, !talisman && !!spell && !!a.功法), stacks: required })) return;
    if (cost !== undefined) atk.消耗层数 = spendCharge(actor, spell.名称, required);
    atk.出招源 = 攻击来源({ 攻: atk, 武器: weapon, 招式: spell, 符箓: talisman });
    if (spell?.代价?.参数 === '伤害') atk.出招源.push({ 装备代价: spell.代价 });
    // 判定修正按整招复用。每条命中附效单独分批，让范围内的成员共享一次加层判定。
    const batch = new Set(), attachments = new Map();
    function hitEffect(source, index) {
      const key = JSON.stringify([source, index]);
      if (!attachments.has(key)) attachments.set(key, triggers.once(actor, source, index) ? new Set() : null);
      return attachments.get(key);
    }
    const ctx = { 目标: n, 武器: selected?.名称, 招式: a.功法, 实扣气血: 0, 留手: a.类型 === '留手',
      方式: mode, 意图: a.类型, 部位: a.部位, 徒手: mode === '近身' && !weapon,
      集群: !!参战[n]?.集群, 体型: 人物[n]?.体型 ?? '中型' };
    if (atk.消耗层数) {
      参战[actor].已见释放层数 = Math.min(参战[actor].已见释放层数 ?? Infinity, atk.消耗层数);
      triggers.emit(actor, '消耗蓄力后', { ...ctx, 层数: atk.消耗层数 });
    }
    if (!talisman) atk.出招源.push(...modifiers(actor, '出招时', ctx));
    const seen = 目击出招({ 攻:atk, 方式:mode, 武器:weapon, 招式:spell, 符箓:talisman });
    if (seen) 参战[actor].上次出招 = seen;
    function finishAction() {
      if (usesGear) triggerBleed(actor);
      if (!present(actor)) return;
      dealtDamage(actor, ctx);
      backlash(spell);
      for (const [i, e] of effects.entries()) {
        if (e.触发 !== '动作后' || !triggers.once(actor, ['功法', a.功法], i)) continue;
        if (e.施加状态 === '蓄力') gainCharge(actor, e.层数 ?? 1, ctx);
        else apply(actor, e.施加状态, actor, undefined, atk.出招源);
      }
    }
    if (interceptor) {
      log('保护', `${interceptor} 拦下了针对${n}·${装备名(aimed)}的破甲行动`,
        { 目标: n, 目标装备: aimed.名称, 保护者: interceptor });
      triggers.emit(interceptor, '保护拦截后', { 目标: actor });
      return finishAction();
    }
    if (protectedName) log('保护', n + ' 替 ' + protectedName + ' 承受本次行动');
    if (talisman) consume(a.物品, talisman);
    const extra = sunder || a.类型 === '精准' ? 参数.精准难度 : a.类型 === '留手' ? 参数.留手难度 : 0;
    const radius = !field && !talisman && !sunder && a.类型 !== '精准' ? spell?.基础数值?.攻击范围 : 0;
    const range = radius && 修正(radius, '攻击范围', [...atk.出招源, ...modifiers(actor, '确定覆盖前', ctx)]);
    if (!range) {
      impact(n, guard, atk, !!protectedName);
      return finishAction();
    }

    // 范围只从原目标所属集群取人。保护者代受一击，不带入自己的队伍。
    const origin = protectedName ?? n;
    const group = 参战[origin].集群;
    const size = 人物[origin].体型 ?? '中型';
    const members = (groups.get(group) ?? [origin]).filter(id =>
      id !== actor && present(id) && allies(origin, id) && (人物[id].体型 ?? '中型') === size);
    const limit = 覆盖数量(range, members.length, size);
    const covered = [origin, ...members.filter(id => id !== origin).slice(0, limit - 1)];
    const begin = events.length;
    const contacted = new Set();
    for (const id of covered) {
      const receiver = id === origin ? n : intercept(id, a).n;
      if (contacted.has(receiver) || !present(receiver)) continue;
      contacted.add(receiver);
      if (id !== origin && id !== receiver) log('保护', receiver + ' 替 ' + id + ' 承受本次行动');
      impact(receiver, stats(receiver), { ...atk, ...范围修正(人物[receiver].体型) }, receiver !== id);
      if (!present(actor)) break;
    }
    const detail = events.slice(begin);
    const hits = detail.filter(e => e.事件 === '命中' && e.结果 !== '未命中');
    const states = new Map();
    for (const e of detail) {
      if (e.事件 !== '状态') continue;
      if (!states.has(e.名称)) states.set(e.名称, new Set());
      states.get(e.名称).add(e.目标);
    }
    const summary = {
      目标: group ?? origin, 功法: spell.名称, 攻击范围: range, 覆盖数量: covered.length,
      命中数量: hits.length, 暴击数量: hits.filter(e => e.结果 === '暴击').length,
      击杀数量: detail.filter(e => e.事件 === '离场' && e.原因 === '死亡').length,
      损坏数量: detail.filter(e => e.事件 === '离场' && e.原因 === '损坏').length,
      状态人数: Object.fromEntries([...states].map(([k, targets]) => [k, targets.size])),
      剩余在场: members.filter(present).length,
    };
    const outcome = summary.损坏数量 ? '损坏 ' + summary.损坏数量 : '击杀 ' + summary.击杀数量;
    log('范围', `${spell.名称} → ${summary.目标}，覆盖 ${covered.length}，命中 ${hits.length}，${outcome}`, summary);
    finishAction();

    function impact(n, guard, atk, protectedHit) {
      if (!field && 精神免疫(人物[n], mode)) {
        log('免疫', n + ' 免疫' + mode + '攻击', { 目标: n, 方式: mode });
        return;
      }
      const hitCtx = { ...ctx, 目标: n, 批次: batch, 体型: 人物[n]?.体型 ?? '中型', 集群: !!参战[n]?.集群 };
      const aim = talisman ? [] : modifiers(actor, '命中判定前', hitCtx);
      atk = { ...atk, 修正源: [...atk.修正源, ...aim] };
      const noDodge = n === trading && !field && ['近身', '御物', '咒术'].includes(mode);
      const 坚韧度 = field && guard.坚韧度;
      const hit = 命中(atk, guard, mode, extra, d20(), noDodge ? null : d20(), field && { 坚韧度 }, spell, fractionalRoll);
      // 以实际进入对抗的方式、受击者和阵法为准，改令、免疫、误伤友方均不冒领。
      const 对敌 = field ? field.阵营 !== 参战[actor].阵营 : !allies(actor,n);
      if (记录实践 && 对敌) {
        记录实践(actor, 攻击技艺[mode], guard.L);
        if (!field && (mode === '神识' || mode === '幻术')) 记录实践(n, 攻击技艺[mode], L);
        if (field && mode === '破阵') {
          const 守阵人 = field.维持者.find(id => stats(id).技艺.阵法 === guard.技艺.阵法);
          if (守阵人) 记录实践(守阵人, '阵法', L);
        }
      }
      const description = [selected && 装备名(selected), motion, spell?.名称 ?? a.物品].filter(Boolean).join('·');
      const label = aimed ? n + '·' + 装备名(aimed) : formation ? n + '·' + formation.名称 : n;
      const detail = mode === '破阵' ? '（含坚韧度' + 坚韧度 + '）' : '';
      const defenseText = noDodge ? '放弃闪避' : `d20(${hit.守骰})+${hit.守加值}${detail}+${extra}=${hit.守分}`;
      log('命中', `${description || mode} → ${label}  d20(${hit.攻骰})+${hit.攻加值}=${hit.攻分} 对 ${defenseText}，${hit.结果}`,
        { 目标: n, 目标类型: sunder ? '装备' : field ? '阵法' : '人物', 方式: mode, 装备: selected?.名称 ?? null,
          ...(aimed && { 目标装备: aimed.名称, 目标位置: aimed.槽, 破甲目的: purpose }),
          ...(range && { 范围命中: atk.范围命中, 范围倍率: atk.范围倍率 }),
          ...(cost !== undefined && { 消耗层数: atk.消耗层数 }),
          攻击动作: motion, 意图: a.描述, L, ...hit });
      if (hit.结果 === '未命中') {
        if (!field && !noDodge && hit.攻骰 !== 1 && ['近身', '御物', '咒术'].includes(mode)
            && (hit.守骰 === 20 || hit.攻分 <= hit.守分 - extra))
          triggers.emit(n, '闪避后', { 目标: actor, 方式: mode });
        return;
      }
      hitCtx.暴击 = hit.结果 === '暴击';
      if (战斗单效(talisman) && !talisman.效果.直接伤害) return applyItem(n, talisman);
      if (!talisman && mode !== '幻术') atk.出招源 = [...atk.出招源, ...modifiers(actor, '伤害计算前', hitCtx)];
      if (!talisman && !field && !sunder && effects.some(e => e.消耗印记)) {
        const mark = 人物[n].资源池.战斗状态.find(x => x.名称 === '印记');
        const bonus = 印记增伤(spell, mark?.层数);
        if (bonus) {
          removeLayers(n, mark, bonus.层数, '印记消耗');
          atk.出招源.push(bonus);
        }
      }
      const args = { 攻: atk, 守: guard, 方式: mode, 武器: weapon, 招式: spell, 暴击: hit.结果 === '暴击', 符箓: !!talisman };
      if (field) {
        const result = 阵法伤害(args, 坚韧度);
        const amount = Math.min(field.灵气, result.结算伤害);
        field.灵气 -= amount;
        log(mode === '破阵' ? '破阵' : '攻阵', `${label} 原伤${result.原伤}，坚韧度${坚韧度}，灵气−${amount}，剩余 ${field.灵气}`,
          { 目标: n, 阵法: field.功法, 坚韧度, ...result, 实扣灵气: amount, 剩余灵气: field.灵气 });
        const context = { 目标: actor, 招式: field.功法, 方式: mode };
        fields.notify(n,'阵法受击后',context);
        if (!field.灵气) fields.remove(n,'阵破',context);
        if (guard.反伤 && present(actor)) {
          const loss = hurt(actor, absorb(actor, Math.floor(amount * guard.反伤 / 100)));
          log('反伤',formation.名称 + ' 反伤 ' + loss,{来源:n, 目标:actor, 实扣:loss});
        }
        return;
      }
      if (mode !== '幻术') {
        const pos = aimed?.槽 ?? (mode === '神识' ? '头部' : a.类型 === '精准' ? a.部位 : pick(Object.keys(部位)));
        const canBlock = n !== trading && !attemptedBlock.has(n) && free(n) && !has(人物[n], '缴械');
        const defense = 防守结算(args, pos, hit.攻分, canBlock ? d20 : null, aimed);
        const block = defense.格挡;
        if (block) {
          attemptedBlock.add(n);
          if (对敌) 记录实践?.(n, guard.技艺.御物 > guard.技艺.炼体 ? '御物' : '炼体', L);
          const blocker = guard.配装.按槽.get(guard.配装.已装备.get(block.装备));
          log('格挡', `${n}·${装备名(blocker)} d20(${block.守骰}) + 格挡加值${block.格挡分 - block.守骰} = ${block.格挡分} 对 ${block.攻分}，${block.成功 ? '成功' : '失败'}`,
            { 目标: n, ...block });
        }
        if (sunder) {
          if (block?.成功) return;
          if (!defense.破甲.length) return log('未破甲', label + ' 承受了本击，完整度未变',
            { 目标: n, 防具: aimed.名称, 位置: aimed.槽, 试算: defense.最终.值 });
          return commitWear(n, defense.破甲, guard, [...atk.出招源, ...modifiers(actor, '扣完整度前', hitCtx)], purpose);
        }
        const sources = defense.破甲.length ? [...atk.出招源, ...modifiers(actor, '扣完整度前', hitCtx)] : atk.出招源;
        const loss = suffer(n, pos, guard, defense, { spare: ctx.留手, range: range && atk.范围倍率, attackSources: sources });
        if (present(n) && block?.成功 && !defense.破甲.some(x => x.项.名称 === block.装备))
          triggers.emit(n, '格挡成功后', { 目标: actor, 武器: block.装备 });
        if (present(n) && protectedHit) triggers.emit(n, '代受后', { 目标: actor });
        if (!guard.结构上限) ctx.实扣气血 += loss;
      }
      if (!present(n) || !present(actor)) return;
      for (const item of [weapon, spell, ...(talisman ? [] : v.配装.饰品)]) {
        if (!item?.效果?.附加状态) continue;
        const source = item === spell ? ['物品', a.物品]
          : ['装备', [...v.配装.按槽.values()].find(x => x.装备 === item)?.名称 ?? '天然攻击'];
        const refs = item.效果.附加状态;
        if (!Array.isArray(refs)) {
          const 批次 = hitEffect(source, '附加状态');
          if (批次) apply(n, refs, actor, undefined, atk.出招源, { ...hitCtx, 批次 });
          continue;
        }
        // 同名状态共用机制，每件装备独立决定本次施加的层数。
        for (const [i, { 状态: name, 层数 }] of refs.entries()) {
          if (!(按量叠加(name) || 行动限制.includes(name) || ['致残', '禁疗'].includes(name))
            || !Number.isSafeInteger(层数) || 层数 < 1)
            throw new Error('无效的命中附加状态 ' + name);
          const 批次 = hitEffect(source, '附加状态' + i);
          const def = own(next.状态库 ?? {}, name) ?? { 类别: name === '中毒' ? '常规状态' : '战斗状态' };
          if (批次) apply(n, name, actor, { ...def, 层数 }, atk.出招源, { ...hitCtx, 批次 });
        }
      }
      for (const [i, e] of effects.entries()) {
        if (e.触发 !== '命中后' || e.消耗印记) continue;
        const 批次 = hitEffect(['功法', a.功法], i);
        if (!批次) continue;
        if (e.清空状态 === '蓄力') spendCharge(n, spell.名称);
        else {
          const def = e.层数 ? { ...(own(next.状态库 ?? {}, e.施加状态)
            ?? { 类别: e.施加状态 === '中毒' ? '常规状态' : '战斗状态' }), 层数: e.层数 } : undefined;
          apply(n, e.施加状态, actor, def, atk.出招源, { ...hitCtx, 批次 });
        }
      }
    }
  }

  const tauntTarget = () => 人物[actor].资源池.战斗状态.find(x => x.名称 === '嘲讽' && present(x.来源) && !allies(actor, x.来源));
  function backlash(spell) {
    if (spell?.代价?.参数 === '受伤倍率' && present(actor))
      apply(actor, { 类型: '弱化', 参数: '受伤倍率', 数值: '+' + spell.代价.数值 + '%', 显示名: '反噬易伤' });
  }

  function castSupport(a) {
    const n = a.目标 ?? actor, spell = learned.get(actor).get(a.功法);
    if (spell?.类型 !== '辅助') return fail('需要已学的辅助功法');
    if (!present(n) || !allies(actor, n)) return fail('辅助目标须为自身或在场队友');
    if (人物[n].类别 === '傀儡' && spell.特殊效果.some(e => e.恢复气血))
      return fail('傀儡恢复结构须用修复手段');
    const insufficient = reason => {
      const enemy = nextEnemy();
      if (人物[actor].类别 !== '傀儡' || !enemy) return fail(reason);
      main(changeOrder(reason, autoAttack(enemy,true)));
    };
    if (!pay([undefined, spell], false, { insufficient })) return;
    参战[actor].已用辅助 = true;
    log('辅助', spell.名称 + ' → ' + n, { 目标: n, 功法: a.功法 });
    for (const e of spell.特殊效果) support(n,e);
    backlash(spell);
  }

  function support(n,e) {
    const ctx = { 目标: n, 来源: actor };
    if (e.驱散?.状态 === '控制') {
      const control = 状态(人物[n]).find(x => 行动限制.includes(x.名称));
      if (control) removeLayers(n, control, e.驱散.层数, '驱散');
    } else if (e.驱散) dispel(n, e.驱散);
    else if (e.获得护盾) {
      const amount = grantShield(n, e.获得护盾, actor);
      log('护盾', n + ' 护盾 ' + amount, { 目标: n, 剩余: amount });
    } else if (e.获得蓄力) gainCharge(n, e.获得蓄力, ctx);
    else if (e.施加状态) apply(n, e.施加状态, actor);
    else {
      const key = e.恢复气血 ? '气血' : '灵气';
      const actual = restore(n, key, e.恢复气血 ?? e.恢复灵气, undefined, ctx);
      log('恢复', n + ' ' + key + '+' + actual, { 目标: n, 资源: key, 实回: actual });
    }
  }

  function main(a) {
    if (a.类型 === '跳过') return log('跳过', '跳过');
    const p = 人物[actor], v = stats(actor);
    if (a.类型 === '挣脱') {
      const status = 状态(p).find(x => x.名称 === a.状态);
      if (!status || !行动限制.includes(a.状态)) return fail('没有对应的可挣脱状态');
      if (!pay([], a.燃血)) return;
      restricted = true;
      const source = status.来源;
      const roll = d20(), 抗性 = 属性修正((v.神魂 + v.根骨) / 2);
      const [加值] = 判定取整(连续修正(境界分(v.L) + 抗性, '挣脱判定', v.修正源), 0, fractionalRoll);
      const score = roll + 加值 + 燃血加分(a);
      const difficulty = 境界分(status.物品层级 ?? 来源层级(actor, source)) + 8 + Math.ceil(6 * (v.气血上限 - v.气血) / v.气血上限);
      const ok = score > difficulty;
      if (ok) {
        for (const k of ['战斗状态', '常规状态']) p.资源池[k] = p.资源池[k].filter(x => x.名称 !== a.状态);
      }
      if (ok) triggers.emit(actor, '挣脱成功后', { 状态: a.状态 });
      return log('挣脱', `${a.状态} d20(${roll}) 总分${score} 对 ${difficulty}，${ok ? '成功' : '失败'}`, { 状态: a.状态, 来源: source, 骰值: roll, 总分: score, 难度: difficulty, 成功: ok });
    }
    if (a.类型 === '辅助') return castSupport(a);
    if (a.类型 === '保护') {
      if (!present(a.目标) || !allies(actor, a.目标) || a.目标 === actor) return fail('只能保护在场队友');
      executed = true;
      return apply(a.目标, '被保护', actor, { 类别: '战斗状态' });
    }
    if (!对敌.includes(a.类型)) return fail('未知主要动作');
    const taunt = tauntTarget();
    const confused = !taunt && has(p, '迷惑') && 攻击类型.includes(a.类型);
    if (taunt && a.目标 !== taunt.来源) {
      restricted = true;
      if (对阵法(a) || a.类型 === '破甲') return main({ 类型: '挣脱', 状态: '嘲讽' });
      a = changeOrder('嘲讽', { ...a, 目标: taunt.来源 });
    }
    if (confused) restricted = true;
    const recipient = target(a, confused);
    if (!recipient && 自动战斗 && !confused && 对阵法(a) && 攻击类型.includes(a.类型)
        && fields.lost(a.目标,参战[actor].阵营)) {
      const enemy = nextEnemy();
      const replacement = 自动战斗 === true ? autoPrimary(planFor(actor).额外)
        : enemy ? autoAttack(enemy,true) : 跳过;
      return main(changeOrder('原目标阵法已消散', replacement));
    }
    if (!recipient) return fail('敌对目标不在场或阵营不符');
    if (攻击类型.includes(a.类型)) return attack(a, recipient);
    return contest(a, recipient, v);
  }

  function contest(a, recipient, v) {
    const { n, protectedName } = recipient;
    const guard = stats(n);
    const capture = a.类型 === '俘获';
    const difficulty = capture ? Math.ceil(参数.俘获难度 * guard.气血 / guard.气血上限) : 参数.干扰难度;
    if (!pay([], a.燃血, { focusTarget: n })) return;
    if (protectedName) log('保护', n + ' 替 ' + protectedName + ' 承受本次行动');
    const left = d20(), right = d20();
    const key = capture ? '俘获判定' : '干扰判定';
    const bonus = capture ? modifiers(actor, '俘获判定前', { 目标: n, 意图: a.类型 }) : [];
    const [进攻, 防守] = 判定取整(
      连续修正(境界分(v.L) + 速度分(v), key, [...v.修正源, ...bonus]),
      连续修正(境界分(guard.L) + 速度分(guard), key, guard.修正源), fractionalRoll);
    const atk = left + 进攻 + 燃血加分(a);
    const def = right + 防守 + difficulty;
    log(a.类型, `${a.类型} → ${n} d20(${left}) 总分${atk} 对 d20(${right}) 含难度${difficulty} 总分${def}，${atk > def ? '成功' : '失败'}`,
      { 目标: n, 意图: a.描述, 攻分: atk, 守分: def, 成功: atk > def });
    triggerBleed(actor);
    if (atk <= def) return;
    triggers.emit(actor, capture ? '俘获成功后' : '干扰成功后', { 目标: n });
    if (!capture) return apply(n, '失能', actor, { 类别: '战斗状态' });
    apply(n, '被拘禁', actor, { 类别: '常规状态' });
    leave(n, '被俘获');
  }

  function transfer(a) {
    const n = a.目标;
    const owner = 持有者(actor);
    if (owner == null) return fail('无主单位没有可传递的库存');
    if (!present(n) || n === actor || n === owner) return fail('传递目标无效');
    if (持有者(n) !== n) return fail('灵兽与傀儡没有独立背包');
    const 配装 = stats(owner).配装;
    // 素材武器是原物品的临时映射，传递时只交付一件实物。
    if ((a.装备 != null) === (a.物品 != null)) return fail('传递需指定一件装备或一种物品');
    const wrapper = a.装备 && own(人物[owner].持有.装备, a.装备);
    const material = wrapper?.来源 === '素材';
    const type = a.装备 && !material ? '装备' : '物品';
    const key = material ? wrapper.素材ID ?? wrapper.素材名 ?? a.装备 : a.装备 ?? a.物品;
    const from = 人物[owner].持有[type], to = 人物[n].持有[type];
    const item = type === '物品' ? 读取物品(from, key, 物品库) : own(from, key);
    if (!item || (type === '物品' && !(item.数量 >= 1))) return fail('没有可交付的' + type);
    // 临时单位战后不回写背包，不能让本体随战况消失。
    if (type === '装备' && item.本源ID && 常驻参战者 && !常驻参战者.has(n))
      return fail('器灵本体只能转交给存档中的人物');
    if (type === '物品' && typeof from[key] === 'number') {
      if (key in to && (!Number.isSafeInteger(to[key]) || to[key] >= Number.MAX_SAFE_INTEGER)) return fail('目标库存异常');
      to[key] = (to[key] ?? 0) + 1;
    } else if (key in to) {
      const signature = x => JSON.stringify({ ...x, 数量: 0 });
      if (type === '装备' || signature(item) !== signature(to[key])) return fail('目标持有同名不同物或同名装备');
      to[key].数量++;
    } else to[key] = type === '装备' ? item : { ...item, 数量: 1 };
    const reserved = 配装.占用素材.get(key);
    const remove = a.装备 ?? (reserved && reserved.length === item.数量 ? reserved.at(-1).名称 : undefined);
    if (remove) {
      const slot = 配装.已装备.get(remove);
      if (slot) delete 参战[owner].装备栏[slot];
      delete 人物[owner].持有.装备[remove];
    }
    if (type === '物品') take(key);
    log('传递', (物品库[item.物品ID ?? key]?.名称 ?? key) + ' ×1 → ' + n,
      { 目标: n, [type]: key, ...(owner !== actor && { 持有者: owner }) });
  }

  function itemStatus(n, item, { 名称, 层数 }) {
    const def = own(next.状态库 ?? {}, 名称) ?? { 类别: 名称 === '中毒' ? '常规状态' : '战斗状态' };
    const source = 行动限制.includes(名称) ? { 物品层级:层级(item.大境界) } : {};
    apply(n, 名称, actor, { ...def, ...source, 层数 });
  }

  function consume(id, item) {
    take(id);
    // 已经发动就承担代价，落空、抵抗或保护转移均不退还。
    if (item.副作用) itemStatus(actor, item, item.副作用);
  }

  function applyItem(n, item) {
    const e = item.效果;
    log('物品生效', item.名称 + ' → ' + n, {目标:n, 形式:item.形式});
    if (e.施加状态?.延时) {
      const {延时,名称,层数}=e.施加状态;
      return 登记潜伏(人物[n].资源池,{名称,层数,来源:actor,效果:{},物品层级:层级(item.大境界)},延时);
    }
    if (e.施加状态?.名称) return itemStatus(n, item, e.施加状态);
    if (e.修复结构) {
      const pool = 人物[n].资源池;
      const amount = Math.min(pool.气血损失, e.修复结构);
      pool.气血损失 -= amount;
      return log('修复结构', n + ' 结构+' + amount, {目标:n, 修复:amount});
    }
    if (!e.直接伤害) return support(n,e);
    // 主动接受的伤害仍经过五行、防具、偏转和护盾。
    const guard = stats(n), pos = pick(Object.keys(部位));
    const args = { 攻:{ L:层级(item.大境界) }, 守:guard, 方式:'咒术', 符箓:true, 招式:item };
    return suffer(n, pos, guard, 防守结算(args, pos, 0, null), { attackSources:[item] });
  }

  function useConsumable(a, item) {
    校验单效(item);
    const e = item.效果, field = 对阵法(a);
    if (field && !e.直接伤害) return fail('只有直接伤害可以攻击阵法');
    let n = a.目标;
    if (n == null && !对敌效果(e) && !field) n = e.修复结构 ? actor : 持有者(actor);
    if (!field && !present(n) && groups.has(n)) n = groups.get(n).find(present);
    if (!n) return fail('请指定物品目标');
    const friendly = !field && present(n) && allies(actor,n);
    const opposed = field || !friendly;
    if (opposed && 对敌效果(e)) {
      const taunt = tauntTarget();
      if (taunt && n !== taunt.来源) {
        if (field) return fail('嘲讽，跳过攻阵');
        n = taunt.来源;
        changeOrder('嘲讽', { ...a, 目标:n });
      }
    }
    const recipient = opposed ? target({ 类型:'符箓', 目标:n, 目标类型:a.目标类型 }) : { n };
    if (!recipient) return replaceExtra('物品目标无效');
    const p = 人物[recipient.n];
    if (e.修复结构 && (p?.类别 !== '傀儡' || !p.资源池.气血损失)) return fail('需要受损傀儡');
    if (e.恢复气血 && p?.类别 === '傀儡') return fail('傀儡需要修复结构');
    if (opposed) return attack({ 类型:'符箓', 物品:a.物品, 目标类型:a.目标类型 }, recipient, item);
    if (!pay([item], false, { insufficient:replaceExtra })) return;
    consume(a.物品,item);
    return applyItem(n,item);
  }

  function supportItem(a, item) {
    const payItem = () => {
      if (!pay([item])) return false;
      take(a.物品);
      return true;
    };
    if (item.效果.修复结构 != null) {
      const id = 参战[持有者(actor)].当前出战;
      if (!id || next.出战记录?.[id]?.类别 !== '傀儡') return fail('没有出战傀儡');
      const ids = (groups.get(id) ?? [id]).filter(present);
      const target = a.目标 && a.目标 !== id ? a.目标
        : ids.sort((x, y) => 人物[y].资源池.气血损失 - 人物[x].资源池.气血损失)[0];
      if (!ids.includes(target) || !人物[target].资源池.气血损失) return fail('需要受损的出战傀儡');
      const value = 效果数值(item, '修复结构', 1);
      if (!payItem()) return;
      const actual = Math.min(value, 人物[target].资源池.气血损失);
      人物[target].资源池.气血损失 -= actual;
      return log('修复结构', target + ' 结构+' + actual, { 目标: target, 修复: actual });
    }
    const target = a.目标, spec = item.效果.代受状态;
    if (!present(target) || target === actor || !allies(actor, target) || !可转移(spec?.状态)
        || !(spec.层数 === '全部' || Number.isSafeInteger(spec.层数) && spec.层数 > 0)) return fail('代受需要队友及有效的损耗状态');
    const pool = 人物[target].资源池;
    const group = ['战斗状态', '常规状态'].find(k => pool[k].some(x => x.名称 === spec.状态));
    if (!group) return fail('队友身上没有对应状态');
    if (!payItem()) return;
    const x = pool[group].find(entry => entry.名称 === spec.状态);
    const count = removeLayers(target, x, spec.层数, '转移');
    合入状态(人物[actor].资源池[group], { ...structuredClone(x), 层数: count }, served);
    log('代受状态', actor + ' 代受' + x.名称 + ' ' + count + '层', { 目标: actor, 来源: target, 层数: count });
  }

  function extra(a) {
    const p = 人物[actor], v = stats(actor);
    if (a.类型 === '跳过') return log('跳过', '跳过');
    if (越阶功法(p,a.功法)) return replaceExtra('功法境界过高');
    if (a.类型 === '放出' || a.类型 === '收回') {
      const id = 参战[actor].当前出战, record = next.出战记录?.[id];
      if (自动战斗 && a.类型 === '收回' && !id) return replaceExtra('出战位已空');
      if (自动战斗 && a.类型 === '放出' && record && record.类别 === a.类别 && (record.原名 ?? id) === a.名称)
        return replaceExtra('该单位已出战');
      deploy.change(actor, a);
      const current = 参战[actor].当前出战;
      if (current !== id) {
        if (id) triggers.emit(actor, '收回后', { 类别: record.类别 });
        if (current) deployed(actor, current);
      }
      return;
    }
    if (a.类型 === '传递') return transfer(a);
    if (a.类型 === '逃跑') {
      if (!has(p, '恐惧')) triggerBleed(actor);
      function escape() {
        // 有待结的流血时先结本人本轮状态，存活才离场，轮末不重复处理。
        if (bleeds.has(actor)) settleStatus(actor, false);
        if (present(actor)) triggers.emit(actor, '逃跑成功后');
        if (present(actor)) leave(actor, '脱战');
      }
      const chaser = names.filter(n => free(n) && !allies(actor, n))
        .map(n => ({ n, speed: 追逃速度(stats(n), '追击速度') })).sort((x, y) => y.speed - x.speed)[0];
      if (chaser === undefined) {
        log('逃跑', '无人能追击，逃跑成功');
        return escape();
      }
      const run = 追逃速度(v, '逃跑速度') * d20(), chase = chaser.speed * d20();
      log('逃跑', `逃跑 ${run} 对 ${chaser.n} 追击 ${chase}，${run > chase ? '成功' : '失败'}`,
        { 追击者: chaser.n, 逃跑分: run, 追击分: chase });
      if (run > chase) escape();
      else 逃跑失败.add(actor);
      return;
    }
    if (a.类型 === '聚气') {
      if (p.类别 === '傀儡') return fail('傀儡使用储存的灵气');
      const base = Math.max(1, Math.floor(v.灵气上限 * 参数.聚气比例));
      const amount = restore(actor, '灵气', 修正(base, '聚气回复量', v.修正源));
      return log('聚气', '灵气+' + amount);
    }
    if (a.类型 === '撤阵') {
      const id = fields.slot(actor);
      if (!fields.withdraw(actor)) return fail('未维持阵法');
      return log('撤阵',actor + ' 退出结阵',{阵法ID:id});
    }
    if (a.类型 === '结阵') {
      if (a.物品 != null) return fail('结阵只需指定已学阵法，阵器须先装备');
      const spell = learned.get(actor).get(a.功法);
      const unit = 参战[actor];
      const id = fields.find(unit.阵营,a.功法);
      if (spell?.类型 !== '阵法' || (fields.slot(actor) && fields.slot(actor) !== id)) return fail('阵法未掌握或已有其他阵法');
      const cap = spell.基础数值.灵气容量;
      const missing = cap - (fields.get(id)?.灵气 ?? 0);
      // 同轮前一人已经充满时，后来者仍可占位合阵，不重复付注灵量。
      if (!missing && !fields.slot(actor)) {
        if (has(p,'封灵')) return fail('封灵，无法合阵');
        if (!pay([spell])) return;
        return fields.charge(actor,a.功法,0);
      }
      if (!missing || !行动灵气(v).可用) return replaceExtra('阵法已满或灵气不足');
      const limit = 注灵上限(v);
      if (!limit) return replaceExtra('本次注灵量为零');
      if (!pay([spell], false, { reserveMana: 1, insufficient: replaceExtra })) return;
      const source = 行动灵气(stats(actor));
      const amount = Math.min(source.可用, limit, missing);
      支付灵气(source, amount);
      if (记录实践 && amount>0) {
        const 敌阶 = names.filter(id=>present(id) && !allies(actor,id)).map(id=>人物[id].修炼进度);
        if (敌阶.length) 记录实践(actor,'阵法',Math.min(层级(spell.大境界),
          Math.max(...敌阶.map(x=>层级(x.大境界,x.小境界)))));
      }
      return fields.charge(actor,a.功法,amount);
    }
    if (a.类型 === '使用' && a.物品 == null) {
      if (a.环境伤害) {
        if (a.机关 || a.功法) return fail('环境动作与机关、物品或功法分开使用');
        const group = 参战[actor].集群;
        if (group && own(指令, group)?.额外 === a) {
          if (usedGroupHazards.has(group)) return;
          usedGroupHazards.add(group);
        }
        校验环境伤害(a.环境伤害);
        (next.环境伤害 ??= []).push(structuredClone(a.环境伤害));
        return log('使用', a.描述 ?? a.环境伤害.名称);
      }
      if (a.机关 != null) {
        const 原因 = own(next.中断机关 ?? {}, a.机关);
        if (typeof 原因 !== 'string' || !原因.trim()) return fail('未配置该中断机关');
        stop = { 结束原因: '剧情中断', 机关: a.机关, 原因, 胜方: null };
        return log('使用', '启动' + a.机关, { 机关: a.机关 });
      }
      if (a.功法 != null) {
        const spell = learned.get(actor).get(a.功法);
        if (spell?.类型 !== '幻术' || spell.特殊效果?.length) return fail('需要已学的叙事幻术');
        if (!pay([spell])) return;
        return log('使用', spell.名称 + ' · ' + spell.描述, { 功法: a.功法 });
      }
      return log('使用', '叙事动作待核验 · ' + (a.描述 ?? '使用机关'));
    }
    if (!['使用', '服丹', '符箓'].includes(a.类型) || !a.物品 || a.机关 || a.功法 || a.环境伤害)
      return fail('使用物品与其他动作分开执行');
    const owner = 持有者(actor);
    if (owner == null) return fail('无主单位没有可使用的库存');
    const item = 读取物品(人物[owner].持有.物品, a.物品, 物品库);
    if (!item || !(item.数量 >= 1)) return replaceExtra('缺少物品或数量不足');
    if (item.类型 !== '消耗品') return fail(owner !== actor ? '出战单位仅可代用消耗品' : '此类物品不可直接使用');
    if (a.类型 !== '使用' && item.形式 !== (a.类型 === '服丹' ? '丹药' : '符箓')) return fail('额外动作与物品类型不符');
    if (是突破丹药(item)) return fail('突破丹药只能在突破时使用');
    if (是修炼丹药(item)) return fail('修炼丹药只能在战外服用');
    if (item.效果?.施加状态?.名称==='叙述') return fail('叙述主效只在战外施用');
    if (战斗单效(item)) return useConsumable(a,item);
    if (item.效果?.修复结构 != null || item.效果?.代受状态 != null) return supportItem(a, item);
    if (item.形式 === '符箓') {
      const taunt = tauntTarget();
      if (taunt && a.目标 !== taunt.来源) {
        if (对阵法(a)) return fail('嘲讽，跳过攻阵符箓');
        a = changeOrder('嘲讽', { ...a, 目标: taunt.来源 });
      }
      const recipient = target({ ...a, 类型: '符箓' });
      if (!recipient) return fail('符箓目标无效');
      return attack({ 类型: '符箓', 物品: a.物品, 目标类型: a.目标类型 }, recipient, item);
    }
    const effects = item.效果 ?? {};
    if (effects.驱散 !== undefined) 校验触发效果([{ 触发: '轮末', 驱散: effects.驱散 }]);
    // 旧版复合丹药原本仅限自用。代喂时允许给持有者，或显式指定使用者自己。
    const recipient = a.目标 ?? owner;
    if (a.目标类型 === '阵法' || (recipient !== actor && recipient !== owner)) return fail('此物品仅可对自身使用');
    if (effects.恢复气血 && 人物[recipient].类别 === '傀儡') return fail('傀儡需要修复结构');
    if (!pay([item], false, { insufficient: replaceExtra })) return;
    take(a.物品);
    const hp = restore(recipient, '气血', 效果数值(item, '恢复气血', 0), item);
    const mp = restore(recipient, '灵气', 效果数值(item, '恢复灵气', 0), item);
    if (effects.驱散) dispel(recipient, effects.驱散);
    const numerical = effects.驱散 || effects.恢复气血 != null || effects.恢复灵气 != null || effects.附加状态;
    const name = item.名称 ?? a.物品;
    log(numerical ? '物品生效' : '使用', numerical ? `${name} 气血+${hp} 灵气+${mp}` : name, { 物品: a.物品, 形式: item.形式, 目标: recipient });
    if (effects.附加状态) apply(recipient, effects.附加状态, a.物品, undefined, [...v.常驻, item]);
  }

  function beginPrimary(n) {
    executed = restricted = false;
    for (const x of 人物[n].资源池.战斗状态) served.add(x);
  }
  function finishPrimary(n) {
    const slot = 参战[n];
    delete slot.抵抗骰;
    if (restricted) slot.连续受控 = (slot.连续受控 ?? 0) + 1;
    else if (executed) delete slot.连续受控;
  }

  // 只提前保护本身。额外动作仍按遁速执行，失能或眩晕者留到普通阶段处理。
  const guarded = new Set();
  for (const n of order) {
    const autoGuard = 托管保护?.get(n);
    const action = planFor(n).主要 ?? (autoGuard && present(autoGuard.目标) ? autoGuard : undefined);
    if (action?.类型 !== '保护' || !free(n)) continue;
    actor = n;
    phase = '优先';
    trace(action,planFor(n).主要 ? '指定' : '托管');
    beginPrimary(n);
    main(action);
    finishPrimary(n);
    guarded.add(n);
  }

  function primaryAction(p, primary) {
    if (断控.has(actor)) return;
    if (primary.类型 === '破甲' && primary.方式 === undefined) primary = { ...primary, 方式: '近身' };
    if (has(p, '眩晕') || has(p, '冻结')) {
      primary = 跳过;
      restricted = true;
      log('改令', (has(p, '冻结') ? '冻结' : '眩晕') + '，跳过本轮行动');
    } else if (has(p, '失能')) {
      primary = { 类型: '挣脱', 状态: '失能' };
      log('改令', '失能，强制挣脱，成功可执行额外动作');
    } else {
      if (has(p, '缴械') && ['近身', '御物'].includes(primary.方式)
        && !(primary.方式 === '近身' && primary.装备 === null && !primary.功法)) {
        restricted = true;
        primary = { ...primary, 方式: '近身', 装备: null, 功法: undefined };
        log('改令', '缴械，改为' + (stats(actor).天然攻击?.名称 ?? '徒手近身'));
      }
      if (has(p, '沉默') && primary.方式 === '咒术') {
        primary = { 类型: '挣脱', 状态: '沉默' };
        log('改令', '沉默，改为挣脱');
      }
    }
    if (越阶功法(p,primary.功法)) {
      if (!自动战斗 || !攻击类型.includes(primary.类型)) return fail('功法境界过高');
      const n = present(primary.目标) && !allies(actor,primary.目标) ? primary.目标 : nextEnemy();
      primary = changeOrder('功法境界过高', autoAttack(n));
    }
    main(primary);
  }

  // 同一背包只供主人和一个出战单位使用。托管为尚未行动的一方预留其指定的一件。
  const 待行动 = new Set(order);
  if (托管检查 && elapsed && !over() && 玩家名 && present(玩家名) && next.类型 === '死斗') {
    actor = 玩家名;
    const ctx = autoContext(), plan = planFor(actor);
    if (!plan.主要 && !plan.额外 && !guarded.has(actor) && !托管保护?.has(actor))
      托管检查.明显劣势 = 明显劣势(ctx,自动用物 === '全部');
    actor = '';
  }
  function 预留物品(owner) {
    const other = owner === actor ? 参战[owner].当前出战 : owner;
    if (!待行动.has(other) || !present(other)) return;
    const a = planFor(other).额外;
    if (['使用', '服丹', '符箓', '传递'].includes(a?.类型)) return a.物品;
  }
  // 后手施加的控制留给受术者下一次行动机会。
  for (const n of order) {
    if (over()) break;
    待行动.delete(n);
    if (!present(n)) continue;
    actor = n;
    const p = 人物[n], plan = planFor(n);
    if (!guarded.has(n)) {
      phase = '主要';
      beginPrimary(n);
      let primary = plan.主要;
      if (primary) trace(primary,'指定');
      else if (!free(n)) trace(断控.has(n) ? 跳过 : has(p,'失能') ? {类型:'挣脱',状态:'失能'} : 跳过,'受控');
      if (!primary && free(n)) {
        if (自动战斗 === true) primary = autoPrimary(plan.额外);
        else if (自动战斗 && spentAttack(plan.额外))
          primary = changeOrder('攻击物品用尽', autoAttack(plan.额外.目标, true));
      }
      primaryAction(p, primary ?? 跳过);
      finishPrimary(n);
      if (present(n) && p.寿元 && p.寿元.寿命 <= p.寿元.年龄) leave(n, '寿尽');
      if (!present(n) || over()) continue;
    }
    phase = '额外';
    let secondary = plan.额外;
    let ctx;
    if (!free(n)) secondary = 跳过;
    else if (has(p, '恐惧')) secondary = { 类型: '逃跑' };
    else if (!secondary && 自动战斗 === true) {
      const owner = 持有者(n);
      const 可用物 = owner != null && (自动用物 === '全部' || (自动用物 === '仅NPC' && owner !== 玩家名));
      ctx = autoContext();
      if (可用物) {
        ctx.物品栏 = 人物[owner].持有.物品;
        ctx.预留物品 = 预留物品(owner);
      }
      secondary = 托管副行动(ctx, 可用物);
    }
    secondary ??= 跳过;
    if (has(p, '疯狂') && secondary.类型 === '逃跑' && !has(p, '恐惧')) secondary = 跳过;
    trace(secondary,ctx ? '托管' : secondary === plan.额外 ? '指定' : '受控',ctx);
    const start = events.length;
    extra(secondary);
    // 额外动作可能被改令。只附记实际进入执行、随后被否决的结阵，不能从预选指令推断。
    if (secondary.类型 === '结阵' && secondary.功法) {
      const result = events.slice(start).find(e => e.行动者 === actor && e.阶段 === '额外' &&
        ['结阵','无效','改令'].includes(e.事件));
      if (result && result.事件 !== '结阵') result.未遂结阵 = secondary.功法;
    }
    if (present(n) && p.寿元 && p.寿元.寿命 <= p.寿元.年龄) leave(n, '寿尽');
  }
  if (elapsed && !over() && next.环境伤害) {
    actor = '';
    phase = '环境';
    for (const event of next.环境伤害) {
      hazard(event);
      if (event.剩余轮数 !== null) event.剩余轮数 = (event.剩余轮数 ?? 1) - 1;
    }
    next.环境伤害 = next.环境伤害.filter(x => x.剩余轮数 !== 0);
    if (!next.环境伤害.length) delete next.环境伤害;
  }
  const endedDuringTurns = over();
  phase = '轮末';
  const ticks = new Set([...order, ...names]);
  for (const n of elapsed ? ticks : []) {
    actor = n;
    if (ticking(n)) settleStatus(n, endedDuringTurns);
    if (ticking(n)) 推进潜伏(人物[n].资源池,1);
    // 正式时钟在提交试算轮后加龄。这里先判自然寿限，供托管危险预停及战斗离场使用。
    if (ticking(n) && 轮末寿尽?.(人物[n].寿元, next.出战记录?.[参战[n].集群 ?? n])) leave(n,'寿尽');
    if (present(n) && !endedDuringTurns) triggers.emit(n, '轮末');
  }

  function ticking(n) {
    return present(n) || 参战[n].离场 === '收回';
  }
  function settleStatus(n, ended) {
    const pool = 人物[n].资源池;
    const entries = [
      ...pool.战斗状态.filter(x => !ended && (!按行动消耗(x) || served.has(x))).map(状态 => ({ 状态, 战斗: true })),
      ...pool.常规状态.map(状态 => ({ 状态, 战斗: false })),
    ];
    if (!entries.length && !bleeds.has(n)) return;
    const items = 周期项目(entries, bleeds.get(n) ?? 0, 基数(stats(n).L));
    bleeds.delete(n);
    for (const item of items) {
      const { 名称, 资源, 基准, 恢复 } = item;
      const v = stats(n);
      const mods = modifiers(n, '周期结算时', { 状态: 名称 });
      const amount = 修正(周期基础量(item, v), '周期效果量', [...v.修正源, ...mods]);
      let change;
      if (恢复) change = restore(n, 资源, amount);
      else if (资源 === '气血') change = -hurt(n, amount);
      else {
        change = -Math.min(v.灵气, amount);
        pool.灵气损失 -= change;
      }
      log('周期', 名称 + ' ' + 资源 + (change >= 0 ? '+' : '') + change,
        { 目标: n, 名称, 资源, 基准, 变化: change || 0, 结算前: v[资源], 结算后: v[资源] + change });
      if (!ticking(n)) return;
    }
    // 所有周期事件用完本轮的加成再统一消耗，避免数组中的先后顺序改变效果。
    for (const { 状态: x } of entries) {
      x.层数 -= 每次消耗(x);
      if (!x.层数) log('耗尽', (x.显示名 ?? x.名称) + ' 结束');
    }
    pool.战斗状态 = pool.战斗状态.filter(x => x.层数 > 0 && (x.名称 !== '被保护' || free(x.来源))
      && (x.名称 !== '嘲讽' || (present(x.来源) && !allies(n, x.来源))));
    pool.常规状态 = pool.常规状态.filter(x => x.层数 > 0);
  }
  if (elapsed && !over()) {
    actor = '';
    fields.upkeep();
  }
  next.已过轮数 = (next.已过轮数 ?? 0) + elapsed;
  next.结束 = over();
  let 交涉;
  if (!next.结束) {
    for (const n of 受创) if (present(n) && !参战[n].集群) 参战[n].已受创 = true;
    if (自动战斗 === true && elapsed && !战斗事件 && next.类型 === '死斗') {
      for (const n of new Set([...逃跑失败,...受创])) {
        const slot = 参战[n], plan = planFor(n);
        if (!free(n) || n === 玩家名 || 人物[n].类别 || slot.集群 || slot.已求饶
          || plan.主要 || plan.额外 || !slot.已受创) continue;
        actor = n;
        const ctx = autoContext();
        if (!考虑求饶(ctx,逃跑失败.has(n))) continue;
        slot.已求饶 = true;
        const solo = ctx.队伍().every(u => u.id === n || u.主人 === n);
        交涉 = { 求饶者:n, 求饶方:slot.阵营, 求饶范围:solo ? '全队' : '个人' };
        log('求饶', n + (solo ? '代表全队求饶' : '为自己求饶'), 交涉);
        break;
      }
    }
  }
  if (next.结束) {
    if (elapsed) for (const n of names.filter(present)) triggers.emit(n, '战斗结束');
    Object.assign(next, stop ?? { 结束原因: '自然结束', 胜方: teams.keys().next().value ?? null });
    if (stop) {
      actor = '';
      phase = '结束';
      log('结束', stop.原因 ?? stop.结束原因, stop);
    }
    for (const n of names) {
      // 收回集群和出战单位前，汇总本场各轮的俘获关系供叙事端使用。
      if (参战[n].离场 === '被俘获') {
        const restraint = 人物[n].资源池.常规状态.find(x => x.名称 === '被拘禁');
        if (restraint) {
          const 俘获者 = restraint.来源;
          const 接收人 = 人物[n].类别 && next.出战记录?.[参战[俘获者]?.集群 ?? 俘获者]?.主人;
          (next.俘虏 ??= []).push({ 名称: n, 俘获者, ...(接收人 && { 接收人 }) });
        }
      }
      人物[n].资源池.战斗状态 = [];
      delete 参战[n].上次出招;
      delete 参战[n].已见释放层数;
      delete 参战[n].已用辅助;
      delete 参战[n].已受创;
      delete 参战[n].已求饶;
      delete 参战[n].连续受控;
      delete 参战[n].抵抗骰;
    }
    delete next.阵法;
  }
  const after = snapshot();
  const removed = 收回参战集群(next, rosters);
  const result = { 战况: next, 顺序: order, 轮前: before, 战报: events, 集火: [...focus.values()], 轮后: after,
    ...(removed.length && { 离群: removed }), ...(交涉 && { 交涉 }), ...(决策 && {决策}), 耗时秒: elapsed };
  if (next.结束) 回写出战单位(result);
  return result;
}
