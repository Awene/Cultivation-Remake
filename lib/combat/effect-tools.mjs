import { 行动限制, 按量叠加, 强控 } from './status.mjs';

const 本件进攻 = new Set(['出招时', '伤害计算前', '造成气血伤害后', '施加状态前', '施加状态后']);
export function* 来源列表(v, p, arts, ctx, 时机) {
  if (ctx.本件) {
    const item = ctx.本件;
    if (item.装备.触发效果?.length)
      yield { 类别: '装备', 来源: item.名称, 效果: item.装备.触发效果 };
    return;
  }
  // 灵兽出战和造成伤害时由主人身上的装备响应，不要求主人同时出招。
  const 灵兽联动 = 时机 === '放出后' || 时机 === '灵兽造成伤害后';
  for (const { 名称, 装备 } of v.配装.按槽.values()) {
    if (!装备.触发效果?.length) continue;
    if (装备.类型 === '武器' && 名称 !== ctx.武器 && ctx.意图 !== '俘获' && !灵兽联动) continue;
    if (装备.攻击动作 && 本件进攻.has(时机) && 名称 !== ctx.武器) continue;
    yield { 类别: '装备', 来源: 名称, 效果: 装备.触发效果 };
  }
  const ids = new Set([...Object.values(p.运转功法 ?? {}), ctx.运转阵法, ctx.招式]);
  for (const id of ids) {
    const 效果 = id && arts.get(id)?.特殊效果;
    if (效果?.length) yield { 类别: '功法', 来源: id, 效果 };
  }
}

// 只允许转移普通叠层损耗。拘禁、蓄力、印记、护盾等走专用规则。
const 弱 = ['流血', '灼烧', '中毒', '蚀灵', '寒霜', '重压', '禁疗'];
export function 可驱散(x, { 等级, 状态 }) {
  if (状态 !== '全部' && 状态 !== x.名称 && 状态 !== x.显示名 && 状态 !== x.类型) return false;
  if (x.类型 === '弱化' || 弱.includes(x.名称)) return true;
  return 等级 === '强' && (行动限制.includes(x.名称) || x.名称 === '致残');
}
export const 可转移 = name => 按量叠加(name) && name !== '印记';
export function 补充层数(x, layers, limit) {
  const max = 强控.includes(x.名称) ? limit : 行动限制.includes(x.名称) ? 2 : Number.MAX_SAFE_INTEGER;
  const delta = Math.max(0, Math.min(layers, max - x.层数));
  x.层数 += delta;
  return delta;
}

// 同一次付款的换算基于原始应付额，已转入的代价不能继续转换。燃血、阵法注灵另算。
export function 转换费用(cost, candidates) {
  const left = { ...cost }, converted = { ...cost }, used = [];
  for (const item of candidates) {
    const { 从, 到, 比例, 倍率 } = item.e.转耗;
    const amount = Math.min(left[从], Math.floor(cost[从] * parseFloat(比例) / 100));
    if (!amount) continue;
    const value = Math.ceil(amount * 倍率);
    if (!Number.isSafeInteger(converted[到] + value) || value < 1) throw new Error('转耗数值无效');
    left[从] -= amount;
    converted[从] -= amount;
    converted[到] += value;
    used.push(item);
  }
  return { 费用: converted, 转耗项: used };
}
