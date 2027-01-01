// 共用人物与战斗的数值尺度。B 为本次计算的境界基数，T 为含临时加值的熟练度。
import { 大境界, 熟练度倍率 } from '../balance/prices.mjs';
export const 五维 = ['悟性', '根骨', '气感', '机敏', '神魂'];

// 装备和功法只比较大境界。早期内嵌装备未标境界，仍可沿用。
export function 越阶(当前, 要求) {
  if (要求 == null || 当前 == null) return false;
  const a = 大境界.indexOf(当前), b = 大境界.indexOf(要求);
  if (a < 0 || b < 0) throw new Error('未知境界 ' + (a < 0 ? 当前 : 要求));
  return b > a;
}
export const 基数 = L => Math.round(10 ** L);
export const 技艺基数 = L => 基数(L) * 熟练度倍率;
export const 境界分 = L => Math.round(L * 5);
export const 技艺参考 = { 基础: 0.05, 兼修: 0.15, 专精: 0.4, 大师: 0.8 };
export const 属性修正 = x => (x - 10) / 5;

export function 技艺换算(L, T) {
  if (!Number.isSafeInteger(T) || T < 0) throw new RangeError('熟练度应为非负整数');
  const B = 基数(L);
  const t = T / 熟练度倍率;
  const 判定分 = Math.round(5 * Math.log10(B + 20 * t));
  const 威力加值 = Math.round(B * Math.log1p(t / B));
  return { L, B, 判定分, 威力加值 };
}

export function 分解修正(差值) {
  const 整分 = Math.floor(差值);
  return { 整分, 进位概率: 差值 - 整分 };
}

// 抵消两侧相同的小数。只给剩余小数的一侧一次进位机会，避免闪避影响整数攻击分和后续格挡。
export function 判定取整(攻, 守, 随机) {
  const a = Math.floor(攻), d = Math.floor(守);
  const 差 = Math.round(((攻 - a) - (守 - d)) * 1e10) / 1e10;
  if (!差) return [a, d];
  const 进位 = Math.abs(差) >= 1 || 随机() < Math.abs(差);
  return [a + Number(进位 && 差 > 0), d + Number(进位 && 差 < 0)];
}
