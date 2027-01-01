import { 读取装备 } from '../combat/items.mjs';
import { 越阶 } from '../growth/scales.mjs';

// 只取联动线索，不把人物原文、属性或背包交给生成请求。
export function 读取联动(名字, { 存档, 玩家名 }) {
  if (名字 === undefined) return;
  if (typeof 名字 !== 'string' || !名字.trim()) throw new Error('适配对象应为人物姓名，未关联时省略');
  const name = 名字 === '玩家' ? 玩家名 ?? 名字 : 名字;
  const 人物 = 存档?.人物 ?? {};
  if (!Object.hasOwn(人物, name)) throw new Error('找不到适配对象 ' + 名字);
  const p = 人物[name], slot = 存档.战况?.参战?.[name];
  const 提供 = new Set(), 需要 = new Set();
  function 检查(x) {
    if (!x || 越阶(p.修炼进度?.大境界, x.大境界)) return;
    if (x.消耗蓄力) {
      需要.add('蓄力');
      提供.add('消耗蓄力');
    }
    const 附着 = x.效果?.附加状态;
    if (typeof 附着 === 'string') 提供.add(附着);
    if (Array.isArray(附着)) for (const e of 附着) 提供.add(e.状态);
    const 解毒 = spec => ['全部', '中毒'].includes(spec?.状态);
    if (解毒(x.效果?.驱散)) 提供.add('驱散中毒');
    for (const e of x.特殊效果 ?? x.触发效果 ?? []) {
      if (解毒(e.驱散)) 提供.add('驱散中毒');
      if (typeof e.施加状态 === 'string') 提供.add(e.施加状态);
      if (e.获得蓄力 || e.每层蓄力) 提供.add('蓄力');
      if (e.吸血 || e.恢复气血) 提供.add('恢复气血');
      if (e.按层数) 需要.add(e.按层数);
      if (e.消耗印记) 需要.add('印记');
      if (e.引爆 || e.追加层数) 需要.add(e.条件.状态);
      if (e.引爆灼烧) 需要.add('灼烧');
      if (e.触发 === '获得蓄力后') 需要.add('蓄力');
      if (e.触发 === '恢复气血后') 需要.add('恢复气血');
    }
  }
  for (const id of p.持有?.功法 ?? []) 检查(存档.功法库?.[id]);
  const bag = p.持有?.装备 ?? {};
  for (const entry of Object.values((slot ?? p.战斗配装)?.装备栏 ?? {})) {
    const id = typeof entry === 'string' ? entry : entry?.装备ID ?? entry?.名称;
    if (Object.hasOwn(bag, id) && bag[id].完整度 !== 0) 检查(读取装备(bag[id], 存档.物品库 ?? {}));
  }
  const companion = slot ? 存档.战况.出战记录?.[slot.当前出战] : p.出战配置;
  if (companion?.类别 === '灵兽') 提供.add('灵兽');
  return { 提供, 需要 };
}

export function 抽取权重(模板, 倾向, 关联) {
  const 匹配 = 关联 && ((模板.需要 && 关联.提供.has(模板.需要)) || (模板.提供 && 关联.需要.has(模板.提供)));
  return (模板.倾向 === 倾向 ? 3 : 1) * (匹配 ? 3 : 1);
}
