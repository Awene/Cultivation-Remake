import { 读取配装, 实际精华 } from './equipment.mjs';
import { 种族加成 } from '../character/races.mjs';
import { 装备类型 } from './items.mjs';
import { 固定强度 } from './status.mjs';
import { 基数, 境界分, 技艺基数, 技艺参考, 技艺换算, 属性修正, 判定取整 } from '../growth/scales.mjs';
export { 基数, 境界分 };

// 数值试算区。所有比率均用百分点，五行精华按点数输入。
export const 参数 = {
  攻击倍率: 0.35, 符箓倍率: 0.2, 暴击倍率: 1.5, 克制倍率: 1.5,
  精准难度: 4, 留手难度: 2, 干扰难度: 3, 俘获难度: 12, 聚气比例: 0.2,
  集火指数: 0.5,
  徒手炼体倍率: 0.3,
  主动破甲倍率: 2,
  燃血判定: 2, 燃血倍率: 1.5,
  暴击门槛: 20, 换伤命中扣分: 4, 换伤暴击门槛: 18,
};
// 气血按百分数，空间以中型为 1。体型不影响围攻次数。
const 体型表 = {
  微型: { 气血: 70, 空间: 0.01, 闪避: 4, 范围命中: 4, 范围倍率: 1 },
  小型: { 气血: 85, 空间: 0.25, 闪避: 2, 范围命中: 2, 范围倍率: 1 },
  中型: { 气血: 100, 空间: 1, 闪避: 0, 范围命中: 0, 范围倍率: 1 },
  大型: { 气血: 110, 空间: 4, 闪避: -1, 范围命中: 0, 范围倍率: 1.1 },
  巨型: { 气血: 125, 空间: 16, 闪避: -2, 范围命中: 0, 范围倍率: 1.25 },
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
export const 部位 = { 头部: ['头部'], 上身: ['外套', '上装', '内衣'], 下身: ['下装', '袜装'], 足部: ['足部'] };
export const 攻击技艺 = { 近身: '炼体', 御物: '御物', 咒术: '咒法', 神识: '神识', 幻术: '幻术', 破阵: '阵法' };
export const 精神免疫 = (目标, 方式) => 目标?.类别 === '傀儡' && (方式 === '幻术' || 方式 === '神识');
export const clamp = (n, max) => Math.min(max, Math.max(0, n));
export const 基础寿耗 = L => Math.max(1, Math.floor(L));
export const 燃血加分 = 动作 => 动作.燃血 === true ? 参数.燃血判定 : 0;
const 燃血攻击 = (攻, 值) => 攻.燃血 === true ? Math.floor(值 * 参数.燃血倍率) : 值;

// 托管选招和实际扣费共用解析规则。
export function 读取消耗(item) {
  if (!item?.消耗) return;
  const match = item.消耗.match(/^(气血|灵气|寿命)[:：]\s*(\d+)$/);
  if (!match) throw new Error('无法识别消耗 ' + item.消耗);
  const 数量 = Number(match[2]);
  if (!Number.isSafeInteger(数量)) throw new Error('消耗超出整数范围');
  return { 资源: match[1], 数量 };
}

// 先合并同类标价，每种资源只取整一次。燃血由行动单独扣除。
export function 动作费用(v, 项目, n = 0) {
  const 费用 = { 气血: 0, 灵气: 0, 寿命: 0 };
  for (const item of 项目) {
    const part = 读取消耗(item);
    if (part) 费用[part.资源] += part.数量;
    if (item?.代价?.参数 === '额外耗血') 费用.气血 += item.代价.数值;
    if (item?.代价?.参数 === '额外耗灵') 费用.灵气 += item.代价.数值;
  }
  const 来源 = [...v.常驻, ...项目, ...项目.flatMap(x => 特效修正(x, '出招时', n))];
  for (const key of Object.keys(费用)) {
    if (费用[key]) 费用[key] = 修正(费用[key], '动作消耗', 来源);
  }
  return 费用;
}

// 十进制定点计算，避免 100 加价 10% 得到 111。
function 修正动作消耗(原值, 来源) {
  if (!Number.isSafeInteger(原值) || 原值 < 0) throw new Error('动作标价无效');
  let 单位 = 1n, 增 = 0n, 减 = 0n, 代价 = 0n;
  for (const entry of 来源) {
    const 独立 = entry?.装备代价?.参数 === '动作消耗';
    const raw = 独立 ? '+' + entry.装备代价.数值 + '%' : entry?.效果?.动作消耗;
    if (raw == null) continue;
    const match = String(raw).trim().match(/^([+-]?\d+)(?:\.(\d+))?%$/);
    if (!match) throw new Error('动作消耗只接受百分比');
    const 小数 = match[2] ?? '';
    const 精度 = 10n ** BigInt(小数.length);
    if (精度 > 单位) {
      增 *= 精度 / 单位;
      减 *= 精度 / 单位;
      代价 *= 精度 / 单位;
      单位 = 精度;
    }
    const 比例 = BigInt(match[1] + 小数) * (单位 / 精度) * BigInt(固定强度(entry) ? 1 : entry.层数 ?? 1);
    if (独立) 代价 += 比例;
    else if (比例 > 增) 增 = 比例;
    if (比例 < 减) 减 = 比例;
  }
  const 基准 = 100n * 单位, 实付 = 基准 + 增 + 减 + 代价;
  const 数量 = 实付 <= 0n ? 0 : Number((BigInt(原值) * 实付 + 基准 - 1n) / 基准);
  if (!Number.isSafeInteger(数量)) throw new Error('动作费用超出整数范围');
  return 数量;
}

// 试算。灵兽只记录按优先级排列的特长，境界分和技艺不会重复按 B 放大。
export function 灵兽技艺(修炼进度, 特长 = []) {
  const categories = Object.values(攻击技艺);
  if (!Array.isArray(特长) || 特长.length > 2 || new Set(特长).size !== 特长.length
    || 特长.some(k => !categories.includes(k))) throw new Error('灵兽特长应为至多两项不同的战斗技艺');
  const T0 = 技艺基数(层级(修炼进度.大境界, 修炼进度.小境界));
  return Object.fromEntries(categories.map(k => {
    const 比例 = 特长[0] === k ? 技艺参考.专精 : 特长[1] === k ? 技艺参考.兼修 : 技艺参考.基础;
    return [k, Math.round(T0 * 比例)];
  }));
}

export function 傀儡参数({ 大境界, 品质, 体型, 五行精华, 灵气容量 }) {
  const Q = ['凡', '黄', '玄', '地', '天'].indexOf(品质);
  if (Q < 0 || !Number.isSafeInteger(灵气容量) || 灵气容量 < 0) throw new Error('傀儡品质或灵气容量无效');
  const L = 层级(大境界);
  const 结构上限 = Math.max(1, Math.floor((基数(L) + 五行精华.木) * (1 + Q / 4) * 体型参数(体型).气血 / 100));
  const 技艺 = Math.round(技艺基数(L) * [0.15, 0.2, 0.25, 0.32, 0.4][Q]);
  return { 结构上限, 技艺, 属性值: 8 + Q };
}

export function 层级(大, 小 = '前期') {
  const n = 大境界.indexOf(大);
  if (n === 0) return 0;
  if (n < 0 || !分期.includes(小)) throw new Error('未知境界 ' + 大 + 小);
  return n + 分期.indexOf(小) / 5;
}

// 每个属性分固定、百分比两组，各自保留最强增益和最强减益。
export function 连续修正(原值, 字段, 来源) {
  let 增 = 0, 减 = 0, 增幅 = 0, 减幅 = 0;
  let 代价点数 = 0, 代价百分比 = 0;
  for (const entry of 来源) {
    if (entry?.装备代价?.参数 === 字段) {
      const n = entry.装备代价.数值;
      if (字段 === '命中' || 字段 === '闪避') 代价点数 += n;
      else 代价百分比 += 字段 === '受伤倍率' ? n : -n;
    }
    const raw = entry?.效果?.[字段];
    if (raw == null) continue;
    const m = String(raw).trim().match(/^([+-]?\d+(?:\.\d+)?)(%?)$/);
    if (!m) throw new Error(字段 + ' 修正值无法解析 ' + raw);
    if (字段 === '暴击门槛' && (m[2] || !Number.isInteger(Number(m[1])))) throw new Error('暴击门槛只接受整数点');
    const n = Number(m[1]) * (固定强度(entry) ? 1 : entry.层数 ?? 1);
    if (m[2]) {
      增幅 = Math.max(增幅, n);
      减幅 = Math.min(减幅, n);
    } else {
      增 = Math.max(增, n);
      减 = Math.min(减, n);
    }
  }
  return Math.max(0, 原值 * (100 + 增幅 + 减幅 + 代价百分比) / 100 + 增 + 减 - 代价点数);
}

// 固定值和百分比合并后才取整，临时修正不写回人物。
export function 实战熟练度(p, 技艺, 来源) {
  return Math.round(连续修正(p.技艺.战斗类[技艺] ?? 0, 技艺, 来源));
}

export function 修正(原值, 字段, 来源) {
  if (字段 === '动作消耗') return 修正动作消耗(原值, 来源);
  return Math.floor(连续修正(原值, 字段, 来源));
}

export function 状态(p) {
  return [...p.资源池.战斗状态, ...p.资源池.常规状态];
}

// 按实际命中的每名受击者独立结算。试算与实战共用，读取时不扣层。
export function 印记增伤(术, 层数) {
  if (!层数) return;
  const e = 术?.特殊效果?.find(x => x.消耗印记);
  if (!e) return;
  const n = e.消耗印记 === '全部' ? 层数 : e.消耗印记;
  if (n <= 层数) return { 层数:n, 效果:{ 伤害:'+' + e.每层增伤 + '%' } };
}

export function 特效修正(术, 触发, n = 0) {
  return (术?.特殊效果 ?? []).filter(e => e.触发 === 触发 && e.修正 && !e.条件).map(e => {
    // ×n 沿用状态的层数运算，原功法仍可由不同人物共享。
    const scales = e.数值.endsWith('×n');
    return { 效果: { [e.修正]: scales ? e.数值.slice(0, -2) : e.数值 }, 层数: scales ? n : 1 };
  });
}

export function 人物气血上限(p, B = 基数(层级(p.修炼进度.大境界, p.修炼进度.小境界))) {
  return Math.max(1, Math.floor(B * (10 + p.属性.根骨) * 体型参数(p.体型).气血 / 1000));
}

// 战内外共用。回复到上限时丢弃自然恢复不足一点的进度，不能带到下次受伤。
export function 恢复资源(pool, key, amount) {
  const loss = key + '损失';
  const actual = Math.min(pool[loss], amount);
  pool[loss] -= actual;
  if (!pool[loss] && pool.恢复余量) {
    delete pool.恢复余量[key];
    if (!Object.keys(pool.恢复余量).length) delete pool.恢复余量;
  }
  return actual;
}

export function 读数(p, 配置, 已学, 物品库, 阵法来源 = []) {
  const { 大境界, 小境界 } = p.修炼进度;
  const L = 层级(大境界, 小境界);
  const B = 基数(L);
  const { 根骨, 气感, 机敏 } = p.属性;
  const puppet = p.类别 === '傀儡';
  const 气血上限 = puppet ? p.结构上限 : 人物气血上限(p, B);
  const 灵气上限 = puppet ? p.灵气容量 : Math.floor(B * (10 + 气感) / 10);
  const 气血 = Math.max(0, 气血上限 - p.资源池.气血损失);
  const 完整度 = Math.ceil(气血 * 100 / 气血上限);
  const 机体 = puppet && { 五行精华: p.五行精华, 完整度 };
  const 配装 = 读取配装(p.持有.装备, 配置, p.持有.物品, 物品库, 大境界);
  const 运转 = {};
  for (const [类, id] of Object.entries(p.运转功法 ?? {})) {
    if (!['心法', '护体', '身法'].includes(类)) throw new Error('无效运转槽 ' + 类);
    if (id === null) continue;
    const 术 = 已学.get(id);
    if (术?.类型 !== 类) throw new Error('运转功法不匹配 ' + id);
    运转[类] = 术;
  }
  const 常驻 = [p.体质, ...状态(p), ...配装.饰品, ...阵法来源, ...Object.values(运转).flatMap(术 => 特效修正(术, '运转时'))];
  for (const 术 of Object.values(运转)) if (术.代价) 常驻.push({ 装备代价: 术.代价 });
  // 每件装备各计一次。武器额外扣费只由本次实际使用的武器收取。
  for (const { 装备 } of 配装.按槽.values()) {
    if (装备.代价 && !装备.代价.参数.startsWith('额外')) 常驻.push({ 装备代价: 装备.代价 });
  }
  const 修正源 = [...常驻, ...配装.战斗装备];
  const 遁速 = 状态(p).some(x => x.名称 === '致残') ? 0
    : 连续修正(B * (50 + 机敏) / 50 + (运转.身法?.基础数值.遁速 ?? 0), '遁速', 修正源);
  return {
    L, 气血上限, 灵气上限, 遁速, 灵根: p.灵根, 种族加成:种族加成(p),
    类别: p.类别, 体型闪避: puppet || p.类别 === '灵兽' ? 体型参数(p.体型).闪避 : 0,
    气血,
    ...(puppet && { 完整度, 结构上限: p.结构上限 }),
    天然攻击: puppet ? { ...机体, 名称: '机体攻击' } : p.天然攻击,
    天然防御: puppet ? { ...机体, 名称: '机体' } : p.天然防御,
    全身甲: p.类别 === '灵兽' && 配装.按槽.get('外套'),
    灵气: Math.max(0, 灵气上限 - p.资源池.灵气损失),
    神魂: p.属性.神魂, 根骨,
    技艺: Object.fromEntries(Object.values(攻击技艺).map(k => [k, 实战熟练度(p, k, 修正源)])),
    常驻, 修正源, 配装, 护体: 运转.护体,
  };
}

export const 速度分 = v => v.遁速 * 5 / 基数(v.L);
export const 技艺结果 = (单位, 技艺) => 技艺换算(单位.L, 单位.技艺[技艺] ?? 0);

export function 命中(攻, 守, 方式, 难度, 攻骰, 守骰, 阵法, 招式, 随机 = Math.random) {
  const 技艺 = 攻击技艺[方式];
  const 精神 = ['神识', '幻术'].includes(方式);
  const 进攻 = 连续修正(技艺结果(攻, 技艺).判定分, '命中', [...攻.修正源 ?? [], ...特效修正(招式, '出招时', 攻.消耗层数)])
    + (精神 ? 属性修正(攻.神魂) : 0) + 燃血加分(攻) + (攻.范围命中 ?? 0) - (攻.以伤换伤 ? 参数.换伤命中扣分 : 0);
  let 防守 = 0;
  if (守骰 !== null) {
    if (方式 === '破阵') 防守 = 技艺结果(守, '阵法').判定分 + (阵法?.坚韧度 ?? 0);
    else if (阵法) 防守 = 境界分(守.L);
    else if (精神) 防守 = 连续修正(技艺结果(守, 技艺).判定分, '精神抵抗', 守.修正源 ?? []) + 属性修正(守.神魂) + (守.种族加成?.精神抵抗 ?? 0);
    else 防守 = 连续修正(境界分(守.L) + 速度分(守) + (守.体型闪避 ?? 0), '闪避', 守.修正源 ?? []) + (守.种族加成?.闪避 ?? 0);
  }
  const [攻加值, 守加值] = 判定取整(进攻, 防守, 随机);
  const 攻分 = 攻骰 + 攻加值, 守分 = 守骰 === null ? null : 守骰 + 守加值 + 难度;
  const 门槛 = 攻.以伤换伤 ? 参数.换伤暴击门槛 : 参数.暴击门槛;
  const 暴击门槛 = Math.max(2, Math.min(20, 修正(门槛, '暴击门槛', 攻击来源({ 攻, 招式 }))));
  const 达到门槛 = 攻骰 >= 暴击门槛;
  let 结果;
  if (攻骰 === 1) 结果 = '未命中';
  else if (守骰 === 1 || (达到门槛 && 守骰 !== 20)) 结果 = '暴击';
  else if (守骰 === 20 && !达到门槛) 结果 = '未命中';
  else 结果 = 守分 === null || 攻分 > 守分 ? '命中' : '未命中';
  return { 攻骰, 攻加值, 攻分, 暴击门槛, 守骰, 守加值, 难度, 守分, 结果 };
}

export function 主五行(精华 = {}) {
  const 排名 = Object.keys(克制).sort((a, b) => (精华[b] ?? 0) - (精华[a] ?? 0));
  return (精华[排名[0]] ?? 0) === (精华[排名[1]] ?? 0) ? '混沌' : 排名[0];
}

// 水精华与其他精华等量增长，灵穿、灵防使用百分点。沿用炼气标尺，按装备大境界折算。
function 水系读数(装备, 水 = 0, 本体) {
  const L = 装备类型.includes(装备?.类型) ? 大境界.indexOf(装备.大境界) : Math.floor(本体?.L ?? 0);
  if (本体 && 本体.L > 1) return Math.round(水 * 10 / 基数(本体.L));
  return L > 1 ? Math.round(水 / 基数(L - 1)) : 水;
}

// 徒手仅在本次近身出招时提供等效的金，不占用武器栏，也不能与拳套叠加。
export function 徒手威力(攻) {
  return Math.round(技艺结果(攻, '炼体').威力加值 * 参数.徒手炼体倍率);
}

export function 攻击来源({ 攻, 武器, 招式, 符箓 }) {
  if (攻.出招源) return 攻.出招源;
  if (符箓) return [招式];
  return [...攻.常驻 ?? [], 武器, ...特效修正(招式, '出招时', 攻.消耗层数)];
}

export function 攻击读数({ 攻, 方式, 武器, 招式, 符箓 }) {
  // 单效物品的伤害已从全部词条预算换算，不再附赠基础咒术伤害。
  if (符箓 && 招式?.效果?.直接伤害) {
    const 基础 = 招式.效果.直接伤害;
    return { 基础, 攻击:基础, 穿透:0, 灵穿:0 };
  }
  if (方式 === '追加') {
    return { 基础: 招式.伤害, 攻击: 招式.伤害, 穿透: 0, 灵穿: 0 };
  }
  if (方式 === '环境') {
    const 基础 = Math.max(1, Math.floor(基数(攻.L) * 参数.攻击倍率));
    return { 基础, 攻击: 基础, 穿透: 0, 灵穿: 0 };
  }
  const 武 = 武器 ? 实际精华(武器) : (方式 === '近身' ? { 金: 徒手威力(攻) } : {});
  const 术 = 招式?.基础数值 ?? {};
  const 攻源 = 攻击来源({ 攻, 武器, 招式, 符箓 });
  const 倍率 = 符箓 ? 参数.符箓倍率 : 参数.攻击倍率;
  const 基础 = Math.floor(基数(攻.L) * 倍率) + (武.金 ?? 0) + (术.伤害 ?? 0) + (符箓 ? 0 : 技艺结果(攻, 攻击技艺[方式]).威力加值);
  const 攻击 = 燃血攻击(攻, 修正(基础, '伤害', 攻源));
  const 穿透 = 方式 === '神识' ? 0 : 修正((武.火 ?? 0) + (术.穿透 ?? 0), '穿透', 攻源);
  const 灵穿 = 修正(水系读数(武器, 武.水, 武器 === 攻.天然攻击 ? 攻 : null) + (术.灵穿 ?? 0), '灵穿', 攻源);
  return { 基础, 攻击, 穿透, 灵穿 };
}

export function 阵法伤害(参数表, 坚韧度) {
  const { 攻, 方式, 暴击 } = 参数表;
  const 攻源 = 攻击来源(参数表);
  const 倍率 = 暴击 ? 连续修正(参数.暴击倍率, '暴击倍率', 攻源) : 1;
  const 原伤 = 方式 === '破阵' ? 燃血攻击(攻, 基数(攻.L) + 技艺结果(攻, '阵法').威力加值) : Math.floor(攻击读数(参数表).攻击 * 倍率);
  const 扣减后 = 方式 === '破阵' || !原伤 ? 原伤 : Math.max(1, Math.floor(原伤 / (1 + 坚韧度)));
  return { 原伤, 结算伤害: 扣减后 && 修正(扣减后, '对阵法伤害', 攻源) };
}

// 只算试值。破甲时第二次传入空防具，调用方只扣一次资源。
export function 伤害(args) {
  const { 守, 方式, 招式, 防具, 暴击, 符箓 } = args;
  const { 基础, 攻击, 穿透, 灵穿 } = args.已见攻击 ?? 攻击读数(args);
  // 仅无外甲或外甲被穿透时读取本体。天然防御没有装备耐久和独立完整度。
  const 防御 = 防具 ?? 守.天然防御;
  const 甲 = 实际精华(防御), 护体 = 守.护体?.基础数值 ?? {};
  const 守源 = [...守.常驻, 防具];
  const 术式 = ['咒术', '环境', '追加'].includes(方式);
  const 灵击 = 方式 === '神识';
  const 减免 = 灵击 ? 0 : 修正((甲.土 ?? 0) + (护体.减免 ?? 0), '减免', 守源);
  const 甲属性 = 主五行(防御?.五行精华);
  const 术属性 = 符箓 ? 主五行(招式.五行精华) : 招式?.五行;
  const 攻源 = 攻击来源(args);
  const 生克 = 术式 && 克制[术属性] === 甲属性 ? 连续修正(参数.克制倍率, '五行克制倍率', [...攻源, ...守源]) : 1;
  const 暴击倍率 = 暴击 ? 连续修正(参数.暴击倍率, '暴击倍率', [...攻源, 防具]) : 1;
  const 受伤倍率 = 连续修正(1, '受伤倍率', 守源) * (灵击 ? 守.种族加成?.神识受伤倍率 ?? 1 : 1);
  const 总伤 = 精神免疫(守, 方式) ? 0 : Math.floor(Math.max(0, 攻击 - Math.max(0, 减免 - 穿透)) * 生克 * 暴击倍率 * (args.攻.范围倍率 ?? 1) * 受伤倍率);
  const 耐久 = 防具 && !灵击 ? 修正(甲.木, '耐久', 守源) : null;
  const 试值 = { 基础, 攻击, 穿透, 减免, 甲属性, 术属性, 生克, 暴击倍率, 受伤倍率, 总伤, 耐久 };
  if (args.仅装备) return 试值;
  const 灵防 = 修正(水系读数(防御, 甲.水, 防具 ? null : 守) + (护体.灵防 ?? 0), '灵防', 守源);
  const 偏转率 = clamp(灵防 - 灵穿, 100);
  const 应偏转 = Math.floor(总伤 * 偏转率 / 100);
  const 偏转代价 = 应偏转 && 修正(应偏转, '偏转灵气代价', 守源);
  const 偏转 = 守.灵气 >= 偏转代价 ? 应偏转 : 0;
  const 实扣灵气 = 偏转 ? 偏转代价 : 0;
  const 剩余 = 总伤 - 偏转;
  // 傀儡与人物共用总伤中的受伤倍率，偏转后再交由护盾吸收。
  return { ...试值, 灵穿, 灵防, 偏转率, 应偏转, 偏转代价, 偏转, 实扣灵气, 气血伤害:剩余 };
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
        : 值.气血伤害 < 最优.气血伤害 || (值.气血伤害 === 最优.气血伤害 && 值.实扣灵气 < 最优.实扣灵气);
      if (更优) {
        候选 = 项;
        最优 = 值;
      }
    }
  }
  if (!候选) return 结果;
  const 守骰 = 掷格挡骰();
  const 技艺 = Math.max(守.技艺.御物, 守.技艺.炼体);
  const 格挡分 = 守骰 + 修正(技艺换算(守.L, 技艺).判定分, '格挡判定', [...守.常驻, 候选.装备]);
  结果.格挡 = { 装备: 候选.名称, 守骰, 技艺, 格挡分, 攻分, 成功: 格挡分 >= 攻分 };
  if (结果.格挡.成功) {
    if (指定装备) return { 最终: null, 破甲: [], 格挡: 结果.格挡 };
    const 实际 = 试算(候选);
    if (实际.穿透) 结果.破甲.unshift(实际);
    else return { 最终: 实际, 破甲: [], 格挡: 结果.格挡 };
  }
  return 结果;
}

// 底价由交易系统提供，仅计本件的售价修正。完整度与持有者装备不参与。
export function 本物品售价(底价, 物品) {
  if (!Number.isSafeInteger(底价) || 底价 < 0) throw new Error('物品底价无效');
  return 修正(底价, '本物品售价', [物品]);
}
