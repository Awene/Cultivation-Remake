import { 基数 } from '../combat/rules.mjs';
import { 子类模板 } from './types.mjs';

const 元素 = ['金', '木', '水', '火', '土'];
export const 五行表 = [...元素, '混沌'];

// 试算标尺与额外词条预算分开。凡人至少分配五点，足以区分五行及混沌。
export const 精华总量 = (L, Q) => Math.round(Math.max(5, 基数(L)) * (1 + Q / 4));

function 抽主五行(排序, 随机) {
  let 余量 = 随机() * 排序.reduce((sum, x) => sum + x.权, 0);
  return (排序.find(x => (余量 -= x.权) < 0) ?? 排序.at(-1)).行;
}

export function 分配精华(参数, { 子类 }, 随机) {
  return 分配五行精华(参数, 子类模板[子类].精华, 随机);
}

export function 分配五行精华({ L, Q, 五行, 倾向 }, 权重, 随机) {
  const 总量 = 精华总量(L, Q);
  const 偏好 = { 进攻: '金火', 防御: '木土', 续航: '水', 控制: '水火', 辅助: '木水' }[倾向];
  const 排序 = 元素.map((行, i) => ({
    行, 权: 权重[i] * (偏好?.includes(行) ? 3 : 1) * (0.7 + 随机() * 0.6),
  })).sort((a, b) => b.权 - a.权);

  // 先锁定一项最高或两项并列最高。余量按权重取整，每步为后面的元素留出足够容量。
  const 混沌 = 五行 === '混沌';
  const 最高 = 混沌 ? 排序.slice(0, 2).map(x => x.行) : [五行 ?? 抽主五行(排序, 随机)];
  const 峰值 = Math.ceil(总量 * (混沌 ? 0.29 + 随机() * 0.06 : 0.34 + 随机() * 0.12));
  const 精华 = Object.fromEntries(元素.map(k => [k, 最高.includes(k) ? 峰值 : 0]));
  const 其余 = 排序.filter(x => !最高.includes(x.行));
  let 剩余 = 总量 - 最高.length * 峰值;
  let 总权 = 其余.reduce((sum, x) => sum + x.权, 0);
  for (const [i, { 行, 权 }] of 其余.entries()) {
    const 下限 = 剩余 - (其余.length - i - 1) * (峰值 - 1);
    const n = Math.max(下限, Math.min(峰值 - 1, Math.round(剩余 * 权 / 总权)));
    精华[行] = n;
    剩余 -= n;
    总权 -= 权;
  }
  return 精华;
}
