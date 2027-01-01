import { 按量叠加 } from './status.mjs';

// 同一结算点先扣固定量，再按上限扣，最后按实时余量扣。回复也先固定后比例。
const 顺序 = { 固定: 0, 上限: 1, 当前: 2 };
const 固定损耗 = new Map([['中毒', '气血'], ['蚀灵', '灵气']]);

export function 周期项目(状态列表, 流血层数, B) {
  const items = [];
  function add(名称, 资源, 基准, 系数, 恢复 = false) {
    if (!系数) return;
    items.push({ 名称, 资源, 基准, 系数, 恢复, 顺位: (恢复 ? 3 : 0) + 顺序[基准] });
  }
  // F = N/(N+3B/10)。先乘基数再除，最后由周期效果量统一取整。
  function loss(名称, 基准, cap, n) {
    items.push({ 名称, 资源: '气血', 基准, 分子: cap * n, 分母: 100 * n + 30 * B, 恢复: false, 顺位: 顺序[基准] });
  }
  for (const { 状态: x, 战斗 } of 状态列表) {
    const { 名称, 层数 } = x;
    if (固定损耗.has(名称)) add(名称, 固定损耗.get(名称), '固定', 层数);
    else if (名称 === '灼烧') loss(名称, '上限', 30, 层数);
    else if (名称 !== '流血') {
      for (const 资源 of ['气血', '灵气']) {
        const key = (战斗 ? '每轮' : '每秒') + 资源;
        const raw = x.效果?.[key];
        if (raw == null) continue;
        const m = String(raw).trim().match(/^([+-]?\d+(?:\.\d+)?)(%(?:上限|当前)?)?$/);
        if (!m || !Number.isFinite(Number(m[1])) || (!m[2] && !Number.isSafeInteger(Number(m[1]))))
          throw new Error(key + ' 效果值无效');
        const v = Number(m[1]), 恢复 = v > 0;
        const 基准 = m[2] ? (m[2].slice(1) || (恢复 ? '上限' : '当前')) : '固定';
        add(名称, 资源, 基准, Math.abs(v) * (按量叠加(名称) ? 层数 : 1), 恢复);
      }
    }
  }
  if (流血层数) loss('流血', '当前', 40, 流血层数);
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  return items.sort((a, b) => a.顺位 - b.顺位 || cmp(a.资源, b.资源) || cmp(a.名称, b.名称)
    || (a.系数 ?? 0) - (b.系数 ?? 0));
}

export function 周期基础量(item, 当前) {
  const { 资源, 基准, 系数, 分子, 分母 } = item;
  if (基准 === '固定') return 系数;
  const base = 基准 === '上限' ? 当前[资源 + '上限'] : 当前[资源];
  return 分母 ? base * 分子 / 分母 : base * 系数 / 100;
}
