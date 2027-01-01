// 人物生成的数值阶段。预设人物直接读取作者保存的结果，不经过这里重抽。
import { 大境界 } from '../balance/prices.mjs';
import { 种族参数, 种族身份, 五维偏向, 偏向权重 } from './races.mjs';
import { 层级 } from '../combat/rules.mjs';
import { 五行表 } from '../equipment/essence.mjs';
import { 五维, 先天总点, 先天单项上限, 突破五维 } from '../growth/curves.mjs';
import { 生成元阴元阳 } from './traits.mjs';
import { 生成体质, 体质参数 } from './physique.mjs';
import { 取样 } from '../crafting/names.mjs';

const 境界表 = new Map([[0, { 大境界: '凡人', 小境界: '凡人' }]]);
for (const 大 of 大境界.slice(1)) {
  for (const 小 of ['前期', '中期', '后期']) {
    境界表.set(层级(大, 小), { 大境界: 大, 小境界: 小 });
  }
}

export const 天资档位 = ['劣等', '普通', '精英', '天骄', '绝世'];
// 单位为百分数。绝世只由剧情明确指定。
export const 天资分布 = {
  凡人: [50, 45, 4.9, 0.1, 0],
  炼气: [35, 55, 9.5, 0.5, 0],
  筑基: [20, 60, 19, 1, 0],
  金丹: [10, 50, 37, 3, 0],
  元婴: [5, 35, 53, 7, 0],
  化神: [2, 23, 60, 15, 0],
  炼虚: [1, 14, 60, 25, 0],
  合体: [0, 10, 50, 40, 0],
  大乘: [0, 5, 35, 60, 0],
};

// 五灵根为剧情特例，随机池只抽一至四种属性。
const 灵根档位 = ['四灵根', '三灵根', '双灵根', '单灵根'];
export const 灵根分布 = {
  劣等: [95, 5, 0, 0],
  普通: [65, 30, 5, 0],
  精英: [10, 45, 40, 5],
  天骄: [0, 10, 50, 40],
  绝世: [0, 0, 10, 90],
};

const 体质档位 = 体质参数.properties.品阶.enum;
export const 体质分布 = {
  劣等: [95, 5, 0, 0],
  普通: [60, 35, 5, 0],
  精英: [15, 65, 19, 1],
  天骄: [0, 20, 70, 10],
  绝世: [0, 0, 30, 70],
};

// 开局试选页面展示的固定样例。人物生成走共享词条池。
export const 体质库 = {
  凡体: [{ 名称: '凡骨' }],
  灵体: [
    { 名称: '先天剑体', 效果: { 命中: '+1' } },
    { 名称: '通透玲珑心', 效果: { 精神抵抗: '+1' } },
  ],
  道体: [
    { 名称: '天雷殛体', 效果: { 遁速: '+8%' } },
    { 名称: '荒古圣体', 效果: { 受伤倍率: '-6%' } },
  ],
  仙体: [
    { 名称: '虚空幻灭体', 效果: { 闪避: '+2' } },
    { 名称: '不死不灭躯', 效果: { 受伤倍率: '-10%' } },
  ],
};

function 抽档(档位, 分布, 分位, 反向 = false) {
  const 点 = 100 * 分位;
  let 上界 = 0;
  for (let j = 0; j < 档位.length; j++) {
    const i = 反向 ? 档位.length - 1 - j : j;
    上界 += 分布[i];
    if (点 < 上界) return 档位[i];
  }
  throw new Error('概率表未覆盖该分位');
}

const 基础五行 = 五行表.filter(x => x !== '混沌');
function 抽灵根(天资, 倾向, 分位, 随机) {
  const 品阶 = 抽档(灵根档位, 灵根分布[天资], 分位);
  const 数量 = 灵根档位.length - 灵根档位.indexOf(品阶);
  const 五行 = 倾向 ? [倾向] : [];
  const 余项 = 基础五行.filter(x => x !== 倾向);
  while (五行.length < 数量) {
    const i = Math.floor(随机() * 余项.length);
    五行.push(余项.splice(i, 1)[0]);
  }
  return { 品阶, 五行 };
}

function 分点(总点, 上限, 随机, 偏向) {
  const 点数 = Object.fromEntries(五维.map(k => [k, 0]));
  const 可选 = [...五维];
  for (let i = 0; i < 总点; i++) {
    // 把额外权重放在末尾。每点仍只抽一次，达到单项上限后自动恢复均匀分配。
    const index = 可选.indexOf(偏向);
    const roll = 随机() * (可选.length + (index<0 ? 0 : 偏向权重-1));
    const j = roll>=可选.length ? index : Math.floor(roll);
    if (++点数[可选[j]] === 上限) 可选.splice(j, 1);
  }
  return 点数;
}

function 先天五维(天资, 品阶, 随机, 偏向) {
  const [下限, 上限] = 先天总点[品阶];
  const a = 随机(), b = 随机();
  const 取高概率 = 天资档位.indexOf(天资) / (天资档位.length - 1);
  const 分位 = 随机() < 取高概率 ? Math.max(a, b) : Math.min(a, b);
  const 总点 = 下限 + Math.floor(分位 * (上限 - 下限 + 1));
  return 分点(总点, 先天单项上限[品阶], 随机, 偏向);
}

// 供 DS 的人物生成工具复用。款式在宿主内部选择。
export const 人物根基参数 = {
  ...种族参数,
  L: { type: 'number', enum: [...境界表.keys()] },
  体质: 体质参数,
  天资: { type: 'string', enum: 天资档位 },
  五行倾向: { type: 'string', enum: 五行表 },
  元阴: { type: ['boolean', 'null'], description: '保有 true，已失 false，无 null。两项均省略则随机。' },
  元阳: { type: ['boolean', 'null'], description: '同元阴。只填一项时另一项按常规互补。' },
};

// 只生成根基。姓名、技艺、装备和生平由外层人物生成器处理。
export function 生成人物根基(请求, 环境 = {}) {
  if (!请求 || typeof 请求 !== 'object' || Array.isArray(请求)) throw new TypeError('请提供人物根基参数');
  for (const key of Object.keys(请求)) {
    if (!Object.hasOwn(人物根基参数, key)) throw new Error('人物根基不接受字段「' + key + '」');
  }
  const { L, 五行倾向 } = 请求;
  const 身份 = 种族身份(请求);
  const 偏向 = 五维偏向[身份.种族];
  if (!境界表.has(L)) throw new RangeError('L 取 0 或大境界 1～8 加 0、0.2、0.4');
  if (请求.天资 !== undefined && !天资档位.includes(请求.天资)) throw new Error('未知天资');
  if (五行倾向 !== undefined && !五行表.includes(五行倾向)) throw new Error('未知五行倾向');
  const 随机 = () => {
    const x = (环境.随机 ?? Math.random)();
    if (!Number.isFinite(x) || x < 0 || x >= 1) throw new RangeError('随机源应返回 [0, 1) 之间的数');
    return x;
  };

  const 境界 = { ...境界表.get(L) };
  const 天资 = 请求.天资 ?? 抽档(天资档位, 天资分布[境界.大境界], 随机());
  // 凡人不抽灵根。修士一半互补、一半独立；反向分位保留两张表各自的概率。
  const 灵根分位 = L === 0 ? undefined : 随机();
  const 灵根 = L === 0 ? { 品阶: '未检测', 五行: ['未知'] } : 抽灵根(天资, 五行倾向, 灵根分位, 随机);
  const 互补 = L !== 0 && 随机() < 0.5;
  const 默认品阶 = 抽档(体质档位, 体质分布[天资], 互补 ? 灵根分位 : 随机(), 互补);
  // 独立抽取体质，指定名称、词条或改变抽取次数均不扰动其余人物生成。
  const 体质 = 生成体质(请求.体质 === undefined ? {品阶:默认品阶} : 请求.体质, 取样(['体质',随机()]), 境界.大境界);
  const 品阶 = 体质.品阶;

  const 先天属性 = 先天五维(天资, 品阶, 随机, 偏向);
  let 属性 = { ...先天属性 };
  let 已洗髓 = false;
  for (let k = 2; k <= Math.floor(L); k++) {
    const 洗髓 = 环境.曾经洗髓 && k === Math.floor(L)
      ? { 维度: 五维.reduce((a,b) => 属性[a] <= 属性[b] ? a : b), 提升值: 2 } : undefined;
    const 成长 = 突破五维(属性, 大境界[k], 分点(5, 2, 随机, 偏向), 洗髓);
    属性 = 成长.属性;
    已洗髓 = 成长.洗髓所得 > 0;
  }
  Object.assign(体质, 生成元阴元阳(请求, 随机));
  return { ...身份, 境界, 天资, 灵根, 体质, 先天属性, 属性, ...(已洗髓 && { 已洗髓 }) };
}
