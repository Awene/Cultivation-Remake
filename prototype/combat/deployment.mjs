import { 编入战况, 战后单位 } from './companions.mjs';
import { 展开参战集群 } from './groups.mjs';
import { 建立功法索引 } from './arts.mjs';

// 一名主人共用一个出战位。只在首次放出时从持有表取模板，整场保留同一份战斗数据。
export function 出战调度(state, { names, rosters, groups, learned, validate, count, log }) {
  const { 人物, 参战 } = state;
  const members = name => rosters.get(name) ?? [name];

  function prepare(主人, 类别, 名称) {
    if (!['灵兽', '傀儡'].includes(类别) || typeof 名称 !== 'string' ||
        !Object.hasOwn(人物[主人].持有[类别] ?? {}, 名称)) throw new Error('未持有指定单位');
    const record = state.出战记录?.[名称];
    if (record) {
      if (record.主人 !== 主人 || record.类别 !== 类别) throw new Error('参战单位重名');
      if (!members(名称).some(id => 参战[id].离场 === '收回')) throw new Error('该单位已出战或无法再战');
      return;
    }
    // 全部校验通过之后才动原栏位，避免替换失败造成旧单位离场。
    const temp = 编入战况({}, { 名称, 类别, 单位: 人物[主人].持有[类别][名称], 阵营: 参战[主人].阵营 });
    const ids = 展开参战集群(temp).get(名称);
    const index = 建立功法索引({ ...temp, 功法库: state.功法库, 状态库: state.状态库 });
    for (const key of [名称, ...ids ?? []]) {
      if (key in 人物 || key in 参战 || groups.has(key)) throw new Error('参战单位重名 ' + key);
    }
    for (const id of index.keys()) validate(id, temp, index);
    if (ids) {
      (state.集群 ??= {})[名称] = temp.集群[名称];
      rosters.set(名称, ids);
      groups.set(名称, ids);
    }
    for (const [id, arts] of index) {
      names.push(id);
      人物[id] = temp.人物[id];
      参战[id] = temp.参战[id];
      参战[id].离场 ??= '收回';
      learned.set(id, arts);
    }
    (state.出战记录 ??= {})[名称] = { 主人, 类别 };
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
    const { 名称, 类别 } = action;
    try {
      prepare(owner, 类别, 名称);
    } catch (error) {
      return log('无效', '放出失败 · ' + error.message);
    }
    const old = withdraw(owner);
    for (const id of members(名称)) {
      if (参战[id].离场 !== '收回') continue;
      delete 参战[id].离场;
      count(id, 1);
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
  return { change, leave };
}

export function 回写出战单位(result) {
  const state = result.战况;
  for (const [名称, { 主人, 类别 }] of Object.entries(state.出战记录 ?? {})) {
    const p = state.人物[主人];
    const bag = p.持有[类别];
    const unit = 战后单位(result, { 名称, 类别, 单位: bag[名称] });
    if (unit) bag[名称] = unit;
    else {
      delete bag[名称];
      if (p.出战配置?.类别 === 类别 && p.出战配置.名称 === 名称) delete p.出战配置;
    }
    delete state.参战[主人].当前出战;
    delete state.参战[名称];
    delete state.人物[名称];
    delete state.集群?.[名称];
  }
  delete state.出战记录;
}
