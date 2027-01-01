// 人物成长试算。输入永久属性与累计熟练度，不写存档。
import { 大境界 } from '../balance/prices.mjs';
import { 层级, 命中 } from '../combat/rules.mjs';
import { 五维, 技艺基数, 技艺换算, 属性修正, 分解修正, 技艺参考 } from './scales.mjs';
export { 五维, 属性修正, 分解修正, 技艺参考 };

export const 先天总点 = { 凡体: [25, 45], 灵体: [46, 60], 道体: [61, 75], 仙体: [76, 90] };
export const 先天单项上限 = { 凡体: 15, 灵体: 20, 道体: 25, 仙体: 30 };

function 非负整数(x) {
  return Number.isSafeInteger(x) && x >= 0;
}

// 只检查常规人物的先天分配，后天成长无需重验。
export function 先天分配合规(品阶, 属性) {
  if (!Object.hasOwn(先天总点, 品阶)) return false;
  const [lo, hi] = 先天总点[品阶];
  const values = 五维.map(key => 属性[key]);
  if (!values.every(x => 非负整数(x) && x <= 先天单项上限[品阶])) return false;
  const sum = values.reduce((a, b) => a + b, 0);
  return sum >= lo && sum <= hi;
}

export function 修炼倍率({ 气感, 根骨 }) {
  if (![气感, 根骨].every(非负整数)) throw new RangeError('气感和根骨应为非负整数');
  return { 打坐: (90 + 气感) / 100, 排毒: (80 + 2 * 根骨) / 100 };
}

// 神魂差值以 0.2 分递进，五个等概率区间足以穷举实际对抗的进位结果。
export function 神识命中率(攻方神魂, 守方神魂) {
  if (![攻方神魂, 守方神魂].every(非负整数)) throw new RangeError('神魂应为非负整数');
  const 单位 = 神魂 => ({ L: 3, 技艺: { 神识: 技艺基数(3) * 技艺参考.专精 }, 神魂 });
  const 攻 = 单位(攻方神魂), 守 = 单位(守方神魂);
  const 次数 = (攻方神魂 - 守方神魂) % 5 === 0 ? 1 : 5;
  let 成功 = 0;
  for (let i = 0; i < 次数; i++) {
    const 随机 = () => (i + 0.5) / 次数;
    for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) {
      if (命中(攻, 守, '神识', 0, a, d, undefined, undefined, 随机).结果 !== '未命中') 成功++;
    }
  }
  return 成功 / (400 * 次数);
}

// 悟性每点贡献 0.2 分，保留小数直接比较，同分即可研读。
export function 参悟试算(悟性, 综合分, 门槛) {
  if (!非负整数(悟性) || !非负整数(综合分) || !Number.isSafeInteger(门槛))
    throw new RangeError('参悟参数无效');
  const 悟性修正 = 属性修正(悟性);
  const 研读分 = Math.round((综合分 + 悟性修正) * 10) / 10;
  const 还差 = Math.max(0, Math.round((门槛 - 研读分) * 10) / 10);
  return { 悟性修正, 研读分, 门槛, 还差, 达标: 研读分 >= 门槛 };
}

export function 读完收益(悟性, 技艺值) {
  if (!非负整数(悟性) || !非负整数(技艺值)) throw new RangeError('参悟参数无效');
  const 获取比例 = (悟性 + 5) / (悟性 + 10);
  return { 获取比例, 所得: Math.round(技艺值 * 获取比例) };
}

// 成长试算、人物生平和战外服用共用上限。只限制本次药力，不削减已有属性。
export function 洗髓上限(境界) {
  const k = 大境界.indexOf(境界);
  if (k < 2) throw new RangeError('筑基及以上才可洗髓');
  return 10 + 2 * k;
}
export function 洗髓试算(属性, 境界, 维度, 药力) {
  if (!五维.includes(维度) || !非负整数(属性?.[维度]) || !非负整数(药力))
    throw new RangeError('洗髓需指定一项五维与提升值');
  const 上限 = 洗髓上限(境界), 原值 = 属性[维度];
  const 所得 = Math.min(药力, Math.max(0, 上限 - 原值));
  return { 维度, 原值, 上限, 所得, 现值: 原值 + 所得 };
}

// 人物生成和离线成长曲线按进入新境、先洗髓后加点的顺序试算。
export function 突破五维(原值, 目标, 加点, 洗髓) {
  const k = 大境界.indexOf(目标);
  if (k < 2) throw new RangeError('五维加点始于筑基');
  if (!五维.every(key => 非负整数(原值[key]))) throw new RangeError('五维应为非负整数');
  const points = Object.entries(加点);
  if (!points.every(([key, n]) => 五维.includes(key) && 非负整数(n) && n <= 2)
    || points.reduce((s, [, n]) => s + n, 0) !== 5) throw new RangeError('共分配 5 点，单项至多 2 点');
  const 属性 = { ...原值 };
  const 参照值 = 洗髓上限(目标);
  const 洗髓所得 = 洗髓 == null ? 0 : 洗髓试算(属性, 目标, 洗髓.维度, 洗髓.提升值).所得;
  if (洗髓所得) 属性[洗髓.维度] += 洗髓所得;
  for (const [key, n] of points) 属性[key] += n;
  return { 属性, 参照值, 洗髓所得 };
}

// 两项分别用于 d20 对抗与绝对数值。判定分已经包含境界。
export function 技艺读数({ 大境界: 大, 小境界: 小 }, T) {
  return 技艺换算(层级(大, 小), T);
}
