import { 校验功法, 阵法维持费 } from './arts.mjs';
import { 层级, 修正, 基数 } from './rules.mjs';
import { 越阶, 技艺换算 } from '../growth/scales.mjs';

export function 注灵上限(v, skill = v.技艺.阵法, item) {
  return 修正(基数(v.L) + 技艺换算(v.L, skill).威力加值, '结阵注灵量', [...v.修正源, item]);
}

// 战况只保存阵法实例。维持栏位、目标与光环按轮重建，避免读档后重复施加。
export function 管理阵法(state, { names, learned, present, random, stats, log, emit }) {
  const { 参战, 人物, 功法库 = {} } = state;
  const table = state.阵法 ?? {};
  if (typeof table !== 'object' || Array.isArray(table)) throw new Error('战况.阵法应为实例表');
  const slots = new Map(), active = new Map(), auras = new Map(), used = new Set();
  const art = f => 功法库[f.功法];
  const entries = () => Object.entries(table);
  const get = id => Object.hasOwn(table,id) ? table[id] : undefined;
  const find = (team, key) => entries().find(([,f])=>f.阵营 === team && f.功法 === key && f.维持者.length)?.[0];
  let serial = 0;
  function create(阵营, 功法) {
    let id;
    do { id = '阵法_' + (state.已过轮数 ?? 0) + '_' + (++serial); }
    while (get(id) || used.has(id) || Object.hasOwn(参战,id) || Object.hasOwn(state.集群 ?? {},id));
    state.阵法 = table;
    table[id] = { 功法, 阵营, 维持者:[], 灵气:0, 已结阵:false };
    used.add(id);
    return id;
  }
  // 旧存档中阵法挂在个人身上。同阵营同功法的存量合并，充满即激活。
  for (const n of names) {
    const slot = 参战[n], old = slot.阵法;
    delete slot.阵法;
    if (!old || !present(n)) continue;
    if (越阶(人物[n].修炼进度.大境界,功法库[old.功法]?.大境界)) {
      log('境界不足', n + ' 无法维持越阶阵法', { 持有者:n, 功法:old.功法 });
      continue;
    }
    const id = find(slot.阵营,old.功法) ?? create(slot.阵营,old.功法);
    const f = get(id), cap = art(f).基础数值.灵气容量;
    f.维持者.push(n);
    f.灵气 = Math.min(cap,f.灵气 + old.灵气);
    f.已结阵 ||= old.已结阵 || f.灵气 === cap;
  }
  for (const [id,f] of entries()) {
    used.add(id);
    if (!id.trim() || Object.hasOwn(参战,id) || Object.hasOwn(state.集群 ?? {},id) ||
        !f || !Object.hasOwn(功法库,f.功法) || art(f).类型 !== '阵法') throw new Error('阵法ID或功法无效 ' + id);
    const 随行技能 = Array.isArray(f.维持者) && f.维持者.some(n=>['灵兽','傀儡'].includes(人物[n]?.类别));
    const spell = 校验功法(art(f),state.状态库,{随行技能});
    const cap = spell.基础数值.灵气容量;
    f.维持者 ??= [];
    // 清除旧档中越阶的维持者。原本有主的阵法不能因此变成环境阵法。
    if (Array.isArray(f.维持者) && f.维持者.length) {
      f.维持者 = f.维持者.filter(n => !越阶(人物[n]?.修炼进度?.大境界,spell.大境界));
      if (!f.维持者.length) {
        delete table[id];
        log('阵法消散', spell.名称 + ' 无人能维持', { 阵法ID:id, 原因:'境界不足' });
        continue;
      }
    }
    f.阵营 ??= 参战[f.维持者[0]]?.阵营 ?? '无主';
    f.灵气 ??= cap;
    f.已结阵 ??= !f.维持者.length || f.灵气 === cap;
    if (!Array.isArray(f.维持者) || typeof f.已结阵 !== 'boolean' || !Number.isSafeInteger(f.灵气)
        || f.灵气 <= 0 || f.灵气 > cap || (!f.已结阵 && f.灵气 === cap)
        || (!f.维持者.length && !f.已结阵)) throw new Error(id + ' 阵法或剩余灵气无效');
    if (f.维持者.length && find(f.阵营,f.功法) !== id) throw new Error('同阵营同功法只能合阵');
    for (const n of f.维持者) {
      if (!present(n) || 参战[n].阵营 !== f.阵营 || !learned.get(n).has(f.功法) || slots.has(n))
        throw new Error(n + ' 维持者不在场、未掌握功法或重复维持');
      slots.set(n,id);
    }
  }
  // 记录本轮开始时可选的目标，区分先手消阵和无效指令。
  const initial = new Map(entries().flatMap(([id,f]) => [id,...f.维持者].map(key=>[key,f.阵营])));
  function notify(id, event, ctx = {}) {
    const f = get(id);
    for (const n of [...f.维持者]) if (present(n)) emit(n,event,{...ctx, 招式:f.功法, 阵法ID:id});
  }
  function remove(id, reason, ctx) {
    const f = get(id);
    if (!f) return;
    active.delete(id);
    for (const n of f.维持者) slots.delete(n);
    delete table[id];
    if (!Object.keys(table).length) delete state.阵法;
    log('阵法消散', art(f).名称 + ' · ' + reason, { 阵法ID:id, 原因:reason });
    for (const n of f.维持者) if (present(n)) emit(n,'阵法消散后',{...ctx, 招式:f.功法, 阵法ID:id});
  }
  function withdraw(n) {
    const id = slots.get(n);
    if (!id) return false;
    const f = get(id);
    if (f.维持者.length === 1) remove(id,'无人维持');
    else {
      f.维持者.splice(f.维持者.indexOf(n),1);
      slots.delete(n);
    }
    return true;
  }
  function charge(n, key, amount) {
    const team = 参战[n].阵营;
    const id = find(team,key) ?? create(team,key);
    const f = get(id), spell = art(f), cap = spell.基础数值.灵气容量;
    if (!slots.has(n)) {
      slots.set(n,id);
      f.维持者.push(n);
    }
    f.灵气 += amount;
    const first = !f.已结阵 && f.灵气 === cap;
    if (first) f.已结阵 = true;
    log('结阵',spell.名称 + (amount ? ' 注入' + amount : ' 加入维持') + '，' + f.灵气 + '/' + cap,
      { 阵法ID:id, 功法:key, 注灵:amount, 灵气:f.灵气, 结成:first, 维持者:[...f.维持者] });
    if (first) notify(id,'阵法结成后');
  }
  function sources(n) {
    const result = [];
    for (const { id, source } of auras.get(n) ?? []) if (active.has(id)) result.push(source);
    const id = slots.get(n);
    if (id && active.has(id)) {
      const spell = art(get(id));
      if (spell.代价) result.push({ 装备代价:spell.代价 });
      // 旧版个人型被动定义仍只作用于维持者。
      for (const e of spell.特殊效果 ?? []) if (e.触发 === '运转时')
        result.push({ 效果: { [e.修正]:e.数值 } });
    }
    return result;
  }
  function targets(f, side, effects) {
    const neutral = f.阵营 === '无主';
    const friends = side === '友方';
    const pool = names.filter(n => present(n) && (neutral || (参战[n].阵营 === f.阵营) === friends));
    const limit = art(f).基础数值.作用范围 ?? 1;
    const hp = effects.some(e=>e.恢复气血), mp = effects.some(e=>e.恢复灵气);
    if (hp || mp) {
      const need = n => {
        const v = stats(n);
        return Math.max(hp && 人物[n].类别 !== '傀儡' ? 1-v.气血/v.气血上限 : 0,
          mp && v.灵气上限 ? 1-v.灵气/v.灵气上限 : 0);
      };
      const scores = new Map(pool.map(n=>[n,need(n)]));
      pool.sort((a,b)=>scores.get(b)-scores.get(a));
    } else if (pool.length > limit) {
      for (let i=0;i<limit;i++) {
        const j = i+Math.floor(random()*(pool.length-i));
        [pool[i],pool[j]]=[pool[j],pool[i]];
      }
    }
    return pool.slice(0,limit);
  }
  function begin() {
    for (const [id,f] of entries()) {
      if (!f.已结阵) continue;
      const batch = [];
      active.set(id,batch);
      for (const side of ['友方','敌方']) {
        const effects = (art(f).特殊效果 ?? []).filter(e=>e.目标 === side);
        if (!effects.length) continue;
        const ids = targets(f,side,effects);
        for (const e of effects) {
          if (e.触发 === '阵法光环') {
            for (const n of ids) {
              if (!auras.has(n)) auras.set(n,[]);
              auras.get(n).push({id,source:{效果:{[e.修正]:e.数值}}});
            }
            log('阵法光环',art(f).名称 + ' · ' + e.修正 + e.数值,{阵法ID:id, 目标列表:ids, 修正:e.修正, 数值:e.数值});
          } else if (e.触发 === '阵法轮初') batch.push({e,ids});
        }
      }
      // 引爆统一放在附着之后，避免生成顺序改变联动。
      batch.sort((a,b)=>Number(!!a.e.引爆灼烧)-Number(!!b.e.引爆灼烧));
    }
  }
  function pulse(run, over) {
    for (const [id,batch] of active) {
      if (over()) break;
      for (const {e,ids} of batch) for (const n of ids) {
        if (active.has(id) && present(n)) run(id,art(get(id)),e,n);
      }
    }
  }
  function upkeep() {
    for (const id of active.keys()) {
      const f = get(id), spell = art(f);
      const cost = Math.min(f.灵气, 阵法维持费(spell));
      f.灵气 -= cost;
      log('维持阵法',spell.名称 + ' 灵气−' + cost + '，剩余 ' + f.灵气,{阵法ID:id, 实扣灵气:cost, 剩余灵气:f.灵气});
      if (!f.灵气) remove(id,'灵气耗尽');
    }
  }
  function guard(id) {
    const f = get(id), spell = art(f), L = 层级(spell.大境界);
    const self = active.has(id) ? (spell.特殊效果 ?? []).filter(e=>e.触发 === '阵法自身') : [];
    const base = spell.基础数值.坚韧度 + self.reduce((x,e)=>x+(e.坚韧度 ?? 0),0);
    const team = f.维持者.map(stats);
    const skill = team.length ? Math.max(...team.map(x=>x.技艺.阵法)) : 0;
    const 坚韧度 = team.length ? Math.max(...team.map(x=>修正(base,'阵法坚韧度',x.修正源))) : base;
    return { L, 技艺:{阵法:skill}, 修正源:[], 坚韧度, 反伤:self.find(e=>e.反伤)?.反伤 ?? 0 };
  }
  return { get, find, art, charge, withdraw, begin, pulse, upkeep, sources, guard, remove, notify,
    entries, active:id=>active.has(id), lost:(key,team)=>initial.has(key) && initial.get(key)!==team && !get(key) && !slots.has(key),
    slot:n=>slots.get(n), running:n=>active.has(slots.get(n)) && get(slots.get(n)).功法 };
}
