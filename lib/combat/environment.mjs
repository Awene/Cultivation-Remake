import { 部位, 层级 } from './rules.mjs';

const 字段 = ['名称', '大境界', '小境界', '五行', '目标', '部位', '剩余轮数'];

export function 校验环境伤害(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) throw new Error('环境伤害应为事件对象');
  for (const key of Object.keys(event)) {
    if (!字段.includes(key)) throw new Error('环境伤害由境界计算，不接受字段 ' + key);
  }
  const { 名称, 大境界, 小境界, 五行, 目标 = '全场', 剩余轮数 = 1 } = event;
  if (typeof 名称 !== 'string' || !名称.trim()
    || (大境界 === '凡人' && 小境界 !== undefined && 小境界 !== '凡人')
    || (五行 !== undefined && !['金', '木', '水', '火', '土', '混沌'].includes(五行))
    || (event.部位 !== undefined && !Object.hasOwn(部位, event.部位))
    || (剩余轮数 !== null && (!Number.isSafeInteger(剩余轮数) || 剩余轮数 < 1)))
    throw new Error('环境伤害参数无效');
  if (目标 !== '全场' && 目标 !== '随机一人'
    && (!Array.isArray(目标) || !目标.length || 目标.some(x => typeof x !== 'string' || !x.trim())))
    throw new Error('环境目标应为全场、随机一人或单位名数组');
  层级(大境界, 小境界);
}

// 一次事件先选定所有受击者。指定集群时展开在场成员，和点名同一成员时只结算一次。
export function 环境目标(event, { names, groups, present, pick }) {
  const { 目标 = '全场' } = event;
  if (目标 === '全场') return names.filter(present);
  if (目标 === '随机一人') {
    const candidates = names.filter(present);
    return candidates.length ? [pick(candidates)] : [];
  }
  return [...new Set(目标.flatMap(name => groups.get(name) ?? [name]))].filter(present);
}
