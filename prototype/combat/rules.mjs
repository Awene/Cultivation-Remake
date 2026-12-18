// 数值试算区。所有比率均用百分点，五行精华按点数输入。
export const 参数 = {
  攻击倍率: 0.35, 符箓倍率: 0.2, 暴击倍率: 1.5, 克制倍率: 1.5,
  精准难度: 4, 留手难度: 2, 干扰难度: 3, 俘获难度: 12, 聚气比例: 0.2,
};
const 大境界 = ['凡人', '炼气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘'];
const 分期 = ['前期', '中期', '后期'];
const 克制 = { 金: '木', 木: '土', 土: '水', 水: '火', 火: '金' };
export const 部位 = { 头部: ['头部'], 上身: ['外套', '上装', '内衣'], 下身: ['下装'], 足部: ['足部'] };
export const 攻击技艺 = { 近身: '炼体', 御物: '御物', 咒术: '咒法', 神识: '神识', 幻术: '幻术', 破阵: '阵法' };
export const 槽位 = ['手持', '头部', '上装', '下装', '足部', '外套', '内衣', '饰品'];
export const clamp = (n, max) => Math.min(max, Math.max(0, n));
export const 基数 = L => Math.round(10 ** L);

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

function 特效修正(术, 触发) {
  return (术?.特殊效果 ?? []).filter(e => e.触发 === 触发).map(e => ({ 效果: { [e.修正]: e.数值 } }));
}

export function 读数(p, 配置, 已学) {
  const { 大境界, 小境界 } = p.修炼进度;
  const L = 层级(大境界, 小境界);
  const B = 基数(L);
  const { 根骨, 气感, 机敏 } = p.属性;
  const 气血上限 = Math.floor(B * (10 + 根骨) / 10);
  const 灵气上限 = Math.floor(B * (10 + 气感) / 10);
  const 已装备 = Object.entries(配置.装备栏).map(([槽, 名]) => {
    const 装备 = p.持有.装备[名];
    if (!槽位.includes(槽) || 装备?.类型 !== 槽) throw new Error('装备栏不匹配 ' + 槽 + ' / ' + 名);
    return 装备;
  });
  const 运转 = {};
  for (const [类, id] of Object.entries(p.运转功法 ?? {})) {
    if (!['心法', '护体', '身法'].includes(类)) throw new Error('无效运转槽 ' + 类);
    if (id === null) continue;
    const 术 = 已学.get(id);
    if (术?.类型 !== 类) throw new Error('运转功法不匹配 ' + id);
    运转[类] = 术;
  }
  if (配置.阵法?.已结阵) 运转.阵法 = 已学.get(配置.阵法.功法);
  const 常驻 = [p.体质, ...状态(p), ...Object.values(运转).flatMap(术 => 特效修正(术, '运转时'))];
  const 修正源 = [...常驻, ...已装备];
  const 遁速 = 状态(p).some(x => x.名称 === '致残') ? 0
    : 修正(Math.floor(B * (50 + 机敏) / 50) + (运转.身法?.基础数值.遁速 ?? 0), '遁速', 修正源);
  return {
    L, 气血上限, 灵气上限, 遁速,
    气血: Math.max(0, 气血上限 - p.资源池.气血损失),
    灵气: Math.max(0, 灵气上限 - p.资源池.灵气损失),
    神魂: p.属性.神魂, 根骨,
    技艺: Object.fromEntries(Object.values(攻击技艺).map(k => [k, 修正(p.技艺.战斗类[k] ?? 0, k, 修正源)])),
    常驻, 护体: 运转.护体,
  };
}

// 速度换算为 d20 的同量纲加值。L 的差异另计，不重复放大。
export const 境界分 = L => Math.round(L * 5);
export const 速度分 = v => Math.floor(v.遁速 * 5 / 基数(v.L));
export function 命中(攻, 守, 方式, 难度, 攻骰, 守骰, 阵法) {
  const 技艺 = 攻击技艺[方式];
  const 精神 = ['神识', '幻术'].includes(方式);
  const 攻加值 = 境界分(攻.L) + 攻.技艺[技艺] + (精神 ? 攻.神魂 : 0);
  const 防守 = 方式 === '破阵' ? 守.技艺.阵法 + (阵法?.坚韧度 ?? 0)
    : 阵法 ? 0 : 精神 ? 守.神魂 + 守.技艺[技艺] : 速度分(守);
  const 守加值 = 境界分(守.L) + 防守;
  const 攻分 = 攻骰 + 攻加值, 守分 = 守骰 + 守加值 + 难度;
  let 结果;
  if (攻骰 === 1) 结果 = '未命中';
  else if (守骰 === 1 || (攻骰 === 20 && 守骰 !== 20)) 结果 = '暴击';
  else if (守骰 === 20 && 攻骰 !== 20) 结果 = '未命中';
  else 结果 = 攻分 > 守分 ? '命中' : '未命中';
  return { 攻骰, 攻加值, 攻分, 守骰, 守加值, 难度, 守分, 结果 };
}

export function 主五行(精华 = {}) {
  const 排名 = Object.keys(克制).sort((a, b) => (精华[b] ?? 0) - (精华[a] ?? 0));
  return (精华[排名[0]] ?? 0) === (精华[排名[1]] ?? 0) ? '混沌' : 排名[0];
}

function 攻击读数({ 攻, 方式, 武器, 招式, 符箓 }) {
  const 武 = 武器?.五行精华 ?? {}, 术 = 招式?.基础数值 ?? {};
  const 攻源 = [...攻.常驻, 武器, ...(符箓 ? [招式] : 特效修正(招式, '出招时'))];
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
  const 甲 = 防具?.五行精华 ?? {}, 护体 = 守.护体?.基础数值 ?? {};
  const 守源 = [...守.常驻, 防具];
  const 术式 = 方式 === '咒术';
  const 灵击 = 方式 === '神识';
  const 减免 = 灵击 ? 0 : 修正((甲.土 ?? 0) + (护体.减免 ?? 0), '减免', 守源);
  const 甲属性 = 主五行(甲);
  const 术属性 = 符箓 ? 主五行(招式.五行精华) : 招式?.五行;
  const 生克 = 术式 && 克制[术属性] === 甲属性 ? 参数.克制倍率 : 1;
  const 暴击倍率 = 暴击 ? 参数.暴击倍率 : 1;
  const 总伤 = Math.floor(Math.max(0, 攻击 - Math.max(0, 减免 - 穿透)) * 生克 * 暴击倍率);
  const 耐久 = 防具 && !灵击 ? 修正(甲.木, '耐久', 守源) : null;
  const 灵防 = 修正((甲.水 ?? 0) + (护体.灵防 ?? 0), '灵防', 守源);
  const 偏转率 = clamp(灵防 - 灵穿, 100);
  const 应偏转 = Math.floor(总伤 * 偏转率 / 100);
  const 偏转 = 守.灵气 >= 应偏转 ? 应偏转 : 0;
  return { 基础, 攻击, 穿透, 减免, 甲属性, 术属性, 生克, 暴击倍率, 总伤, 耐久,
    灵穿, 灵防, 偏转率, 应偏转, 偏转, 气血伤害: 总伤 - 偏转 };
}
