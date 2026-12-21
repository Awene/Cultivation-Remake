import {
  参数, 部位, 攻击技艺, 基数, 层级, 状态, 读数, 速度分, 境界分, 命中, 防守结算, 阵法伤害, 有效攻击次数, 覆盖数量, 范围修正,
} from './rules.mjs';
import { 展开参战集群, 收回参战集群 } from './groups.mjs';
import { 建立功法索引 } from './arts.mjs';
import { 出战调度, 回写出战单位 } from './deployment.mjs';
import { 环境目标, 校验环境伤害 } from './environment.mjs';
import { 选择进攻装备, 定位装备, 完整度损失, 损伤装备 } from './equipment.mjs';

const 攻击类型 = ['攻击', '精准', '留手', '破甲', '以伤换伤'];
const 打断蓄力 = ['失能', '眩晕', '疯狂'];
const 对敌 = [...攻击类型, '俘获', '干扰'];
const 行动限制 = ['失能', '眩晕', '沉默', '缴械', '疯狂', '迷惑', '恐惧'];
const 跳过 = { 类型: '跳过' };
const 对阵法 = a => a.目标类型 === '阵法' || a.方式 === '破阵';
const has = (p, name) => 状态(p).some(x => x.名称 === name);
const own = (map, key) => Object.hasOwn(map, key) ? map[key] : undefined;
function 效果数值(来源, key, min = -Infinity) {
  const n = Number(来源.效果?.[key] ?? 0);
  if (!Number.isSafeInteger(n) || n < min) throw new Error(key + ' 效果值无效');
  return n;
}

// 默认随轮数变化，同一轮读档重放保持一致。
export const 轮次种子 = (轮次, 初值 = 1) => (初值 + Math.imul(轮次, 0x9e3779b9)) >>> 0;

// 一次调用只消费一份指令。输入不变，调用方可丢弃本轮或用同一输入重放。
export function resolveRound(战况, 指令, { 种子 = 轮次种子(战况.已过轮数 ?? 0), 骰序 = [], 战斗事件, 玩家名, 玩家声明以伤换伤 } = {}) {
  if (战况.结束) throw new Error('战斗已经结束');
  if (!['切磋', '死斗'].includes(战况.类型)) throw new Error('战斗类型应为切磋或死斗');
  if (!Number.isInteger(种子)) throw new Error('种子必须为整数');
  const next = structuredClone(战况);
  if (next.环境伤害 !== undefined) {
    if (!Array.isArray(next.环境伤害)) throw new Error('战况.环境伤害应为事件数组');
    next.环境伤害.forEach(校验环境伤害);
  }
  const rosters = 展开参战集群(next);
  const { 参战, 人物 } = next;
  const names = Object.keys(参战);
  const groups = new Map();
  for (const id of names) {
    const team = 参战[id].集群;
    if (!team) continue;
    if (!groups.has(team)) groups.set(team, []);
    groups.get(team).push(id);
  }
  const events = [];
  const attemptedBlock = new Set();
  const usedGroupHazards = new Set();
  let actor = '', phase = '准备', seed = 种子 >>> 0, rolls = 0;
  const log = (事件, 文本, data = {}) => events.push({ 行动者: actor, 阶段: phase, 事件, 文本, ...data });
  const fail = msg => log('无效', msg);
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = array => array[Math.floor(random() * array.length)];
  function d20() {
    const n = rolls < 骰序.length ? 骰序[rolls] : Math.floor(random() * 20) + 1;
    rolls++;
    if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error('d20 必须为 1～20 的整数');
    return n;
  }

  const learned = 建立功法索引(next);
  const stats = n => 读数(人物[n], 参战[n], learned.get(n));
  const allies = (a, b) => 参战[a].阵营 === 参战[b].阵营;
  const present = n => Object.hasOwn(参战, n) && !参战[n].离场;
  // 失能限制行动和追击，胜负只看哪些阵营仍有人在场。
  const free = n => present(n) && !has(人物[n], '失能') && !has(人物[n], '眩晕');
  const teams = new Map();
  function count(n, delta) {
    const team = 参战[n].阵营;
    const size = (teams.get(team) ?? 0) + delta;
    if (size) teams.set(team, size);
    else teams.delete(team);
  }
  for (const n of names.filter(present)) count(n, 1);
  let stop;
  const over = () => !!stop || teams.size <= 1;
  const snapshot = () => Object.fromEntries(names.map(n => {
    const { L, 气血, 气血上限, 灵气, 灵气上限, 遁速, 完整度 } = stats(n);
    const body = 人物[n].类别 === '傀儡' ? { 结构: 气血, 结构上限: 气血上限, 完整度 }
      : { 气血, 气血上限, 寿命: 人物[n].寿元.寿命 };
    return [n, { L, ...body, 灵气, 灵气上限, 遁速,
      状态: 状态(人物[n]).map(x => x.名称), 蓄力: charge(n)?.层数 ?? 0, 离场: 参战[n].离场 }];
  }));
  function validate(n, state, index) {
    const p = own(state.人物, n), slot = state.参战[n];
    if (!p || slot.阵营 == null) throw new Error(n + ' 缺少人物或阵营');
    const stacks = p.资源池.常规状态.filter(x => x.名称 === '蓄力');
    if (stacks.length > 1 || stacks.some(x => !Number.isSafeInteger(x.层数) || x.层数 < 1))
      throw new Error(n + ' 的蓄力应为一条正整数层数的常规状态');
    if (!slot.离场 && p.资源池.常规状态.some(x => x.名称 === '被拘禁'))
      throw new Error(n + ' 被拘禁，解除拘禁后才能参战');
    slot.装备栏 ??= {};
    for (const k of ['气血损失', '灵气损失']) {
      if (!Number.isSafeInteger(p.资源池[k]) || p.资源池[k] < 0) throw new Error(n + ' 的' + k + '无效');
    }
    const v = 读数(p, slot, index.get(n));
    const lifespan = p.类别 === '傀儡' ? [] : [p.寿元?.寿命, p.寿元?.年龄];
    if (![v.气血, v.灵气, v.遁速, v.神魂, ...lifespan, ...Object.values(v.技艺)].every(Number.isFinite))
      throw new Error(n + ' 战斗数据不完整');
    if (!slot.离场 && (v.气血 <= 0 || (lifespan.length && p.寿元.寿命 <= p.寿元.年龄))) throw new Error(n + ' 已无参战能力');
  }
  for (const n of names) validate(n, next, learned);
  const deploy = 出战调度(next, { names, rosters, groups, learned, validate, count, log });
  if (!next.已过轮数) {
    for (const n of [...names]) {
      if (!present(n) || !人物[n].出战配置) continue;
      actor = n;
      deploy.change(n, 人物[n].出战配置);
    }
    actor = '';
  }
  if (over()) throw new Error('需要至少两个在场的敌对阵营');
  if (战斗事件) {
    const { 类型, 同意阵营, 求饶方, 接受方, 原因 } = 战斗事件;
    const agreed = list => Array.isArray(list) && [...teams.keys()].every(team => list.includes(team));
    if (类型 === '停战') {
      if (agreed(同意阵营)) stop = { 结束原因: '停战', 胜方: null };
      else log('停战', '尚有阵营未同意停战');
    } else if (类型 === '求饶') {
      if (!teams.has(求饶方)) throw new Error('求饶方不在场');
      const others = [...teams.keys()].filter(team => team !== 求饶方);
      if (Array.isArray(接受方) && agreed([求饶方, ...接受方]))
        stop = { 结束原因: '求饶获准', 求饶方, 胜方: others.length === 1 ? others[0] : null };
      else log('求饶', 求饶方 + '求饶，未获各方接受');
    } else if (类型 === '剧情中断' && typeof 原因 === 'string' && 原因.trim()) {
      stop = { 结束原因: '剧情中断', 原因, 胜方: null };
    } else throw new Error('战斗事件无效或缺少中断原因');
  }
  const elapsed = stop ? 0 : 1;
  // 放弃防御在开轮即生效，明确声明来自调用端，不能从攻击指令反推。
  let trading;
  for (const name of stop ? [] : Object.keys(指令)) {
    if (!Object.hasOwn(参战, name) && !groups.has(name)) throw new Error('非参战者 ' + name);
    const a = 指令[name]?.主要;
    if (a?.类型 !== '以伤换伤') continue;
    if (玩家声明以伤换伤 !== true || name !== 玩家名 || !free(name) || 人物[name].类别 || 参战[name].集群)
      throw new Error('以伤换伤仅限能行动且明确声明放弃防御的玩家');
    if (!['近身', '御物', '咒术', '神识'].includes(a.方式) || 对阵法(a))
      throw new Error('以伤换伤须选择伤害招式攻击单位');
    trading = name;
    log('以伤换伤', name + '本轮放弃闪避和格挡', { 目标: name });
  }
  if (!stop) for (const n of names) {
    if (charge(n) && 打断蓄力.some(k => has(人物[n], k))) spendCharge(n, '控制');
  }
  const before = snapshot();
  const order = stop ? [] : names.filter(present).sort((a, b) => before[b].遁速 - before[a].遁速);

  function leave(n, 原因) {
    if (present(n)) count(n, -1);
    参战[n].离场 = 原因;
    deploy.leave(n);
    人物[n].资源池.战斗状态 = [];
    delete 参战[n].阵法;
    log('离场', n + ' ' + 原因, { 目标: n, 原因 });
  }

  function hurt(n, damage, spare = false) {
    const { 气血 } = stats(n);
    const stop = spare || next.类型 === '切磋';
    const loss = Math.min(气血 - (stop ? 1 : 0), damage);
    人物[n].资源池.气血损失 += loss;
    if (damage >= 气血) leave(n, stop ? '落败' : 人物[n].类别 === '傀儡' ? '损坏' : '死亡');
    return loss;
  }

  function restore(n, key, value) {
    const pool = 人物[n].资源池;
    const amount = Math.min(pool[key + '损失'], value);
    pool[key + '损失'] -= amount;
    return amount;
  }

  function charge(n) {
    return 人物[n].资源池.常规状态.find(x => x.名称 === '蓄力');
  }

  function spendCharge(n, 原因, cost) {
    const old = charge(n);
    if (!old) return 0;
    const 消耗层数 = cost ?? old.层数;
    old.层数 -= 消耗层数;
    const 层数 = old.层数;
    if (!层数) {
      const pool = 人物[n].资源池;
      pool.常规状态 = pool.常规状态.filter(x => x !== old);
    }
    log('蓄力', `${n}·${原因} 消耗蓄力 ${消耗层数} 层，剩余 ${层数} 层`, { 目标: n, 原因, 消耗层数, 层数 });
    return 消耗层数;
  }

  function gainCharge(n) {
    if (打断蓄力.some(k => has(人物[n], k))) return;
    const old = charge(n);
    if (old) old.层数++;
    else 人物[n].资源池.常规状态.push({ 名称: '蓄力', 来源: '自身', 层数: 1, 剩余时间: null, 效果: {} });
    const 层数 = charge(n).层数;
    log('蓄力', n + '蓄力至 ' + 层数 + ' 层', { 目标: n, 层数 });
  }

  function apply(n, 名称, 来源 = actor, definition = own(next.状态库 ?? {}, 名称)) {
    if (名称 === '蓄力') return gainCharge(n);
    if (!definition) throw new Error('状态库未定义 ' + 名称);
    const group = '剩余轮数' in definition ? '战斗状态' : '常规状态';
    const list = 人物[n].资源池[group];
    const old = list.findIndex(x => x.名称 === 名称 && x.来源 === 来源);
    const entry = { 名称, 来源, 层数: 1, 效果: {}, ...structuredClone(definition) };
    if (old < 0) list.push(entry);
    else list[old] = entry;
    log('状态', n + ' 获得' + 名称, { 目标: n, 类别: group, 名称, 来源 });
    if (打断蓄力.includes(名称)) spendCharge(n, 名称);
  }

  // 每个集群成员各占一次行动机会。按实际承受者累计，换队名不重置次数。
  const focus = new Map();
  function joinFocus(n, field) {
    const unit = 参战[actor];
    if (!unit.集群 && !unit.计入集火) return true;
    const kind = field ? '阵法' : '人物';
    const key = JSON.stringify([unit.阵营, phase, n, kind]);
    if (!focus.has(key)) focus.set(key, {
      阵营: unit.阵营, 阶段: phase, 目标: n, 目标类型: kind, 参与数: 0, 出手数: 0,
    });
    const group = focus.get(key);
    group.参与数++;
    if (group.出手数 >= 有效攻击次数(group.参与数)) return false;
    group.出手数++;
    return true;
  }

  // 先验资，再判断是否实际出手。未轮到的集群成员不扣费、不消耗骰值。
  function pay(sources, burn = false, { reserveMana = 0, focusTarget, field } = {}) {
    const p = 人物[actor], v = stats(actor);
    const cost = { 气血: 0, 灵气: 0, 寿命: burn ? Math.max(1, Math.ceil(v.L)) : 0 };
    for (const item of sources) {
      if (!item?.消耗) continue;
      const match = item.消耗.match(/^(气血|灵气|寿命)[:：]\s*(\d+)$/);
      if (!match) throw new Error('无法识别消耗 ' + item.消耗);
      cost[match[1]] += Number(match[2]);
    }
    if (p.类别 === '傀儡' && (cost.寿命 || cost.气血)) {
      fail('傀儡无法燃血或支付气血、寿命');
      return false;
    }
    if (cost.气血 >= v.气血 || cost.灵气 + reserveMana > v.灵气) {
      fail('气血或灵气不足，未扣费');
      return false;
    }
    if (focusTarget !== undefined && !joinFocus(focusTarget, field)) return false;
    p.资源池.气血损失 += cost.气血;
    p.资源池.灵气损失 += cost.灵气;
    if (cost.寿命) p.寿元.寿命 -= cost.寿命;
    if (Object.values(cost).some(Boolean)) {
      const parts = Object.entries(cost).filter(([, v]) => v).map(([k, v]) => k + '−' + v);
      log('消耗', (burn ? '燃血 L+1，' : '') + parts.join('，'), { 消耗: cost });
    }
    return true;
  }

  function take(name) {
    const bag = 人物[actor].持有.物品;
    const count = --bag[name].数量;
    if (!count) delete bag[name];
    log('物品', name + ' −1，剩余 ' + count, { 物品: name, 剩余: count });
  }

  function target(action, confused = false) {
    let n = action.目标;
    if (confused) {
      n = pick(names.filter(x => x !== actor && present(x)));
      log('迷惑', '随机目标 ' + n);
    } else if (!Object.hasOwn(参战, n) && groups.has(n)) {
      const enemies = groups.get(n).filter(x => present(x) && !allies(actor, x));
      if (new Set(enemies.map(x => 参战[x].阵营)).size > 1) return;
      n = enemies[0];
    }
    if (!present(n) || (!confused && allies(actor, n))) return;
    if (对阵法(action) && (攻击类型.includes(action.类型) || action.类型 === '符箓')) return { n };
    return intercept(n, action);
  }

  function intercept(n, action) {
    const guards = 人物[n].资源池.战斗状态;
    for (const g of guards.filter(x => x.名称 === '被保护')) {
      if (!free(g.来源)) {
        guards.splice(guards.indexOf(g), 1);
      } else if (!allies(actor, n)) {
        if (action.类型 === '破甲') return { n, interceptor: g.来源 };
        return { n: g.来源, protectedName: n };
      }
    }
    return { n };
  }

  function afterDeflect(n, art) {
    for (const e of art?.特殊效果 ?? []) {
      if (e.触发 !== '偏转后') continue;
      for (const group of ['战斗状态', '常规状态']) {
        const list = 人物[n].资源池[group];
        const index = list.findIndex(x => x.名称 === e.移除状态);
        if (index < 0) continue;
        if (--list[index].层数 <= 0) list.splice(index, 1);
        log('偏转后', art.名称 + ' 移除一层' + e.移除状态, { 目标: n, 名称: e.移除状态 });
        break;
      }
    }
  }

  function commitWear(n, breaches, purpose) {
    for (const { 项, 值 } of breaches) {
      const loss = 完整度损失(值.总伤, 值.耐久, purpose === '损坏' ? 参数.主动破甲倍率 : 1);
      const change = 损伤装备(人物[n].持有, 参战[n].装备栏, 项, loss, purpose === '挑落');
      const text = change.状态 === '消失' ? '消失'
        : `完整度 ${change.原完整度}% → ${change.完整度}%，${change.状态}${change.卸下 ? '，已卸下并保留在原主背包' : ''}`;
      log('破甲', `${n}·${项.名称} 试算伤害 ${值.总伤} > 承力 ${值.耐久}，${text}`,
        { 目标: n, 破甲目的: purpose, 试算: 值, ...change });
    }
  }

  function suffer(n, pos, guard, defense, { spare, range, hazard } = {}) {
    const { 防具, 值: result } = defense.最终;
    const pool = 人物[n].类别 === '傀儡' ? '结构' : '气血';
    if (result.应偏转 > result.偏转) log('偏转失败', `${n} 需要灵气${result.应偏转}，仅余${guard.灵气}，伤害全部结算至${pool}`);
    人物[n].资源池.灵气损失 += result.偏转;
    const actual = hurt(n, result.气血伤害, spare);
    const prefix = hazard ? `${hazard.名称}(L=${hazard.L}) → ${n} ` : '';
    log(hazard ? '环境伤害' : '伤害', `${prefix}${pos}·${防具 ?? '无甲'} 攻击${result.攻击} 穿透${result.穿透} 减免${result.减免} ×生克${result.生克} ×暴击${result.暴击倍率}${range ? ' ×范围' + range : ''} = ${result.总伤}，灵气−${result.偏转}，${pool}−${actual}`,
      { 目标: n, 部位: pos, 防具, ...result, ['实扣' + pool]: actual, ...hazard });
    if (present(n) && result.偏转 > 0) afterDeflect(n, guard.护体);
    commitWear(n, defense.破甲);
  }

  function hazard(event) {
    const targets = 环境目标(event, { names, groups, present, pick });
    const L = 层级(event.大境界, event.小境界);
    for (const n of targets) {
      const guard = stats(n);
      const pos = event.部位 ?? pick(Object.keys(部位));
      const defense = 防守结算({ 方式: '环境', 攻: { L }, 守: guard, 招式: { 五行: event.五行 } }, pos);
      suffer(n, pos, guard, defense, { hazard: { 名称: event.名称, L } });
    }
    if (!targets.length) log('环境', event.名称 + '未波及在场单位');
  }

  function attack(a, { n, protectedName, interceptor }, talisman) {
    let mode = talisman ? '咒术' : a.方式;
    if (!Object.hasOwn(攻击技艺, mode)) return fail('未知攻击方式');
    const sunder = a.类型 === '破甲';
    const purpose = sunder ? a.破甲目的 ?? '损坏' : undefined;
    if (sunder && (!['近身', '御物', '咒术'].includes(mode) || !['损坏', '挑落'].includes(purpose)))
      return fail('破甲需选择近身、御物或咒术，目的为损坏或挑落');
    if (!sunder && (a.目标装备 !== undefined || a.目标位置 !== undefined || a.破甲目的 !== undefined))
      return fail('指定目标装备时请使用破甲意图');
    const usesGear = mode === '近身' || mode === '御物';
    let spell = talisman ?? learned.get(actor).get(a.功法);
    const kind = usesGear ? mode : 攻击技艺[mode];
    if (!talisman && a.功法 != null && spell?.类型 !== kind) return fail('未学此功法或类型不符');
    if (!usesGear && mode !== '破阵' && !spell) return fail('缺少攻击功法');
    if (mode === '幻术' && !spell.特殊效果?.length) return fail('叙事幻术请用「使用」');
    if (a.目标类型 != null && !(sunder ? ['装备'] : ['人物', '阵法']).includes(a.目标类型)) return fail('目标类型无效');
    if (mode === '破阵' && a.目标类型 === '人物') return fail('破阵需要阵法目标');
    const field = 对阵法(a) ? 参战[n].阵法 : undefined;
    if (对阵法(a) && !field) return fail('目标没有阵法');
    if (field && (mode === '幻术' || a.类型 === '精准')) return fail('阵法不适用幻术或部位攻击');
    const formation = field && learned.get(n).get(field.功法);
    if (a.类型 === '精准' && (!Object.hasOwn(部位, a.部位) || (mode === '神识' && a.部位 !== '头部')))
      return fail('精准部位无效');
    const v = stats(actor), guard = stats(n);
    const aimed = sunder ? 定位装备(guard.配装, a, 部位) : undefined;
    if (sunder && !aimed) return fail('目标装备与目标位置二选一，且须指向当前已装备的物品');
    const selected = usesGear ? 选择进攻装备(v.配装, mode, a.装备, pick) : undefined;
    if (a.装备 != null && !selected) return fail('指定装备不可用或缺少对应攻击动作');
    if (mode === '御物' && !selected) {
      mode = '近身';
      spell = undefined;
      log('改令', '未选用可御物的装备，改为' + (v.天然攻击?.名称 ?? '徒手近身'));
    }
    const weapon = selected?.装备 ?? (mode === '近身' ? v.天然攻击 : undefined);
    const motion = selected?.装备.攻击动作[mode] ?? (usesGear ? weapon?.名称 ?? '徒手' : undefined);
    const L = talisman ? 层级(talisman.大境界) : v.L + (a.燃血 ? 1 : 0);
    const atk = { ...v, L, 以伤换伤: a.类型 === '以伤换伤' };
    if (talisman) {
      atk.技艺 = { 咒法: 基数(L) };
      atk.常驻 = [];
      atk.修正源 = [];
    }
    const effects = talisman ? [] : spell?.特殊效果 ?? [];
    const cost = talisman ? undefined : spell?.消耗蓄力;
    const available = charge(actor)?.层数 ?? 0;
    const required = cost === '全部' ? available : cost ?? 0;
    if (required > available) return fail(`蓄力不足，需要 ${required} 层，现有 ${available} 层`);
    if (!pay([weapon, spell], a.燃血, { focusTarget: n, field })) return;
    if (cost !== undefined) atk.消耗层数 = spendCharge(actor, spell.名称, required);
    function finishAction() {
      if (effects.some(e => e.触发 === '动作后' && e.施加状态 === '蓄力')) gainCharge(actor);
    }
    if (interceptor) {
      log('保护', `${interceptor} 拦下了针对${n}·${aimed.名称}的破甲行动`,
        { 目标: n, 目标装备: aimed.名称, 保护者: interceptor });
      return finishAction();
    }
    if (protectedName) log('保护', n + ' 替 ' + protectedName + ' 承受本次行动');
    if (talisman) take(a.物品);
    const extra = sunder || a.类型 === '精准' ? 参数.精准难度 : a.类型 === '留手' ? 参数.留手难度 : 0;
    const range = !field && !talisman && !sunder && a.类型 !== '精准' ? spell?.基础数值?.攻击范围 : 0;
    if (!range) {
      impact(n, guard, atk);
      return finishAction();
    }

    // 范围只从原目标所属集群取人。保护者代受一击，不带入自己的队伍。
    const origin = protectedName ?? n;
    const group = 参战[origin].集群;
    const size = 人物[origin].体型 ?? '中型';
    const members = (groups.get(group) ?? [origin]).filter(id =>
      id !== actor && present(id) && allies(origin, id) && (人物[id].体型 ?? '中型') === size);
    const limit = 覆盖数量(range, members.length, size);
    const covered = [origin, ...members.filter(id => id !== origin).slice(0, limit - 1)];
    const begin = events.length;
    const contacted = new Set();
    for (const id of covered) {
      const receiver = id === origin ? n : intercept(id, a).n;
      if (contacted.has(receiver) || !present(receiver)) continue;
      contacted.add(receiver);
      if (id !== origin && id !== receiver) log('保护', receiver + ' 替 ' + id + ' 承受本次行动');
      impact(receiver, stats(receiver), { ...atk, ...范围修正(人物[receiver].体型) });
    }
    const detail = events.slice(begin);
    const hits = detail.filter(e => e.事件 === '命中' && e.结果 !== '未命中');
    const states = new Map();
    for (const e of detail) {
      if (e.事件 !== '状态') continue;
      if (!states.has(e.名称)) states.set(e.名称, new Set());
      states.get(e.名称).add(e.目标);
    }
    const summary = {
      目标: group ?? origin, 功法: spell.名称, 攻击范围: range, 覆盖数量: covered.length,
      命中数量: hits.length, 暴击数量: hits.filter(e => e.结果 === '暴击').length,
      击杀数量: detail.filter(e => e.事件 === '离场' && e.原因 === '死亡').length,
      损坏数量: detail.filter(e => e.事件 === '离场' && e.原因 === '损坏').length,
      状态人数: Object.fromEntries([...states].map(([k, targets]) => [k, targets.size])),
      剩余在场: members.filter(present).length,
    };
    const outcome = summary.损坏数量 ? '损坏 ' + summary.损坏数量 : '击杀 ' + summary.击杀数量;
    log('范围', `${spell.名称} → ${summary.目标}，覆盖 ${covered.length}，命中 ${hits.length}，${outcome}`, summary);
    finishAction();

    function impact(n, guard, atk) {
      const noDodge = n === trading && !field && ['近身', '御物', '咒术'].includes(mode);
      const hit = 命中(atk, guard, mode, extra, d20(), noDodge ? null : d20(), formation?.基础数值, spell);
      const description = [selected?.名称, motion, spell?.名称 ?? a.物品].filter(Boolean).join('·');
      const label = aimed ? n + '·' + aimed.名称 : formation ? n + '·' + formation.名称 : n;
      const detail = mode === '破阵' ? '（含坚韧度' + formation.基础数值.坚韧度 + '）' : '';
      const defenseText = noDodge ? '放弃闪避' : `d20(${hit.守骰})+${hit.守加值}${detail}+${extra}=${hit.守分}`;
      log('命中', `${description || mode} → ${label}  d20(${hit.攻骰})+${hit.攻加值}=${hit.攻分} 对 ${defenseText}，${hit.结果}`,
        { 目标: n, 目标类型: sunder ? '装备' : field ? '阵法' : '人物', 方式: mode, 装备: selected?.名称 ?? null,
          ...(aimed && { 目标装备: aimed.名称, 目标位置: aimed.槽, 破甲目的: purpose }),
          ...(range && { 范围命中: atk.范围命中, 范围倍率: atk.范围倍率 }),
          ...(cost !== undefined && { 消耗层数: atk.消耗层数 }),
          攻击动作: motion, 意图: a.描述, L, ...hit });
      if (hit.结果 === '未命中') return;
      const args = { 攻: atk, 守: guard, 方式: mode, 武器: weapon, 招式: spell, 暴击: hit.结果 === '暴击', 符箓: !!talisman };
      if (field) {
        const { 坚韧度 } = formation.基础数值;
        const result = 阵法伤害(args, 坚韧度);
        const amount = Math.min(field.灵气, result.结算伤害);
        field.灵气 -= amount;
        log(mode === '破阵' ? '破阵' : '攻阵', `${label} 原伤${result.原伤}，坚韧度${坚韧度}，灵气−${amount}，剩余 ${field.灵气}`,
          { 目标: n, 阵法: field.功法, 坚韧度, ...result, 实扣灵气: amount, 剩余灵气: field.灵气 });
        if (!field.灵气) delete 参战[n].阵法;
        return;
      }
      if (mode !== '幻术') {
        const pos = aimed?.槽 ?? (mode === '神识' ? '头部' : a.类型 === '精准' ? a.部位 : pick(Object.keys(部位)));
        const canBlock = n !== trading && !attemptedBlock.has(n) && free(n) && !has(人物[n], '缴械');
        const defense = 防守结算(args, pos, hit.攻分, canBlock ? d20 : null, aimed);
        const block = defense.格挡;
        if (block) {
          attemptedBlock.add(n);
          log('格挡', `${n}·${block.装备} d20(${block.守骰}) + 境界分${境界分(guard.L)} + 技艺${block.技艺} = ${block.格挡分} 对 ${block.攻分}，${block.成功 ? '成功' : '失败'}`,
            { 目标: n, ...block });
        }
        if (sunder) {
          if (block?.成功) return;
          if (!defense.破甲.length) return log('未破甲', label + ' 承受了本击，完整度未变',
            { 目标: n, 防具: aimed.名称, 位置: aimed.槽, 试算: defense.最终.值 });
          return commitWear(n, defense.破甲, purpose);
        }
        suffer(n, pos, guard, defense, { spare: a.类型 === '留手', range: range && atk.范围倍率 });
      }
      for (const item of [weapon, spell, ...(talisman ? [] : v.配装.饰品)]) {
        if (present(n) && item?.效果?.附加状态) apply(n, item.效果.附加状态);
      }
      for (const e of effects) {
        if (!present(n) || e.触发 !== '命中后') continue;
        if (e.清空状态 === '蓄力') spendCharge(n, spell.名称);
        else apply(n, e.施加状态);
      }
    }
  }

  function main(a) {
    if (a.类型 === '跳过') return log('跳过', '跳过');
    const p = 人物[actor], v = stats(actor);
    const L = v.L + (a.燃血 ? 1 : 0);
    if (a.类型 === '挣脱') {
      const status = 状态(p).find(x => x.名称 === a.状态);
      if (!status || !行动限制.includes(a.状态)) return fail('没有对应的可挣脱状态');
      if (!pay([], a.燃血)) return;
      const roll = d20(), score = roll + 境界分(L) + v.神魂 + v.根骨;
      const difficulty = 15 + Math.ceil(10 * (1 - v.气血 / v.气血上限));
      const ok = score > difficulty;
      if (ok) {
        for (const k of ['战斗状态', '常规状态']) p.资源池[k] = p.资源池[k].filter(x => x.名称 !== a.状态);
      }
      return log('挣脱', `${a.状态} d20(${roll}) 总分${score} 对 ${difficulty}，${ok ? '成功' : '失败'}`, { 成功: ok });
    }
    if (a.类型 === '保护') {
      if (!present(a.目标) || !allies(actor, a.目标) || a.目标 === actor) return fail('只能保护在场队友');
      return apply(a.目标, '被保护', actor, { 剩余轮数: 1 });
    }
    if (!对敌.includes(a.类型)) return fail('未知主要动作');
    const recipient = target(a, has(p, '迷惑') && 攻击类型.includes(a.类型));
    if (!recipient) return fail('敌对目标不在场或阵营不符');
    if (攻击类型.includes(a.类型)) return attack(a, recipient);
    const { n, protectedName } = recipient;
    const guard = stats(n);
    const capture = a.类型 === '俘获';
    const difficulty = capture ? Math.ceil(参数.俘获难度 * guard.气血 / guard.气血上限) : 参数.干扰难度;
    if (!pay([], a.燃血, { focusTarget: n })) return;
    if (protectedName) log('保护', n + ' 替 ' + protectedName + ' 承受本次行动');
    const left = d20(), right = d20();
    const atk = left + 境界分(L) + 速度分(v);
    const def = right + 境界分(guard.L) + 速度分(guard) + difficulty;
    log(a.类型, `${a.类型} → ${n} d20(${left}) 总分${atk} 对 d20(${right}) 含难度${difficulty} 总分${def}，${atk > def ? '成功' : '失败'}`,
      { 目标: n, 意图: a.描述, 成功: atk > def });
    if (atk <= def) return;
    if (!capture) return apply(n, '失能', actor, { 剩余轮数: 1 });
    apply(n, '被拘禁', actor, { 剩余时间: null });
    leave(n, '被俘获');
  }

  function transfer(a, 配装) {
    const n = a.目标;
    if (!present(n) || n === actor) return fail('传递目标无效');
    if ([actor, n].some(id => ['灵兽', '傀儡'].includes(人物[id].类别)))
      return fail('灵兽与傀儡没有独立背包');
    // 素材武器是原物品的临时映射，传递时只交付一件实物。
    const wrapper = a.装备 && own(人物[actor].持有.装备, a.装备);
    const material = wrapper?.来源 === '素材';
    const type = a.装备 && !material ? '装备' : '物品';
    const key = material ? wrapper.素材名 ?? a.装备 : a.装备 ?? a.物品;
    const from = 人物[actor].持有[type], to = 人物[n].持有[type];
    const item = own(from, key);
    if (!item || (type === '物品' && !(item.数量 >= 1))) return fail('没有可交付的' + type);
    if (key in to) {
      const signature = x => JSON.stringify({ ...x, 数量: 0 });
      if (type === '装备' || signature(item) !== signature(to[key])) return fail('目标持有同名不同物或同名装备');
      to[key].数量++;
    } else to[key] = type === '装备' ? item : { ...item, 数量: 1 };
    const reserved = 配装.占用素材.get(key);
    const remove = a.装备 ?? (reserved && reserved.length === item.数量 ? reserved.at(-1).名称 : undefined);
    if (remove) {
      const slot = 配装.已装备.get(remove);
      if (slot) delete 参战[actor].装备栏[slot];
      delete 人物[actor].持有.装备[remove];
    }
    if (type === '物品') take(key);
    log('传递', key + ' ×1 → ' + n);
  }

  function extra(a) {
    const p = 人物[actor], v = stats(actor);
    const item = own(p.持有.物品, a.物品);
    if (a.类型 === '跳过') return log('跳过', '跳过');
    if (a.类型 === '放出' || a.类型 === '收回') return deploy.change(actor, a);
    if (a.类型 === '传递') return transfer(a, v.配装);
    if (a.类型 === '逃跑') {
      const chaser = names.filter(n => free(n) && !allies(actor, n)).sort((x, y) => stats(y).遁速 - stats(x).遁速)[0];
      if (chaser === undefined) {
        log('逃跑', '无人能追击，逃跑成功');
        return leave(actor, '脱战');
      }
      const run = v.遁速 * d20(), chase = stats(chaser).遁速 * d20();
      log('逃跑', `逃跑 ${run} 对 ${chaser} 追击 ${chase}，${run > chase ? '成功' : '失败'}`);
      if (run > chase) leave(actor, '脱战');
      return;
    }
    if (a.类型 === '聚气') {
      if (p.类别 === '傀儡') return fail('傀儡使用储存的灵气');
      const amount = restore(actor, '灵气', Math.max(1, Math.floor(v.灵气上限 * 参数.聚气比例)));
      return log('聚气', '灵气+' + amount);
    }
    if (a.类型 === '结阵') {
      const spell = learned.get(actor).get(a.功法);
      const unit = 参战[actor];
      if (spell?.类型 !== '阵法' || (unit.阵法 && unit.阵法.功法 !== a.功法)) return fail('阵法未掌握或已有其他阵法');
      if (unit.阵法?.已结阵 || !v.灵气) return fail('阵法已运转或灵气不足');
      const cap = spell.基础数值.灵气容量;
      if (!pay([spell], false, { reserveMana: 1 })) return;
      const amount = Math.min(stats(actor).灵气, 基数(v.L) + v.技艺.阵法, cap - (unit.阵法?.灵气 ?? 0));
      const field = unit.阵法 ??= { 功法: a.功法, 灵气: 0, 已结阵: false };
      p.资源池.灵气损失 += amount;
      field.灵气 += amount;
      field.已结阵 = field.灵气 === cap;
      return log('结阵', `${spell.名称} 注入${amount}，${field.灵气}/${cap}`);
    }
    if (a.类型 === '使用') {
      if (a.环境伤害) {
        if (a.机关 || a.物品 || a.功法) return fail('环境动作与机关、物品或功法分开使用');
        const group = 参战[actor].集群;
        if (group && own(指令, group)?.额外 === a) {
          if (usedGroupHazards.has(group)) return;
          usedGroupHazards.add(group);
        }
        校验环境伤害(a.环境伤害);
        (next.环境伤害 ??= []).push(structuredClone(a.环境伤害));
        return log('使用', a.描述 ?? a.环境伤害.名称);
      }
      if (a.机关 != null) {
        const 原因 = own(next.中断机关 ?? {}, a.机关);
        if (typeof 原因 !== 'string' || !原因.trim()) return fail('未配置该中断机关');
        stop = { 结束原因: '剧情中断', 机关: a.机关, 原因, 胜方: null };
        return log('使用', '启动' + a.机关, { 机关: a.机关 });
      }
      if (a.功法 != null) {
        const spell = learned.get(actor).get(a.功法);
        if (spell?.类型 !== '幻术' || spell.特殊效果?.length) return fail('需要已学的叙事幻术');
        if (!pay([spell])) return;
        return log('使用', spell.名称 + ' · ' + spell.描述, { 功法: a.功法 });
      }
      if (a.物品 && !(item?.数量 > 0)) return fail('缺少道具');
      return log('使用', '叙事动作待核验 · ' + (a.描述 ?? a.物品 ?? '使用机关'));
    }
    if (!item || !(item.数量 >= 1)) return fail('缺少物品或数量不足');
    if (a.类型 === '符箓' && item.类型 === '符箓') {
      const recipient = target(a);
      if (!recipient) return fail('符箓目标无效');
      return attack({ 类型: '符箓', 物品: a.物品, 目标类型: a.目标类型 }, recipient, item);
    }
    if (a.类型 !== '服丹' || item.类型 !== '丹药') return fail('额外动作与物品类型不符');
    const effects = item.效果 ?? {};
    if (!pay([item])) return;
    take(a.物品);
    const hp = restore(actor, '气血', 效果数值(item, '恢复气血', 0));
    const mp = restore(actor, '灵气', 效果数值(item, '恢复灵气', 0));
    log('服丹', `${a.物品} 气血+${hp} 灵气+${mp}`);
    if (effects.附加状态) apply(actor, effects.附加状态, a.物品);
  }

  const planFor = n => own(指令, n) ?? (参战[n].集群 && own(指令, 参战[n].集群)) ?? {};
  // 只提前保护本身。额外动作仍按遁速执行，失能或眩晕者留到普通阶段处理。
  const guarded = new Set();
  for (const n of order) {
    const action = planFor(n).主要;
    if (action?.类型 !== '保护' || !free(n)) continue;
    actor = n;
    phase = '优先';
    main(action);
    guarded.add(n);
  }

  function primaryAction(p, primary) {
    if (primary.类型 === '破甲' && primary.方式 === undefined) primary = { ...primary, 方式: '近身' };
    if (has(p, '眩晕')) {
      primary = 跳过;
      log('改令', '眩晕，跳过本轮行动');
    } else if (has(p, '失能')) {
      primary = { 类型: '挣脱', 状态: '失能' };
      log('改令', '失能，强制挣脱，成功可执行额外动作');
    } else {
      if (has(p, '缴械') && ['近身', '御物'].includes(primary.方式)) {
        primary = { ...primary, 方式: '近身', 装备: null, 功法: undefined };
        log('改令', '缴械，改为' + (stats(actor).天然攻击?.名称 ?? '徒手近身'));
      }
      if (has(p, '沉默') && primary.方式 === '咒术') {
        primary = { 类型: '挣脱', 状态: '沉默' };
        log('改令', '沉默，改为挣脱');
      }
    }
    main(primary);
  }

  // 控制从受术者有行动机会的第一轮开始计时。
  const served = new Set();
  for (const n of order) {
    if (over()) break;
    if (!present(n)) continue;
    actor = n;
    const p = 人物[n], plan = planFor(n);
    for (const x of p.资源池.战斗状态) served.add(x);
    if (!guarded.has(n)) {
      phase = '主要';
      primaryAction(p, plan.主要 ?? 跳过);
      if (present(n) && p.寿元 && p.寿元.寿命 <= p.寿元.年龄) leave(n, '寿尽');
      if (!present(n) || over()) continue;
    }
    phase = '额外';
    let secondary = plan.额外 ?? 跳过;
    if (!free(n)) secondary = 跳过;
    else if (has(p, '恐惧')) secondary = { 类型: '逃跑' };
    else if (has(p, '疯狂') && secondary.类型 === '逃跑') secondary = 跳过;
    extra(secondary);
    if (present(n) && p.寿元 && p.寿元.寿命 <= p.寿元.年龄) leave(n, '寿尽');
  }
  if (!over() && next.环境伤害) {
    actor = '';
    phase = '环境';
    for (const event of next.环境伤害) {
      hazard(event);
      if (event.剩余轮数 !== null) event.剩余轮数 = (event.剩余轮数 ?? 1) - 1;
    }
    next.环境伤害 = next.环境伤害.filter(x => x.剩余轮数 !== 0);
    if (!next.环境伤害.length) delete next.环境伤害;
  }
  const endedDuringTurns = over();
  phase = '轮末';
  // 收回不会洗掉伤势或暂停持续伤害。限制行动的效果仍按实际行动机会计时。
  const ticking = n => present(n) || 参战[n].离场 === '收回';
  const ticks = new Set([...order, ...names]);
  for (const n of elapsed ? ticks : []) {
    actor = n;
    if (!ticking(n)) continue;
    const pool = 人物[n].资源池;
    for (const x of 状态(人物[n])) {
      const battle = '剩余轮数' in x;
      if (battle && (endedDuringTurns || (行动限制.includes(x.名称) && !served.has(x)))) continue;
      const tick = battle ? '每轮' : '每秒';
      const delta = 效果数值(x, tick + '气血') * x.层数;
      if (delta) {
        const change = delta > 0 ? restore(n, '气血', delta) : -hurt(n, -delta);
        log('周期', x.名称 + ' 气血' + (change >= 0 ? '+' : '') + change);
      }
      if (!ticking(n)) break;
      const key = battle ? '剩余轮数' : '剩余时间';
      if (x[key] !== null && --x[key] === 0) log('到期', x.名称 + ' 结束');
    }
    pool.战斗状态 = pool.战斗状态.filter(x => x.剩余轮数 !== 0 && (x.名称 !== '被保护' || free(x.来源)));
    pool.常规状态 = pool.常规状态.filter(x => x.剩余时间 !== 0);
  }
  next.已过轮数 = (next.已过轮数 ?? 0) + elapsed;
  next.结束 = over();
  if (next.结束) {
    Object.assign(next, stop ?? { 结束原因: '自然结束', 胜方: teams.keys().next().value ?? null });
    if (stop) {
      actor = '';
      phase = '结束';
      log('结束', stop.原因 ?? stop.结束原因, stop);
    }
    for (const n of names) {
      // 收回集群和出战单位前，汇总本场各轮的俘获关系供叙事端使用。
      if (参战[n].离场 === '被俘获') {
        const restraint = 人物[n].资源池.常规状态.find(x => x.名称 === '被拘禁');
        if (restraint) (next.俘虏 ??= []).push({ 名称: n, 俘获者: restraint.来源 });
      }
      人物[n].资源池.战斗状态 = [];
      delete 参战[n].阵法;
    }
  }
  const after = snapshot();
  const removed = 收回参战集群(next, rosters);
  const result = { 战况: next, 顺序: order, 轮前: before, 战报: events, 集火: [...focus.values()], 轮后: after,
    ...(removed.length && { 离群: removed }), 耗时秒: elapsed };
  if (next.结束) 回写出战单位(result);
  return result;
}
