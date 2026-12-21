import { 攻击技艺, 灵兽技艺, 傀儡参数 } from './rules.mjs';
import { 展开集群, 汇总集群 } from './groups.mjs';

const valid = n => Number.isSafeInteger(n) && n >= 0;
const slots = { 武器: '武器一', 护甲: '外套' };
const 生产技艺 = ['炼器', '驯兽', '培育', '医术', '炼丹', '制符'];
export function 匹配生产特长(灵兽, 技艺) {
  return 生产技艺.includes(技艺) && 灵兽.生产特长 === 技艺;
}

const resource = kind => kind === '傀儡' ? '结构损失' : '气血损失';
function essence(value) {
  if (!['金', '木', '水', '火', '土'].every(k => valid(value?.[k]))) throw new Error('五行精华不完整');
}

// 生物能力、机械参数只在参战时转换，存档无需保存六项技艺或人类装备栏。
function template(类别, u, 阵营) {
  const 持有 = { 功法: u.技能 ?? [], 物品: {}, 装备: {} };
  const 参战模板 = { 阵营, 装备栏: {} };
  const common = { 类别, 体型: u.体型 ?? '中型', 持有 };
  if (类别 === '傀儡') {
    essence(u.五行精华);
    const { 结构上限, 技艺 } = 傀儡参数(u);
    return { 参战模板, 人物模板: {
      ...common, 五行精华: u.五行精华, 结构上限, 灵气容量: u.灵气容量,
      修炼进度: { 大境界: u.大境界, 小境界: '前期' },
      属性: { 根骨: 技艺, 机敏: 技艺, 神魂: 技艺 },
      技艺: { 战斗类: Object.fromEntries(Object.values(攻击技艺).map(k => [k, 技艺])) },
    } };
  }
  if (类别 !== '灵兽') throw new Error('未知单位类别');
  if (u.生产特长 !== undefined && !生产技艺.includes(u.生产特长)) throw new Error('灵兽生产特长应为一项生产技艺');
  for (const part of [u.天然攻击, u.天然防御]) {
    if (!part?.名称) throw new Error('灵兽需要天然攻击和天然防御');
    essence(part.五行精华);
  }
  for (const [key, item] of Object.entries(u.外装 ?? {})) {
    if (u.数量 !== 1) throw new Error('请先提取佩戴外装的个体');
    if (!Object.hasOwn(slots, key) || item.类型 !== (key === '武器' ? '武器' : '外套')
      || !item.名称 || Object.hasOwn(持有.装备, item.名称) || (item.来源 && item.来源 !== '正式'))
      throw new Error('灵兽外装无效');
    const { 名称, 已卸下, ...data } = item;
    持有.装备 = { ...持有.装备, [名称]: data };
    if (!已卸下 && item.完整度 !== 0) 参战模板.装备栏[slots[key]] = key === '武器' ? { 名称, 参与防守: false } : 名称;
  }
  return { 参战模板, 人物模板: {
    ...common, 种族: u.种族, 寿元: u.寿元, 修炼进度: u.修炼进度, 属性: u.属性,
    ...(u.生产特长 && { 生产特长: u.生产特长 }),
    天然攻击: u.天然攻击, 天然防御: u.天然防御, 技艺: { 战斗类: 灵兽技艺(u.修炼进度, u.特长) },
  } };
}

// 战外只存实际损失。机体沿用战斗内的受击流程，结构归零的成员保留位置、停止行动。
export function 单位集群(类别, unit, 阵营) {
  const u = structuredClone(unit);
  if (!valid(u.数量) || !u.数量 || !阵营) throw new Error('数量或阵营无效');
  const { 人物模板, 参战模板 } = template(类别, u, 阵营);
  const loss = resource(类别);
  const totals = { 气血损失: u.资源池[loss], 灵气损失: u.资源池.灵气损失 };
  if (!valid(totals.气血损失) || !valid(totals.灵气损失)) throw new Error('资源损失无效');
  const group = { 数量: u.数量, 人物模板, 参战模板, 资源池: totals };
  const puppet = 类别 === '傀儡';
  const limit = 人物模板.结构上限;
  if (u.个体分布) {
    group.个体分布 = u.个体分布.map(x => {
      if (puppet && (x[loss] > limit || x.灵气损失 > u.灵气容量)) throw new Error('傀儡资源损失越界');
      return {
        数量: x.数量, 气血损失: x[loss], 灵气损失: x.灵气损失,
        ...(x.序号 && { 序号: x.序号 }), ...(x.常规状态?.length && { 常规状态: x.常规状态 }),
        ...(puppet && x[loss] === limit && { 参战: { ...参战模板, 离场: '损坏' } }),
      };
    });
  } else if (puppet) {
    if (totals.气血损失 > limit * u.数量 || totals.灵气损失 > u.灵气容量 * u.数量)
      throw new Error('傀儡资源损失越界');
    if (totals.气血损失 === limit * u.数量) 参战模板.离场 = '损坏';
    else if (totals.气血损失 > (limit - 1) * u.数量) throw new Error('含停机傀儡的混合群需保留个体分布');
  }
  return group;
}

// 返回结算副本，不修改原单位。同名校验避免战后串写。
export function 编入战况(state, { 名称, 类别, 单位, 阵营 }) {
  const s = structuredClone(state);
  s.人物 ??= {};
  s.参战 ??= {};
  s.集群 ??= {};
  if (typeof 名称 !== 'string' || !名称.trim() || [s.人物, s.参战, s.集群].some(dict => 名称 in dict))
    throw new Error('参战单位重名或缺少名称');
  const group = 单位集群(类别, 单位, 阵营);
  if (单位.数量 === 1) {
    const [{ 人物, 参战 }] = 展开集群(group);
    if (参战.离场) throw new Error('损坏的傀儡需先维修');
    s.人物[名称] = 人物;
    s.参战[名称] = { ...参战, ...(单位.计入集火 && { 计入集火: true }) };
  } else {
    if (类别 === '傀儡' && group.资源池.气血损失 === group.数量 * group.人物模板.结构上限)
      throw new Error('傀儡全数损坏');
    s.集群[名称] = group;
  }
  return s;
}

// 调用方只取回持久化单位。普通遭遇随战况释放，不产生长期集群表。
export function 战后单位({ 战况: state, 离群 = [] }, { 名称, 类别, 单位 }) {
  if (!state.结束) throw new Error('战斗中请保存当前战况');
  let group = state.集群?.[名称];
  if (单位.数量 === 1) {
    const 人物 = state.人物[名称], 参战 = state.参战[名称];
    if (!人物 || !参战) throw new Error('无此参战单位');
    if (['死亡', '寿尽', '被俘获'].includes(参战.离场)) return null;
    group = 汇总集群([{ 人物, 参战 }]);
  }
  if (!group) {
    if (离群.filter(x => x.集群 === 名称 && x.人物.类别 === 类别).length === 单位.数量) return null;
    throw new Error('无此参战集群');
  }
  if (group.人物模板.类别 !== 类别) throw new Error('参战类别不符');
  const out = structuredClone(单位);
  const loss = resource(类别);
  out.数量 = group.数量;
  if (单位.数量 > 1 && out.数量 === 1) out.计入集火 = true;
  out.资源池 = { [loss]: group.资源池.气血损失, 灵气损失: group.资源池.灵气损失 };
  delete out.个体分布;
  if (group.个体分布) out.个体分布 = group.个体分布.map(x => ({
    数量: x.数量, [loss]: x.气血损失, 灵气损失: x.灵气损失,
    ...(x.序号 && { 序号: x.序号 }), ...(x.常规状态?.length && { 常规状态: x.常规状态 }),
  }));
  for (const [key, item] of Object.entries(out.外装 ?? {})) {
    const equipped = group.参战模板.装备栏[slots[key]];
    const data = group.人物模板.持有.装备[item.名称];
    if (!data) throw new Error('外装记录缺失');
    out.外装[key] = { 名称: item.名称, ...data, ...(!equipped && { 已卸下: true }) };
  }
  return structuredClone(out);
}

// 仅在收服、转赠或放生已判定成功后调用。空主人对应野生灵兽或无主傀儡。
export function 转移归属(save, { 类别, 名称, 原主 = null, 新主 = null, 所在地点 }) {
  if (!['灵兽', '傀儡'].includes(类别) || 原主 === 新主) throw new Error('单位类别或归属无效');
  const result = structuredClone(save);
  const bag = owner => {
    if (owner === null) return result[类别 === '灵兽' ? '野生灵兽' : '无主傀儡'];
    return Object.hasOwn(result.人物, owner) && result.人物[owner].持有[类别];
  };
  const from = bag(原主), to = bag(新主);
  if (!from || !to || !Object.hasOwn(from, 名称) || 名称 in to) throw new Error('归属不存在、单位缺失或同名');
  if (新主 === null && !所在地点?.trim()) throw new Error('放归时须提供所在地点');
  const unit = from[名称];
  if (原主 !== null) {
    const p = result.人物[原主];
    if (result.战况?.出战记录?.[名称]?.主人 === 原主) throw new Error('参战单位须在战后转移');
    if (p.出战配置?.类别 === 类别 && p.出战配置.名称 === 名称) delete p.出战配置;
  }
  delete from[名称];
  if (新主 === null) unit.所在地点 = 所在地点;
  else delete unit.所在地点;
  to[名称] = unit;
  return result;
}
