import { 编入战况, 战后单位, 分出俘获单位, 分配单位ID, 取独立单位 } from './companions.mjs';
import { 建立功法索引 } from './arts.mjs';

// 一名主人共用一个出战位。只在首次放出时从持有表取模板，整场保留同一份战斗数据。
export function 出战调度(state, { names, rosters, learned, validate, count, log, 保留名 }) {
  const { 人物, 参战 } = state;
  const members = name => rosters.get(name) ?? [name];

  // 旧战况可能已经展开了整群。保留原编号与伤势，其他成员按收回处理。
  function 统一出战位() {
    for (const id of Object.keys(state.出战记录 ?? {})) {
      const active = members(id).filter(n => !参战[n].离场);
      for (const n of active.slice(1)) {
        参战[n].离场 = '收回';
        count(n, -1);
      }
      if (active.length > 1) log('收回', id + ' 改为单体出战', { 收回: id, 保留: active[0] });
      if (!rosters.has(id)) delete 参战[id].计入集火;
    }
  }

  function prepare(主人, 类别, 原名) {
    if (!['灵兽', '傀儡'].includes(类别) || typeof 原名 !== 'string' || !原名.trim() ||
        !Object.hasOwn(人物[主人].持有[类别] ?? {}, 原名)) throw new Error('未持有指定单位');
    for (const [id, record] of Object.entries(state.出战记录 ?? {})) {
      if (record.主人 !== 主人 || record.类别 !== 类别 || (record.原名 ?? id) !== 原名) continue;
      if (参战[主人].当前出战 === id || !members(id).some(n => 参战[n].离场 === '收回'))
        throw new Error('该单位已出战或无法再战');
      return id;
    }
    const { 单位 } = 取独立单位(类别, 人物[主人].持有[类别][原名]);
    const 名称 = 分配单位ID(state, 原名, 主人, 单位.数量, 保留名);
    // 全部校验通过之后才动原栏位，避免替换失败造成旧单位离场。
    const temp = 编入战况({}, { 名称, 类别, 单位, 阵营: 参战[主人].阵营 });
    const index = 建立功法索引({ ...temp, 功法库: state.功法库, 状态库: state.状态库 });
    for (const id of index.keys()) validate(id, temp, index);
    for (const [id, arts] of index) {
      names.push(id);
      人物[id] = temp.人物[id];
      参战[id] = temp.参战[id];
      参战[id].离场 ??= '收回';
      learned.set(id, arts);
    }
    (state.出战记录 ??= {})[名称] = { 主人, 类别, ...(名称 !== 原名 && { 原名 }) };
    return 名称;
  }

  function withdraw(owner) {
    const name = 参战[owner].当前出战;
    if (!name) return;
    for (const id of members(name)) {
      if (参战[id].离场) continue;
      参战[id].离场 = '收回';
      count(id, -1);
    }
    delete 参战[owner].当前出战;
    return name;
  }

  function change(owner, action) {
    if (人物[owner].类别 || 参战[owner].集群) return log('无效', '仅独立人物可调度出战单位');
    if (action.类型 === '收回') {
      const old = withdraw(owner);
      return old ? log('收回', '收回' + old, { 收回: old }) : log('无效', '出战位为空');
    }
    let 名称;
    try {
      名称 = prepare(owner, action.类别, action.名称);
    } catch (error) {
      return log('无效', '放出失败 · ' + error.message);
    }
    const old = withdraw(owner);
    for (const id of members(名称)) {
      if (参战[id].离场 !== '收回') continue;
      delete 参战[id].离场;
      count(id, 1);
      break;
    }
    参战[owner].当前出战 = 名称;
    log('放出', (old ? '收回' + old + '，' : '') + '放出' + 名称, { 放出: 名称, ...(old && { 收回: old }) });
  }

  function leave(id) {
    const old = withdraw(id);
    if (old) log('收回', id + '离场，收回' + old, { 收回: old });
    const name = 参战[id].集群 ?? id;
    const owner = state.出战记录?.[name]?.主人;
    if (owner && 参战[owner].当前出战 === name && members(name).every(n => 参战[n].离场))
      delete 参战[owner].当前出战;
  }
  return { change, leave, 统一出战位 };
}

export function 回写出战单位(result) {
  const state = result.战况;
  for (const [id, { 主人, 类别, 原名: 名称 = id }] of Object.entries(state.出战记录 ?? {})) {
    const p = state.人物[主人];
    const bag = p.持有[类别];
    // 旧版已展开的群沿用原编号回写。新出战的单体只更新原持有表中对应的一员。
    const active = state.人物[id] && 取独立单位(类别, bag[名称]);
    const entry = { 名称, 主人, 类别, 单位: active ? active.单位 : bag[名称], 单位ID: id };
    分出俘获单位(result, id, entry);
    const after = 战后单位(result, entry);
    const unit = active ? active.回填(after) : after;
    if (unit) bag[名称] = unit;
    else {
      delete bag[名称];
      if (p.出战配置?.类别 === 类别 && p.出战配置.名称 === 名称) delete p.出战配置;
    }
    delete state.参战[主人].当前出战;
    delete state.参战[id];
    delete state.人物[id];
    delete state.集群?.[id];
  }
  delete state.出战记录;
}
