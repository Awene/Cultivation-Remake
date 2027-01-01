// 匿名成员共用模板。序号从 1 开始，稀疏记录先定位，其余按顺序填空。
const fields = ['气血损失', '灵气损失'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const equal = (a, b) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
};
const share = (sum, n, i) => Math.floor(sum / n) + Number(i < sum % n);
const memberName = (name, i) => name + '#' + (i + 1);

export function 展开集群(group) {
  const { 数量, 人物模板, 参战模板, 资源池, 个体分布 } = group;
  if (!count(数量) || !数量 || !人物模板 || !参战模板 || !fields.every(k => count(资源池?.[k])))
    throw new Error('集群模板、数量或资源总量无效');
  if (group.在场数量 !== undefined && !个体分布) throw new Error('战斗中缺少集群个体分布');
  if (个体分布 !== undefined && (!Array.isArray(个体分布)
    || 个体分布.some(x => !count(x.数量) || !x.数量 || !fields.every(k => count(x[k])))
    || 个体分布.reduce((n, x) => n + x.数量, 0) !== 数量
    || fields.some(k => 个体分布.reduce((n, x) => n + x[k] * x.数量, 0) !== 资源池[k])))
    throw new Error('集群个体分布与数量或资源总量不符');
  const order = new Array(数量);
  const records = 个体分布 ?? [{ 数量 }];
  for (const x of records) {
    if (x.序号 === undefined) continue;
    if (!Array.isArray(x.序号) || x.序号.length !== x.数量) throw new Error('成员序号数量无效');
    for (const id of x.序号) {
      if (!count(id) || id < 1 || id > 数量 || order[id - 1]) throw new Error('成员序号重复或越界');
      order[id - 1] = x;
    }
  }
  let cursor = 0;
  for (const x of records) {
    if (x.序号 !== undefined) continue;
    for (let i = 0; i < x.数量; i++) {
      while (order[cursor]) cursor++;
      order[cursor++] = x;
    }
  }
  const members = order.map((x, i) => {
    const pool = { 战斗状态: x.战斗状态 ?? [], 常规状态: x.常规状态 ?? [] };
    for (const k of fields) pool[k] = 个体分布 ? x[k] : share(资源池[k], 数量, i);
    return structuredClone({ 人物: { ...(x.人物 ?? 人物模板), 资源池: pool }, 参战: x.参战 ?? 参战模板 });
  });
  if (group.在场数量 !== undefined && members.filter(m => !m.参战.离场).length !== group.在场数量)
    throw new Error('集群在场数量与成员记录不符');
  return members;
}

// 首个成员可能恰好破甲，选择人数最多的配装作为模板。
function commonTemplate(members) {
  const counts = new Map();
  let best, max = 0;
  for (const { 人物, 参战 } of members) {
    const { 资源池, ...人物模板 } = 人物;
    const key = JSON.stringify([人物模板, 参战]);
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n > max) {
      best = { 人物模板, 参战模板: 参战 };
      max = n;
    }
  }
  return best;
}

// 战后仅同装备、同常规状态的同类成员均摊损失，整数余数逐个分配。
export function 汇总集群(members, 战斗中 = false) {
  if (!members.length) throw new Error('空集群无需保存');
  const { 人物模板, 参战模板 } = commonTemplate(members);
  const 资源池 = { 气血损失: 0, 灵气损失: 0 };
  const result = { 数量: members.length, 人物模板, 参战模板, 资源池 };
  const records = [], classes = new Map();
  let active = 0;
  for (const member of members) {
    const { 资源池: pool, ...person } = member.人物;
    const record = {};
    if (!member.参战.离场) active++;
    if (!equal(person, 人物模板)) record.人物 = person;
    if (!equal(member.参战, 参战模板)) record.参战 = member.参战;
    if (pool.常规状态.length) record.常规状态 = pool.常规状态;
    if (战斗中 && pool.战斗状态.length) record.战斗状态 = pool.战斗状态;
    if (!战斗中) {
      const key = JSON.stringify(record);
      if (!classes.has(key)) classes.set(key, []);
      classes.get(key).push(record);
    }
    for (const k of fields) {
      if (!count(pool[k]) || !count(资源池[k] + pool[k])) throw new Error('集群资源损失无效');
      资源池[k] += pool[k];
      record[k] = pool[k];
    }
    records.push(record);
  }
  if (战斗中) result.在场数量 = active;
  if (!战斗中 && classes.size === 1 && classes.has('{}')) return structuredClone(result);
  for (const list of classes.values()) {
    for (const k of fields) {
      const total = list.reduce((sum, x) => sum + x[k], 0);
      list.forEach((x, i) => { x[k] = share(total, list.length, i); });
    }
  }
  const entries = new Map();
  let largest;
  records.forEach((record, i) => {
    const key = JSON.stringify(record);
    if (!entries.has(key)) entries.set(key, { record, ids: [] });
    const entry = entries.get(key);
    entry.ids.push(i + 1);
    if (!largest || entry.ids.length > largest.ids.length) largest = entry;
  });
  const distinct = [...entries.values()];
  const sparse = distinct.some(({ ids }) => ids.at(-1) - ids[0] + 1 !== ids.length);
  result.个体分布 = distinct.map(entry => ({
    数量: entry.ids.length, ...entry.record,
    ...(sparse && entry !== largest && { 序号: entry.ids }),
  }));
  return structuredClone(result);
}

function 战外成员(group) {
  if (group.在场数量 !== undefined) throw new Error('战斗中保留成员序号，战后再拆分或合并');
  return 展开集群(group);
}

// 战外分群先分配余数再分组。提取个体继续计入集火，正式独立后再解除。
export function 拆分集群(group, 数量, 起始序号 = 1) {
  const members = 战外成员(group);
  if (!count(起始序号) || !起始序号 || !count(数量) || !数量 || 起始序号 - 1 + 数量 > members.length)
    throw new Error('拆分数量或起始序号无效');
  const selected = members.splice(起始序号 - 1, 数量);
  return { 分群: 汇总集群(selected), 剩余: members.length ? 汇总集群(members) : null };
}

export function 提取个体(group, 序号 = 1) {
  const { 分群, 剩余 } = 拆分集群(group, 1, 序号);
  const [个体] = 展开集群(分群);
  个体.参战.计入集火 = true;
  return { 个体, 剩余 };
}

export function 合并集群(a, b) {
  const source = x => {
    if (!x.人物 || !x.参战) return 战外成员(x);
    const { 计入集火, ...参战 } = x.参战;
    return [{ 人物: x.人物, 参战 }];
  };
  const members = [...source(a), ...source(b)];
  const { 资源池: _, ...expected } = members[0].人物;
  const setup = ({ 离场, ...other }) => other;
  for (const { 人物, 参战 } of members) {
    const { 资源池, ...data } = 人物;
    const broken = 人物.类别 === '傀儡' && 参战.离场 === '损坏' && 资源池.气血损失 === 人物.结构上限;
    if ((参战.离场 && !broken) || 资源池.战斗状态.length || !equal(setup(参战), setup(members[0].参战)) || !equal(data, expected))
      throw new Error('仅同模板、同阵营、同配装的战外成员可合并');
  }
  return 汇总集群(members);
}

// 集群只在结算副本内展开，独立人物和已展开的旧战况继续使用原有接口。
export function 展开参战集群(state) {
  const rosters = new Map();
  for (const [name, group] of Object.entries(state.集群 ?? {})) {
    if (!name.trim() || Object.hasOwn(state.人物, name) || Object.hasOwn(state.参战, name))
      throw new Error('集群名为空或与人物重名 ' + name);
    const members = 展开集群(group);
    const ids = [];
    members.forEach(({ 人物, 参战 }, i) => {
      const id = memberName(name, i);
      if (Object.hasOwn(state.人物, id) || Object.hasOwn(state.参战, id) || Object.hasOwn(state.集群, id))
        throw new Error('集群成员重名 ' + id);
      state.人物[id] = 人物;
      state.参战[id] = { ...参战, 集群: name };
      ids.push(id);
    });
    rosters.set(name, ids);
  }
  return rosters;
}

export function 收回参战集群(state, rosters) {
  const removed = [];
  for (const [name, ids] of rosters) {
    const members = [];
    for (const id of ids) {
      const { 集群, ...参战 } = state.参战[id];
      const 人物 = state.人物[id];
      delete state.人物[id];
      delete state.参战[id];
      if (state.结束 && ['死亡', '寿尽', '被俘获'].includes(参战.离场)) {
        removed.push({ 集群, 成员: id, 原因: 参战.离场, 人物, 参战 });
        continue;
      }
      // 停机的傀儡留在原群，和可用成员分别汇总，避免均摊结构损失后复原。
      if (state.结束 && 参战.离场 !== '损坏') delete 参战.离场;
      members.push({ 人物, 参战 });
    }
    if (members.length) state.集群[name] = 汇总集群(members, !state.结束);
    else delete state.集群[name];
  }
  return removed;
}
