import {
  参数, 部位, 攻击技艺, 基数, 层级, 状态, 读数, 速度分, 境界分, 命中, 伤害, 阵法伤害,
} from './rules.mjs';
import { 建立功法索引 } from './arts.mjs';

const 攻击动作 = ['攻击', '精准', '留手'];
const 对敌 = [...攻击动作, '俘获', '干扰'];
const 行动限制 = ['失能', '沉默', '缴械', '疯狂', '迷惑', '恐惧'];
const 跳过 = { 类型: '跳过' };
const 对阵法 = a => a.目标类型 === '阵法' || a.方式 === '破阵';
const has = (p, name) => 状态(p).some(x => x.名称 === name);
const own = (map, key) => Object.hasOwn(map, key) ? map[key] : undefined;
function 效果数值(来源, key, min = -Infinity) {
  const n = Number(来源.效果?.[key] ?? 0);
  if (!Number.isSafeInteger(n) || n < min) throw new Error(key + ' 效果值无效');
  return n;
}

// 一次调用只消费一份指令。输入不变，调用方可丢弃本轮或用同一输入重放。
export function resolveRound(战况, 指令, { 种子 = 1, 骰序 = [] } = {}) {
  if (战况.结束) throw new Error('战斗已经结束');
  if (!['切磋', '死斗'].includes(战况.类型)) throw new Error('战斗类型应为切磋或死斗');
  if (!Number.isInteger(种子)) throw new Error('种子必须为整数');
  const next = structuredClone(战况);
  const { 参战, 人物 } = next;
  const names = Object.keys(参战);
  const events = [];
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
  const free = n => present(n) && !has(人物[n], '失能');
  const activeTeams = () => new Set(names.filter(present).map(n => 参战[n].阵营));
  const over = () => activeTeams().size <= 1;
  const snapshot = () => Object.fromEntries(names.map(n => {
    const { L, 气血, 气血上限, 灵气, 灵气上限, 遁速 } = stats(n);
    return [n, { L, 气血, 气血上限, 灵气, 灵气上限, 遁速, 寿命: 人物[n].寿元.寿命,
      状态: 状态(人物[n]).map(x => x.名称), 离场: 参战[n].离场 }];
  }));
  for (const n of names) {
    if (!own(人物, n) || 参战[n].阵营 == null) throw new Error(n + ' 缺少人物或阵营');
    const p = 人物[n];
    参战[n].装备栏 ??= {};
    for (const name of Object.values(参战[n].装备栏)) {
      const x = own(p.持有.装备, name);
      if (!x) throw new Error(n + ' 没有装备 ' + name);
      if (!['金', '木', '水', '火', '土'].every(k => Number.isFinite(x.五行精华?.[k]) && x.五行精华[k] >= 0))
        throw new Error(n + ' 装备五行精华不完整');
    }
    for (const k of ['气血损失', '灵气损失']) {
      if (!Number.isSafeInteger(p.资源池[k]) || p.资源池[k] < 0) throw new Error(n + ' 的' + k + '无效');
    }
    const v = stats(n);
    if (![v.气血, v.灵气, v.遁速, v.神魂, p.寿元.寿命, p.寿元.年龄, ...Object.values(v.技艺)].every(Number.isFinite))
      throw new Error(n + ' 战斗数据不完整');
    if (present(n) && (v.气血 <= 0 || p.寿元.寿命 <= p.寿元.年龄)) throw new Error(n + ' 已无参战能力');
  }
  if (over()) throw new Error('需要至少两个在场的敌对阵营');
  for (const name of Object.keys(指令)) if (!Object.hasOwn(参战, name)) throw new Error('非参战者 ' + name);
  const before = snapshot();
  const order = names.filter(present).sort((a, b) => before[b].遁速 - before[a].遁速);

  function leave(n, 原因) {
    参战[n].离场 = 原因;
    人物[n].资源池.战斗状态 = [];
    delete 参战[n].阵法;
    log('离场', n + ' ' + 原因, { 目标: n, 原因 });
  }

  function hurt(n, damage, spare = false) {
    const { 气血 } = stats(n);
    const stop = spare || next.类型 === '切磋';
    const loss = Math.min(气血 - (stop ? 1 : 0), damage);
    人物[n].资源池.气血损失 += loss;
    if (damage >= 气血) leave(n, stop ? '落败' : '死亡');
    return loss;
  }

  function restore(n, key, value) {
    const pool = 人物[n].资源池;
    const amount = Math.min(pool[key + '损失'], value);
    pool[key + '损失'] -= amount;
    return amount;
  }

  function apply(n, 名称, 来源 = actor, definition = own(next.状态库 ?? {}, 名称)) {
    if (!definition) throw new Error('状态库未定义 ' + 名称);
    const group = '剩余轮数' in definition ? '战斗状态' : '常规状态';
    const list = 人物[n].资源池[group];
    const old = list.findIndex(x => x.名称 === 名称 && x.来源 === 来源);
    const entry = { 名称, 来源, 层数: 1, 效果: {}, ...structuredClone(definition) };
    if (old < 0) list.push(entry);
    else list[old] = entry;
    log('状态', n + ' 获得' + 名称, { 目标: n, 类别: group, 名称, 来源 });
  }

  // 所有消耗先合计后扣除。寿命在动作完成后统一检查。
  function pay(sources, burn = false, reserveMana = 0) {
    const p = 人物[actor], v = stats(actor);
    const cost = { 气血: 0, 灵气: 0, 寿命: burn ? Math.max(1, Math.ceil(v.L)) : 0 };
    for (const item of sources) {
      if (!item?.消耗) continue;
      const match = item.消耗.match(/^(气血|灵气|寿命)[:：]\s*(\d+)$/);
      if (!match) throw new Error('无法识别消耗 ' + item.消耗);
      cost[match[1]] += Number(match[2]);
    }
    if (cost.气血 >= v.气血 || cost.灵气 + reserveMana > v.灵气) {
      fail('气血或灵气不足，未扣费');
      return false;
    }
    p.资源池.气血损失 += cost.气血;
    p.资源池.灵气损失 += cost.灵气;
    p.寿元.寿命 -= cost.寿命;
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
    }
    if (!present(n) || (!confused && allies(actor, n))) return;
    if (对阵法(action) && (攻击动作.includes(action.类型) || action.类型 === '符箓')) return n;
    const guards = 人物[n].资源池.战斗状态;
    for (const g of guards.filter(x => x.名称 === '被保护')) {
      if (!free(g.来源)) {
        guards.splice(guards.indexOf(g), 1);
      } else if (!allies(actor, n)) {
        log('保护', g.来源 + ' 替 ' + n + ' 承受本次行动');
        return g.来源;
      }
    }
    return n;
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

  function attack(a, n, talisman) {
    const p = 人物[actor], bag = p.持有;
    const mode = talisman ? '咒术' : a.方式;
    if (!Object.hasOwn(攻击技艺, mode)) return fail('未知攻击方式');
    const hand = mode === '近身' || mode === '御物';
    const spell = talisman ?? learned.get(actor).get(a.功法);
    const kind = hand ? mode : 攻击技艺[mode];
    if (!talisman && a.功法 != null && spell?.类型 !== kind) return fail('未学此功法或类型不符');
    if (!hand && mode !== '破阵' && !spell) return fail('缺少攻击功法');
    if (mode === '幻术' && !spell.特殊效果?.length) return fail('叙事幻术请用「使用」');
    if (a.目标类型 != null && !['人物', '阵法'].includes(a.目标类型)) return fail('目标类型无效');
    if (mode === '破阵' && a.目标类型 === '人物') return fail('破阵需要阵法目标');
    const field = 对阵法(a) ? 参战[n].阵法 : undefined;
    if (对阵法(a) && !field) return fail('目标没有阵法');
    if (field && (mode === '幻术' || a.类型 === '精准')) return fail('阵法不适用幻术或部位攻击');
    const formation = field && learned.get(n).get(field.功法);
    if (a.类型 === '精准' && (!Object.hasOwn(部位, a.部位) || (mode === '神识' && a.部位 !== '头部')))
      return fail('精准部位无效');
    if (a.装备 && (!hand || 参战[actor].装备栏.手持 !== a.装备)) return fail('未装备指定武器或该招式不能用武器');
    const weapon = a.装备 ? bag.装备[a.装备] : undefined;
    const v = stats(actor), guard = stats(n);
    const L = talisman ? 层级(talisman.大境界) : v.L + (a.燃血 ? 1 : 0);
    const atk = { ...v, L };
    if (talisman) {
      atk.技艺 = { 咒法: 基数(L) };
      atk.常驻 = [];
    }
    if (!pay([weapon, spell], a.燃血)) return;
    if (talisman) take(a.物品);
    const extra = a.类型 === '精准' ? 参数.精准难度 : a.类型 === '留手' ? 参数.留手难度 : 0;
    const hit = 命中(atk, guard, mode, extra, d20(), d20(), formation?.基础数值);
    const description = [a.装备 ?? (hand ? (mode === '近身' ? '空手' : '石子') : ''), spell?.名称 ?? a.物品].filter(Boolean).join('·');
    const label = formation ? n + '·' + formation.名称 : n;
    const detail = mode === '破阵' ? '（含坚韧度' + formation.基础数值.坚韧度 + '）' : '';
    log('命中', `${description || mode} → ${label}  d20(${hit.攻骰})+${hit.攻加值}=${hit.攻分} 对 d20(${hit.守骰})+${hit.守加值}${detail}+${extra}=${hit.守分}，${hit.结果}`,
      { 目标: n, 目标类型: field ? '阵法' : '人物', 方式: mode, L, ...hit });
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
      const pos = mode === '神识' ? '头部' : a.类型 === '精准' ? a.部位 : pick(Object.keys(部位));
      const slots = 参战[n].装备栏;
      const slot = 部位[pos].find(k => slots[k]);
      const name = slot && slots[slot];
      const armor = name && 人物[n].持有.装备[name];
      let result = 伤害({ ...args, 防具: armor });
      const broken = result.耐久 !== null && result.总伤 > result.耐久;
      if (broken) {
        log('破甲', `${pos}·${name} 试算伤害 ${result.总伤} > 耐久 ${result.耐久}，毁坏后无甲重算`, { 目标: n, 防具: name, 试算: result });
        delete slots[slot];
        delete 人物[n].持有.装备[name];
        result = 伤害(args);
      }
      if (result.应偏转 > result.偏转) log('偏转失败', `${n} 需要灵气${result.应偏转}，仅余${guard.灵气}，伤害全部结算至气血`);
      人物[n].资源池.灵气损失 += result.偏转;
      const actual = hurt(n, result.气血伤害, a.类型 === '留手');
      log('伤害', `${pos}·${!broken && name || '无甲'} 攻击${result.攻击} 穿透${result.穿透} 减免${result.减免} ×生克${result.生克} ×暴击${result.暴击倍率} = ${result.总伤}，灵气−${result.偏转}，气血−${actual}`,
        { 目标: n, 部位: pos, 防具: broken ? null : name ?? null, ...result, 实扣气血: actual });
      if (present(n) && result.偏转 > 0) afterDeflect(n, guard.护体);
    }
    for (const item of [weapon, spell]) {
      if (present(n) && item?.效果?.附加状态) apply(n, item.效果.附加状态);
    }
    for (const e of spell?.特殊效果 ?? []) {
      if (present(n) && e.触发 === '命中后') apply(n, e.施加状态);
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
    const n = target(a, has(p, '迷惑') && 攻击动作.includes(a.类型));
    if (!n) return fail('敌对目标不在场或阵营不符');
    if (攻击动作.includes(a.类型)) return attack(a, n);
    const guard = stats(n);
    const capture = a.类型 === '俘获';
    const difficulty = capture ? Math.ceil(参数.俘获难度 * guard.气血 / guard.气血上限) : 参数.干扰难度;
    if (!pay([], a.燃血)) return;
    const left = d20(), right = d20();
    const atk = left + 境界分(L) + 速度分(v);
    const def = right + 境界分(guard.L) + 速度分(guard) + difficulty;
    log(a.类型, `${a.类型} → ${n} d20(${left}) 总分${atk} 对 d20(${right}) 含难度${difficulty} 总分${def}，${atk > def ? '成功' : '失败'}`);
    if (atk > def) {
      if (capture) leave(n, '被俘获');
      else apply(n, '失能', actor, { 剩余轮数: 1 });
    }
  }

  function transfer(a) {
    const n = a.目标;
    if (!present(n) || n === actor) return fail('传递目标无效');
    const type = a.装备 ? '装备' : '物品';
    const key = a.装备 ?? a.物品;
    const from = 人物[actor].持有[type], to = 人物[n].持有[type];
    const item = own(from, key);
    if (!item || (type === '物品' && !(item.数量 >= 1))) return fail('没有可交付的' + type);
    if (key in to) {
      const signature = x => JSON.stringify({ ...x, 数量: 0 });
      if (type === '装备' || signature(item) !== signature(to[key])) return fail('目标持有同名不同物或同名装备');
      to[key].数量++;
    } else to[key] = type === '装备' ? item : { ...item, 数量: 1 };
    if (type === '装备') {
      const slots = 参战[actor].装备栏;
      if (slots[item.类型] === key) delete slots[item.类型];
      delete from[key];
    } else take(key);
    log('传递', key + ' ×1 → ' + n);
  }

  function extra(a) {
    const p = 人物[actor], v = stats(actor);
    const item = own(p.持有.物品, a.物品);
    if (a.类型 === '跳过') return log('跳过', '跳过');
    if (a.类型 === '传递') return transfer(a);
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
      const amount = restore(actor, '灵气', Math.max(1, Math.floor(v.灵气上限 * 参数.聚气比例)));
      return log('聚气', '灵气+' + amount);
    }
    if (a.类型 === '结阵') {
      const spell = learned.get(actor).get(a.功法);
      const unit = 参战[actor];
      if (spell?.类型 !== '阵法' || (unit.阵法 && unit.阵法.功法 !== a.功法)) return fail('阵法未掌握或已有其他阵法');
      if (unit.阵法?.已结阵 || !v.灵气) return fail('阵法已运转或灵气不足');
      const cap = spell.基础数值.灵气容量;
      if (!pay([spell], false, 1)) return;
      const amount = Math.min(stats(actor).灵气, 基数(v.L) + v.技艺.阵法, cap - (unit.阵法?.灵气 ?? 0));
      const field = unit.阵法 ??= { 功法: a.功法, 灵气: 0, 已结阵: false };
      p.资源池.灵气损失 += amount;
      field.灵气 += amount;
      field.已结阵 = field.灵气 === cap;
      return log('结阵', `${spell.名称} 注入${amount}，${field.灵气}/${cap}`);
    }
    if (a.类型 === '使用') {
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
      const n = target(a);
      if (!n) return fail('符箓目标无效');
      return attack({ 类型: '符箓', 物品: a.物品, 目标类型: a.目标类型 }, n, item);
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

  function perform(n) {
    actor = n;
    phase = '主要';
    const p = 人物[n], plan = own(指令, n) ?? {};
    let primary = plan.主要 ?? 跳过, secondary = plan.额外 ?? 跳过;
    if (has(p, '失能')) {
      primary = { 类型: '挣脱', 状态: '失能' };
      secondary = 跳过;
      log('改令', '失能，强制挣脱并跳过额外动作');
    } else {
      if (has(p, '缴械') && ['近身', '御物'].includes(primary.方式)) {
        primary = { ...primary, 方式: '近身', 装备: undefined, 功法: undefined };
        log('改令', '缴械，改为空手近身');
      }
      if (has(p, '沉默') && primary.方式 === '咒术') {
        primary = { 类型: '挣脱', 状态: '沉默' };
        log('改令', '沉默，改为挣脱');
      }
      if (has(p, '恐惧')) secondary = { 类型: '逃跑' };
      else if (has(p, '疯狂') && secondary.类型 === '逃跑') secondary = 跳过;
    }
    for (const [stage, fn, a] of [['主要', main, primary], ['额外', extra, secondary]]) {
      phase = stage;
      fn(a);
      if (present(n) && p.寿元.寿命 <= p.寿元.年龄) leave(n, '寿尽');
      if (!present(n) || over()) break;
    }
  }

  // 控制从受术者有行动机会的第一轮开始计时。保护覆盖本轮余下的行动。
  const served = new Set();
  for (const n of order) {
    if (over()) break;
    if (!present(n)) continue;
    for (const x of 人物[n].资源池.战斗状态) served.add(x);
    perform(n);
  }
  const endedDuringTurns = over();
  phase = '轮末';
  for (const n of order) {
    actor = n;
    if (!present(n)) continue;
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
      if (!present(n)) break;
      const key = battle ? '剩余轮数' : '剩余时间';
      if (x[key] !== null && --x[key] === 0) log('到期', x.名称 + ' 结束');
    }
    pool.战斗状态 = pool.战斗状态.filter(x => x.剩余轮数 !== 0 && (x.名称 !== '被保护' || free(x.来源)));
    pool.常规状态 = pool.常规状态.filter(x => x.剩余时间 !== 0);
  }
  next.已过轮数 = (next.已过轮数 ?? 0) + 1;
  next.结束 = over();
  if (next.结束) {
    next.胜方 = [...activeTeams()][0] ?? null;
    for (const n of names) {
      人物[n].资源池.战斗状态 = [];
      delete 参战[n].阵法;
    }
  }
  return { 战况: next, 顺序: order, 轮前: before, 战报: events, 轮后: snapshot(), 耗时秒: 1 };
}
