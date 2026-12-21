import { 读取配装, 实际精华 } from './equipment.mjs';

// 数值试算区。所有比率均用百分点，五行精华按点数输入。
export const 参数 = {
  攻击倍率: 0.35, 符箓倍率: 0.2, 暴击倍率: 1.5, 克制倍率: 1.5,
  精准难度: 4, 留手难度: 2, 干扰难度: 3, 俘获难度: 12, 聚气比例: 0.2,
  集火指数: 0.5,
  徒手每点炼体倍率: 0.02,
  主动破甲倍率: 2,
  换伤命中扣分: 4, 换伤大成功: 18,
};
// 气血按百分数，空间以中型为 1。体型不影响围攻次数。
const 体型表 = {
  微型: { 气血: 70, 空间: 0.01, 范围命中: 4, 范围倍率: 1 },
  小型: { 气血: 85, 空间: 0.25, 范围命中: 2, 范围倍率: 1 },
  中型: { 气血: 100, 空间: 1, 范围命中: 0, 范围倍率: 1 },
  大型: { 气血: 110, 空间: 4, 范围命中: 0, 范围倍率: 1.1 },
  巨型: { 气血: 125, 空间: 16, 范围命中: 0, 范围倍率: 1.25 },
};
function 体型参数(体型 = '中型') {
  if (!Object.hasOwn(体型表, 体型)) throw new Error('未知体型 ' + 体型);
  return 体型表[体型];
}

export function 覆盖数量(范围, 数量, 体型) {
  if (!Number.isFinite(范围) || 范围 < 0 || !Number.isSafeInteger(数量) || 数量 < 0) throw new Error('范围或数量无效');
  return Math.min(数量, Math.max(1, Math.floor(范围 / 体型参数(体型).空间)));
}

export function 范围修正(体型) {
  const { 范围命中, 范围倍率 } = 体型参数(体型);
  return { 范围命中, 范围倍率 };
}

export function 有效攻击次数(人数) {
  if (!Number.isSafeInteger(人数) || 人数 < 0) throw new Error('集火人数无效');
  return Math.ceil(人数 ** 参数.集火指数);
}
const 大境界 = ['凡人', '炼气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘'];
const 分期 = ['前期', '中期', '后期'];
const 克制 = { 金: '木', 木: '土', 土: '水', 水: '火', 火: '金' };
export const 部位 = { 头部: ['头部'], 上身: ['外套', '上装', '内衣'], 下身: ['下装'], 足部: ['足部'] };
export const 攻击技艺 = { 近身: '炼体', 御物: '御物', 咒术: '咒法', 神识: '神识', 幻术: '幻术', 破阵: '阵法' };
export const clamp = (n, max) => Math.min(max, Math.max(0, n));
export const 基数 = L => Math.round(10 ** L);

// 试算。灵兽只记录按优先级排列的特长，境界分和技艺不会重复按 B 放大。
export function 灵兽技艺(修炼进度, 特长 = []) {
  const categories = Object.values(攻击技艺);
  if (!Array.isArray(特长) || 特长.length > 2 || new Set(特长).size !== 特长.length
    || 特长.some(k => !categories.includes(k))) throw new Error('灵兽特长应为至多两项不同的战斗技艺');
  const base = 2 + Math.floor(层级(修炼进度.大境界, 修炼进度.小境界));
  return Object.fromEntries(categories.map(k => [k, base + (特长[0] === k ? 2 : 特长[1] === k ? 1 : 0)]));
}

export function 傀儡参数({ 大境界, 品质, 体型, 五行精华, 灵气容量 }) {
  const Q = ['凡', '黄', '玄', '地', '天'].indexOf(品质);
  if (Q < 0 || !Number.isSafeInteger(灵气容量) || 灵气容量 < 0) throw new Error('傀儡品质或灵气容量无效');
  const L = 层级(大境界);
  const 结构上限 = Math.max(1, Math.floor((基数(L) + 五行精华.木) * (1 + Q / 4) * 体型参数(体型).气血 / 100));
  const 技艺 = 2 + Math.floor(L) + Math.floor(Q / 2);
  return { 结构上限, 技艺 };
}

export function 层级(大, 小 = '前期') {
  const n = 大境界.indexOf(大);
  if (n === 0) return 0;
  if (n < 0 || !分期.includes(小)) throw new Error('未知境界 ' + 大 + 小);
  return n + 分期.indexOf(小) / 5;
}

// 每个属性分固定、百分比两组，各自保留最强增益和最强减益。
export function 修正(原值, 字段, 来源) {
  let 增 = 0, 减 = 0, 增幅 = 0, 减幅 = 0;
  for (const entry of 来源) {
    const raw = entry?.效果?.[字段];
    if (raw == null) continue;
    const m = String(raw).trim().match(/^([+-]?\d+(?:\.\d+)?)(%?)$/);
    if (!m) throw new Error(字段 + ' 修正值无法解析 ' + raw);
    const n = Number(m[1]) * (entry.层数 ?? 1);
    if (m[2]) {
      增幅 = Math.max(增幅, n);
      减幅 = Math.min(减幅, n);
    } else {
      增 = Math.max(增, n);
      减 = Math.min(减, n);
    }
  }
  return Math.max(0, Math.floor(原值 * (100 + 增幅 + 减幅) / 100 + 增 + 减));
}

export function 状态(p) {
  return [...p.资源池.战斗状态, ...p.资源池.常规状态];
}

function 特效修正(术, 触发, n = 0) {
  return (术?.特殊效果 ?? []).filter(e => e.触发 === 触发 && e.修正).map(e => {
    // ×n 沿用状态的层数运算，原功法仍可由不同人物共享。
    const scales = e.数值.endsWith('×n');
    return { 效果: { [e.修正]: scales ? e.数值.slice(0, -2) : e.数值 }, 层数: scales ? n : 1 };
  });
}

export function 读数(p, 配置, 已学) {
  const { 大境界, 小境界 } = p.修炼进度;
  const L = 层级(大境界, 小境界);
  const B = 基数(L);
  const { 根骨, 气感, 机敏 } = p.属性;
  const puppet = p.类别 === '傀儡';
  const 气血上限 = puppet ? p.结构上限 : Math.max(1, Math.floor(B * (10 + 根骨) * 体型参数(p.体型).气血 / 1000));
  const 灵气上限 = puppet ? p.灵气容量 : Math.floor(B * (10 + 气感) / 10);
  const 气血 = Math.max(0, 气血上限 - p.资源池.气血损失);
  const 完整度 = Math.ceil(气血 * 100 / 气血上限);
  const 机体 = puppet && { 五行精华: p.五行精华, 完整度 };
  const 配装 = 读取配装(p.持有.装备, 配置, p.持有.物品);
  const 运转 = {};
  for (const [类, id] of Object.entries(p.运转功法 ?? {})) {
    if (!['心法', '护体', '身法'].includes(类)) throw new Error('无效运转槽 ' + 类);
    if (id === null) continue;
    const 术 = 已学.get(id);
    if (术?.类型 !== 类) throw new Error('运转功法不匹配 ' + id);
    运转[类] = 术;
  }
  if (配置.阵法?.已结阵) 运转.阵法 = 已学.get(配置.阵法.功法);
  const 常驻 = [p.体质, ...状态(p), ...配装.饰品, ...Object.values(运转).flatMap(术 => 特效修正(术, '运转时'))];
  const 修正源 = [...常驻, ...配装.战斗装备];
  const 遁速 = 状态(p).some(x => x.名称 === '致残') ? 0
    : 修正(Math.floor(B * (50 + 机敏) / 50) + (运转.身法?.基础数值.遁速 ?? 0), '遁速', 修正源);
  return {
    L, 气血上限, 灵气上限, 遁速,
    气血,
    ...(puppet && { 完整度 }),
    天然攻击: puppet ? { ...机体, 名称: '机体攻击' } : p.天然攻击,
    天然防御: puppet ? { ...机体, 名称: '机体' } : p.天然防御,
    全身甲: p.类别 === '灵兽' && 配装.按槽.get('外套'),
    灵气: Math.max(0, 灵气上限 - p.资源池.灵气损失),
    神魂: p.属性.神魂, 根骨,
    技艺: Object.fromEntries(Object.values(攻击技艺).map(k => [k, 修正(p.技艺.战斗类[k] ?? 0, k, 修正源)])),
    常驻, 修正源, 配装, 护体: 运转.护体,
  };
}

// 速度换算为 d20 的同量纲加值。L 的差异另计，不重复放大。
export const 境界分 = L => Math.round(L * 5);
export const 速度分 = v => Math.floor(v.遁速 * 5 / 基数(v.L));
export function 命中(攻, 守, 方式, 难度, 攻骰, 守骰, 阵法, 招式) {
  const 技艺 = 攻击技艺[方式];
  const 精神 = ['神识', '幻术'].includes(方式);
  const 基础 = 境界分(攻.L) + 攻.技艺[技艺] + (精神 ? 攻.神魂 : 0);
  const 攻加值 = 修正(基础, '命中', [...攻.修正源 ?? [], ...特效修正(招式, '出招时', 攻.消耗层数)])
    + (攻.范围命中 ?? 0) - (攻.以伤换伤 ? 参数.换伤命中扣分 : 0);
  const 防守 = 方式 === '破阵' ? 守.技艺.阵法 + (阵法?.坚韧度 ?? 0)
    : 阵法 ? 0 : 精神 ? 守.神魂 + 守.技艺[技艺] : 速度分(守);
  const 守基础 = 境界分(守.L) + 防守;
  const 守加值 = 守骰 === null ? 0 : 阵法 || 精神 ? 守基础 : 修正(守基础, '闪避', 守.修正源 ?? []);
  const 攻分 = 攻骰 + 攻加值, 守分 = 守骰 === null ? null : 守骰 + 守加值 + 难度;
  const 大成功 = 攻骰 >= (攻.以伤换伤 ? 参数.换伤大成功 : 20);
  let 结果;
  if (攻骰 === 1) 结果 = '未命中';
  else if (守骰 === 1 || (大成功 && 守骰 !== 20)) 结果 = '暴击';
  else if (守骰 === 20 && !大成功) 结果 = '未命中';
  else 结果 = 守分 === null || 攻分 > 守分 ? '命中' : '未命中';
  return { 攻骰, 攻加值, 攻分, 守骰, 守加值, 难度, 守分, 结果 };
}

export function 主五行(精华 = {}) {
  const 排名 = Object.keys(克制).sort((a, b) => (精华[b] ?? 0) - (精华[a] ?? 0));
  return (精华[排名[0]] ?? 0) === (精华[排名[1]] ?? 0) ? '混沌' : 排名[0];
}

// 徒手仅在本次近身出招时提供等效的金，不占用武器栏，也不能与拳套叠加。
export function 徒手威力(攻) {
  return Math.floor(基数(攻.L) * 攻.技艺.炼体 * 参数.徒手每点炼体倍率);
}

function 攻击读数({ 攻, 方式, 武器, 招式, 符箓 }) {
  if (方式 === '环境') {
    const 基础 = Math.max(1, Math.floor(基数(攻.L) * 参数.攻击倍率));
    return { 基础, 攻击: 基础, 穿透: 0, 灵穿: 0 };
  }
  const 武 = 武器 ? 实际精华(武器) : (方式 === '近身' ? { 金: 徒手威力(攻) } : {});
  const 术 = 招式?.基础数值 ?? {};
  const 攻源 = [...攻.常驻, 武器, ...(符箓 ? [招式] : 特效修正(招式, '出招时', 攻.消耗层数))];
  const 倍率 = 符箓 ? 参数.符箓倍率 : 参数.攻击倍率;
  const 基础 = Math.floor(基数(攻.L) * 倍率) + (武.金 ?? 0) + (术.伤害 ?? 0) + (符箓 ? 0 : 攻.技艺[攻击技艺[方式]]);
  const 攻击 = 修正(基础, '伤害', 攻源);
  const 穿透 = 方式 === '神识' ? 0 : 修正((武.火 ?? 0) + (术.穿透 ?? 0), '穿透', 攻源);
  const 灵穿 = 修正((武.水 ?? 0) + (术.灵穿 ?? 0), '灵穿', 攻源);
  return { 基础, 攻击, 穿透, 灵穿 };
}

export function 阵法伤害(参数表, 坚韧度) {
  const { 攻, 方式, 暴击 } = 参数表;
  if (方式 === '破阵') {
    const 原伤 = 基数(攻.L) + 攻.技艺.阵法;
    return { 原伤, 结算伤害: 原伤 };
  }
  const 原伤 = Math.floor(攻击读数(参数表).攻击 * (暴击 ? 参数.暴击倍率 : 1));
  return { 原伤, 结算伤害: 原伤 > 0 ? Math.max(1, Math.floor(原伤 / (1 + 坚韧度))) : 0 };
}

// 只算试值。破甲时第二次传入空防具，调用方只扣一次资源。
export function 伤害(args) {
  const { 守, 方式, 招式, 防具, 暴击, 符箓 } = args;
  const { 基础, 攻击, 穿透, 灵穿 } = 攻击读数(args);
  // 仅无外甲或外甲被穿透时读取本体。天然防御没有装备耐久和独立完整度。
  const 防御 = 防具 ?? 守.天然防御;
  const 甲 = 实际精华(防御), 护体 = 守.护体?.基础数值 ?? {};
  const 守源 = [...守.常驻, 防具];
  const 术式 = 方式 === '咒术' || 方式 === '环境';
  const 灵击 = 方式 === '神识';
  const 减免 = 灵击 ? 0 : 修正((甲.土 ?? 0) + (护体.减免 ?? 0), '减免', 守源);
  const 甲属性 = 主五行(防御?.五行精华);
  const 术属性 = 符箓 ? 主五行(招式.五行精华) : 招式?.五行;
  const 生克 = 术式 && 克制[术属性] === 甲属性 ? 参数.克制倍率 : 1;
  const 暴击倍率 = 暴击 ? 参数.暴击倍率 : 1;
  const 总伤 = Math.floor(Math.max(0, 攻击 - Math.max(0, 减免 - 穿透)) * 生克 * 暴击倍率 * (args.攻.范围倍率 ?? 1));
  const 耐久 = 防具 && !灵击 ? 修正(甲.木, '耐久', 守源) : null;
  const 试值 = { 基础, 攻击, 穿透, 减免, 甲属性, 术属性, 生克, 暴击倍率, 总伤, 耐久 };
  if (args.仅装备) return 试值;
  const 灵防 = 修正((甲.水 ?? 0) + (护体.灵防 ?? 0), '灵防', 守源);
  const 偏转率 = clamp(灵防 - 灵穿, 100);
  const 应偏转 = Math.floor(总伤 * 偏转率 / 100);
  const 偏转 = 守.灵气 >= 应偏转 ? 应偏转 : 0;
  return { ...试值, 灵穿, 灵防, 偏转率, 应偏转, 偏转, 气血伤害: 总伤 - 偏转 };
}

// 格挡器具与部位防具分别试算。每一步只用一件装备，穿透时回退至下一层。
export function 防守结算(args, 部位名, 攻分, 掷格挡骰, 指定装备) {
  const { 守, 方式 } = args;
  const { 按槽, 格挡, 格挡策略 } = 守.配装;
  const 部位装备 = 指定装备 ?? (守.全身甲 || 部位[部位名].map(k => 按槽.get(k)).find(Boolean));
  function 试算(项, 暴击 = args.暴击) {
    const 值 = 伤害({ ...args, 防具: 项?.装备, 暴击, 仅装备: !!指定装备 });
    return { 项, 防具: 项?.名称 ?? 守.天然防御?.名称 ?? null, 值, 穿透: 值.耐久 !== null && 值.总伤 > 值.耐久 };
  }
  const 原防具 = 试算(部位装备);
  const 直接承伤 = 原防具.穿透 && !指定装备 ? 试算() : 原防具;
  const 结果 = { 最终: 直接承伤, 破甲: 原防具.穿透 ? [原防具] : [] };
  if (!掷格挡骰 || !['近身', '御物', '咒术'].includes(方式) || 格挡策略 === '禁止' || !格挡.length) return 结果;

  const 可用 = 格挡.filter(x => x !== 指定装备);
  let 候选 = 可用.find(x => 格挡策略 === '优先' + x.槽);
  if (!候选) {
    // 自动格挡按普通命中预估，实际承伤保留暴击。定向破甲优先用能挡住攻击的另一件武器拦截。
    const 预估 = 试算(部位装备, false);
    let 最优 = 预估.穿透 && !指定装备 ? 试算(undefined, false).值 : 预估.值;
    for (const 项 of 可用) {
      const 当前 = 试算(项, false);
      if (当前.穿透) continue;
      const 值 = 当前.值;
      const 更优 = 指定装备
        ? 预估.穿透 && (!候选 || 值.耐久 - 值.总伤 > 最优.耐久 - 最优.总伤)
        : 值.气血伤害 < 最优.气血伤害 || (值.气血伤害 === 最优.气血伤害 && 值.偏转 < 最优.偏转);
      if (更优) {
        候选 = 项;
        最优 = 值;
      }
    }
  }
  if (!候选) return 结果;
  const 守骰 = 掷格挡骰();
  const 技艺 = Math.max(守.技艺.御物, 守.技艺.炼体);
  const 格挡分 = 守骰 + 境界分(守.L) + 技艺;
  结果.格挡 = { 装备: 候选.名称, 守骰, 技艺, 格挡分, 攻分, 成功: 格挡分 >= 攻分 };
  if (结果.格挡.成功) {
    if (指定装备) return { 最终: null, 破甲: [], 格挡: 结果.格挡 };
    const 实际 = 试算(候选);
    if (实际.穿透) 结果.破甲.unshift(实际);
    else return { 最终: 实际, 破甲: [], 格挡: 结果.格挡 };
  }
  return 结果;
}
