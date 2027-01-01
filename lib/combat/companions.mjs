import { 攻击技艺, 灵兽技艺, 傀儡参数 } from './rules.mjs';
import { 展开集群, 汇总集群 } from './groups.mjs';

const valid = n => Number.isSafeInteger(n) && n >= 0;
const slots = { 武器: '武器一', 护甲: '外套' };
import { 生产词条池, 工具技艺 } from './items.mjs';
const 生产技艺 = 工具技艺;
export function 匹配生产特长(伙伴, 技艺) {
  return 生产技艺.includes(技艺) && 伙伴.生产特长 === 技艺;
}

const resource = kind => kind === '傀儡' ? '结构损失' : '气血损失';
function essence(value) {
  if (!['金', '木', '水', '火', '土'].every(k => valid(value?.[k]))) throw new Error('五行精华不完整');
}

// 生物能力、机械参数只在参战时转换，存档无需保存六项技艺或人类装备栏。
function template(类别, u, 阵营) {
  const 持有 = { 功法: u.技能 ?? [], 物品: {}, 装备: {} };
  const 参战模板 = { 阵营, 装备栏: {} };
  const common = { 类别, 体型: u.体型 ?? '中型', 持有, ...(u.品质 !== undefined && { 品质: u.品质 }) };
  if (u.生产特长 !== undefined) {
    if (!生产技艺.includes(u.生产特长)) throw new Error('伙伴生产特长应为一项生产技艺');
    common.生产特长 = u.生产特长;
  }
  if (u.生产词条 !== undefined) {
    if (!u.生产特长 || !生产词条池.includes(u.生产词条)) throw Error('伙伴生产词条需要对应的生产特长');
    common.生产词条 = u.生产词条;
  }
  if (u.成长?.技能) {
    const types = u.成长.技能.map(t=>t.类型);
    if (types.length !== 持有.功法.length) throw new Error('技能模板与槽位数不符');
    common.战斗倾向 = [...new Set([...u.特长 ?? [], ...types.filter(k=>['幻术','阵法'].includes(k))])];
    common.运转功法 = Object.fromEntries(types.flatMap((k,i) =>
      ['心法','身法','护体'].includes(k) ? [[k,持有.功法[i]]] : []));
  }
  if (类别 === '傀儡') {
    essence(u.五行精华);
    const { 结构上限, 技艺, 属性值 } = 傀儡参数(u);
    return { 参战模板, 人物模板: {
      ...common, 五行精华: u.五行精华, 结构上限, 灵气容量: u.灵气容量,
      修炼进度: { 大境界: u.大境界, 小境界: '前期' },
      属性: { 根骨: 属性值, 机敏: 属性值, 神魂: 属性值 },
      技艺: { 战斗类: Object.fromEntries(Object.values(攻击技艺).map(k => [k, 技艺])) },
    } };
  }
  if (类别 !== '灵兽') throw new Error('未知单位类别');
  for (const part of [u.天然攻击, u.天然防御]) {
    if (!part?.名称) throw new Error('灵兽需要天然攻击和天然防御');
    essence(part.五行精华);
  }
  for (const [key, item] of Object.entries(u.外装 ?? {})) {
    if (u.数量 !== 1) throw new Error('请先提取佩戴外装的个体');
    const id = item.装备ID ?? item.名称;
    if (!Object.hasOwn(slots, key) || (item.物品ID === undefined && item.类型 !== (key === '武器' ? '武器' : '外套'))
      || !id || Object.hasOwn(持有.装备, id) || (item.来源 && item.来源 !== '正式'))
      throw new Error('灵兽外装无效');
    const { 名称, 装备ID, 已卸下, ...data } = item;
    持有.装备 = { ...持有.装备, [id]: data };
    if (!已卸下 && item.完整度 !== 0) 参战模板.装备栏[slots[key]] = key === '武器'
      ? { ...(装备ID ? { 装备ID } : { 名称 }), 参与防守: false } : id;
  }
  return { 参战模板, 人物模板: {
    ...common, 种族: u.种族, 寿元: u.寿元, 修炼进度: u.修炼进度, 属性: u.属性,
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

// 保留人物名和集群成员的 ID。只有发生冲突时才追加来源，原存档键保持不变。
export function 分配单位ID(state, name, source, count, reserved) {
  function taken(key) {
    if (reserved?.has(key) || [state.人物, state.参战, state.集群, state.阵法].some(x => x && key in x)) return true;
    // 集群在两轮之间是压缩的，仍需为展开后的成员保留 ID。
    const member = /^(.+)#([1-9]\d*)$/.exec(key);
    return member && Number(member[2]) <= state.集群?.[member[1]]?.数量;
  }
  function conflicts(id) {
    if (taken(id)) return true;
    if (Number.isSafeInteger(count) && count > 1) {
      for (let i = 1; i <= count; i++) if (taken(id + '#' + i)) return true;
    }
    return false;
  }
  if (!conflicts(name)) return name;
  const base = name + '@' + source;
  let id = base;
  for (let i = 2; conflicts(id); i++) id = base + '#' + i;
  return id;
}

// 返回结算副本，不修改原单位。同名时可直接传入本场约定的单位 ID。
export function 编入战况(state, { 名称: 原名, 类别, 单位, 阵营, 单位ID }) {
  const s = structuredClone(state);
  s.人物 ??= {};
  s.参战 ??= {};
  s.集群 ??= {};
  if (typeof 原名 !== 'string' || !原名.trim()) throw new Error('缺少单位名称');
  const group = 单位集群(类别, 单位, 阵营);
  const source = 单位.所在地点 != null ? '野外' : '临时';
  if (单位ID !== undefined && (typeof 单位ID !== 'string' || !单位ID.trim())) throw new Error('单位ID无效');
  const 名称 = 分配单位ID(s, 单位ID ?? 原名, source, 单位.数量);
  if (单位ID !== undefined && 名称 !== 单位ID)
    throw new Error('参战单位重名或缺少名称');
  // 有地点的单位沿用长期记录。临时遭遇只保留收服时需要的原始定义。
  const records = s.遭遇记录 ??= {};
  if (source === '野外' && Object.values(records).some(x =>
    x.来源 === '野外' && x.类别 === 类别 && x.名称 === 原名)) throw new Error('野外单位重复参战');
  const { 资源池, 个体分布, ...template } = 单位;
  records[名称] = source === '野外'
    ? { 来源: source, 名称: 原名, 类别, 数量: 单位.数量 }
    : { 来源: source, 名称: 原名, 类别, 单位: structuredClone(template) };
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
export function 战后单位({ 战况: state, 离群 = [] }, { 名称: 原名, 单位ID, 类别, 单位 }) {
  if (!state.结束) throw new Error('战斗中请保存当前战况');
  const matches = 单位ID ? [] : Object.entries(state.遭遇记录 ?? {}).filter(([, record]) =>
    record.名称 === 原名 && record.类别 === 类别);
  if (matches.length > 1) throw new Error('同名单位请指定单位ID');
  const 名称 = 单位ID ?? matches[0]?.[0] ?? 原名;
  let group = state.集群?.[名称];
  if (单位.数量 === 1 && !group && !离群.some(x=>x.集群===名称)) {
    const 人物 = state.人物[名称], 参战 = state.参战[名称];
    if (!人物 || !参战) throw new Error('无此参战单位');
    if (['死亡', '寿尽', '被俘获'].includes(参战.离场)) return null;
    group = 汇总集群([{ 人物, 参战 }]);
  }
  if (!group) {
    if (离群.filter(x => x.集群 === 名称 && x.人物.类别 === 类别).length === 单位.数量) return null;
    throw new Error('无此参战集群');
  }
  return 还原单位(group, 类别, 单位);
}

function 还原单位(group, 类别, 单位) {
  if (group.人物模板.类别 !== 类别) throw new Error('参战类别不符');
  const out = structuredClone(单位);
  if (类别 === '灵兽' && group.数量 === 1) out.寿元 = group.人物模板.寿元;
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
    const data = group.人物模板.持有.装备[item.装备ID ?? item.名称];
    if (!data) throw new Error('外装记录缺失');
    out.外装[key] = { ...(item.装备ID ? { 装备ID: item.装备ID } : { 名称: item.名称 }),
      ...data, ...(!equipped && { 已卸下: true }) };
  }
  return structuredClone(out);
}

// 独立个体不再占用原群的集火次数。保留成员原有伤势，不在拆分时重新均摊。
function 从成员还原(members, 类别, 原件) {
  if (!members.length) return null;
  const out = 还原单位(汇总集群(members, true), 类别, 原件);
  delete out.计入集火;
  if (out.个体分布?.length === 1 && !out.个体分布[0].常规状态) delete out.个体分布;
  return out;
}

// 从集群取一名可行动的成员，回写时只替换该成员。
export function 取独立单位(类别, 原件, 序号) {
  if (原件.数量 === 1) {
    if (序号 !== undefined && 序号 !== 1) throw new Error('成员序号无效');
    const 单位 = { ...原件 };
    delete 单位.计入集火;
    return { 单位, 余群: null, 回填: x => x };
  }
  const members = 展开集群(单位集群(类别, 原件, '待分配'));
  const index = 序号 === undefined ? Math.max(0, members.findIndex(x => !x.参战.离场)) : 序号 - 1;
  if (!Number.isSafeInteger(序号 ?? 1) || !members[index]) throw new Error('成员序号无效');
  const [one] = members.splice(index, 1);
  const 单位 = 从成员还原([one], 类别, 原件);
  return {
    单位,
    get 余群() { return 从成员还原(members, 类别, 原件); },
    回填(战后) {
      const rest = members.slice();
      if (战后) rest.splice(index, 0, ...展开集群(单位集群(类别, 战后, '待分配')));
      return 从成员还原(rest, 类别, 原件);
    },
  };
}

// 俘获按实际成员分给各接收人，保留伤势、外装和常规状态。原群由战后单位另行回写。
export function 分出俘获单位(result, id, { 名称, 类别, 单位, 主人 }) {
  const { 战况: state, 离群 = [] } = result;
  // 只在终局从原持有表或遭遇表扣除的这一刻收取遗骸。战败、收回、俘获都不算死亡。
  if (类别==='灵兽') {
    const 死亡=x=>x==='死亡'||x==='寿尽';
    const 数量=单位.数量===1&&state.参战[id]?Number(死亡(state.参战[id].离场)):
      离群.filter(x=>x.集群===id&&死亡(x.原因)).length;
    if (数量) (result.待收尸??=[]).push({名称,主人,单位,数量});
  }
  if (!state.俘虏?.length) return;
  const captured = 单位.数量 === 1 && state.参战[id]
    ? [{ 成员: id, 人物: state.人物[id], 参战: state.参战[id] }]
    : 离群.filter(x => x.集群 === id && x.原因 === '被俘获');
  for (const { 成员, 人物, 参战 } of captured) {
    if (参战.离场 !== '被俘获') continue;
    const 俘虏 = state.俘虏.find(x => x.名称 === 成员);
    const 新主 = 俘虏.接收人 ?? 俘虏.俘获者;
    const member = structuredClone({ 人物, 参战 });
    delete member.参战.离场;
    const pool = member.人物.资源池;
    pool.常规状态 = pool.常规状态.filter(x => x.名称 !== '被拘禁');
    const unit = 从成员还原([member], 类别, 单位);
    delete unit.所在地点;
    (result.待交付 ??= []).push({ 名称, 类别, 原主: 主人 ?? null, 新主, 单位: unit });
  }
}

const 野外表 = 类别 => 类别 === '灵兽' ? '野生灵兽' : '无主傀儡';

export function 回写遭遇单位(save, result) {
  for (const [id, record] of Object.entries(result.战况.遭遇记录 ?? {})) {
    const { 名称, 类别 } = record;
    const table = save[野外表(类别)];
    const 单位 = record.来源 === '野外' ? table?.[名称] : record.单位;
    if (!单位 || (record.来源 === '野外' && (!Object.hasOwn(table, 名称) || 单位.数量 !== record.数量)))
      throw new Error('野外单位缺失或数量变动 ' + 名称);
    分出俘获单位(result, id, { 名称, 类别, 单位 });
    if (record.来源 !== '野外') continue;
    const remaining = 战后单位(result, { 名称, 类别, 单位, 单位ID: id });
    if (remaining) table[名称] = remaining;
    else delete table[名称];
  }
}

// 所有原主完成扣减再交付，避免同名覆盖和双向俘获串写。
export function 交付俘获单位(save, result) {
  for (const item of result.待交付 ?? []) {
    const { 名称, 类别, 新主, 单位, 原主 } = item;
    const slot = result.战况.参战[新主];
    if (!slot || Object.hasOwn(result.战况.人物, 新主) || !Object.hasOwn(save.人物, 新主)
      || ['死亡', '寿尽'].includes(slot.离场)) {
      (result.待安置 ??= []).push(item);
      continue;
    }
    const bag = save.人物[新主].持有[类别] ??= {};
    let 入库名 = 名称;
    for (let i = 2; 入库名 in bag; i++) 入库名 = 名称 + '（' + i + '）';
    bag[入库名] = 单位;
    (result.易主 ??= []).push({ 名称, 类别, 原主, 新主, 入库名, 数量: 单位.数量 });
  }
  delete result.待交付;
}

// 仅在收服、转赠或放生已判定成功后调用。空主人对应野生灵兽或无主傀儡。
export function 转移归属(save, { 类别, 名称, 原主 = null, 新主 = null, 所在地点, 序号 }) {
  if (!['灵兽', '傀儡'].includes(类别) || 原主 === 新主) throw new Error('单位类别或归属无效');
  const result = structuredClone(save);
  const bag = owner => {
    if (owner === null) return result[野外表(类别)];
    return Object.hasOwn(result.人物, owner) && result.人物[owner].持有[类别];
  };
  const from = bag(原主), to = bag(新主);
  if (!from || !to || !Object.hasOwn(from, 名称) || 名称 in to) throw new Error('归属不存在、单位缺失或同名');
  if (新主 === null && !所在地点?.trim()) throw new Error('放归时须提供所在地点');
  let unit = from[名称];
  if (原主 !== null) {
    const p = result.人物[原主];
    if (Object.entries(result.战况?.出战记录 ?? {}).some(([id, x]) =>
      x.主人 === 原主 && x.类别 === 类别 && (x.原名 ?? id) === 名称)) throw new Error('参战单位须在战后转移');
    if (p.出战配置?.类别 === 类别 && p.出战配置.名称 === 名称) delete p.出战配置;
  }
  if (原主 === null && Object.values(result.战况?.遭遇记录 ?? {}).some(x =>
    x.来源 === '野外' && x.类别 === 类别 && x.名称 === 名称)) throw new Error('参战单位须在战后转移');
  if (新主 !== null) {
    const { 单位, 余群 } = 取独立单位(类别, unit, 序号);
    unit = 单位;
    if (余群) from[名称] = 余群;
    else delete from[名称];
  } else delete from[名称];
  if (新主 === null) unit.所在地点 = 所在地点;
  else delete unit.所在地点;
  to[名称] = unit;
  return result;
}
