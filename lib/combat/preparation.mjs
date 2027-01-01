import {
  主五行, 读数, 基数, 攻击技艺, 技艺结果, 攻击读数, 动作费用, 命中, 防守结算, 部位, 状态, 精神免疫, 有效攻击次数,
} from './rules.mjs';
import { 读取装备, 穿戴部位 } from './items.mjs';
import { 越阶 } from '../growth/scales.mjs';

// 只记录已经出手的招式。命中与否不影响目击，招式 ID、背包和指令不进入记录。
export function 目击出招(args) {
  const { 方式, 招式, 符箓 } = args;
  if (!['近身', '御物', '咒术', '神识'].includes(方式)) return;
  const 五行 = 方式 === '咒术' && (符箓 ? 主五行(招式.五行精华) : 招式?.五行);
  return { 方式, ...(五行 && { 五行 }), ...攻击读数(args) };
}

// 每个对手只提供公开的战斗读数。未见出招时按普通近身估计，不查已学功法。
export function 公开攻势(v, 上次出招) {
  const 方式 = 上次出招?.方式 ?? '近身';
  const 技艺 = 攻击技艺[方式];
  const 攻 = { L: v.L, 神魂: v.神魂, 技艺: { [技艺]: v.技艺[技艺] }, 常驻: [], 修正源: [] };
  return { 攻, 方式, 遁速:v.遁速, 招式: { 五行: 上次出招?.五行 }, 已见攻击: 上次出招 };
}

// 准备与选招共用同一份预估。小数加值按中位数进位，统计所有 d20 组合，不消耗战斗随机数。
export function 命中预估({ 攻, 守, 方式, 招式, 阵法 }, 难度 = 0) {
  const { 攻加值, 守加值, 暴击门槛 } = 命中(攻, 守, 方式, 难度, 10, 10, 阵法, 招式, () => 0.5);
  let 平击 = 0, 暴击 = 0;
  for (let i = 2; i <= 20; i++) {
    const high = i >= 暴击门槛;
    暴击 += high ? 19 : 1;
    const 上界 = i + 攻加值 - 守加值 - 难度 - 1;
    平击 += high ? Number(上界 >= 20) : Math.max(0, Math.min(19, 上界) - 1);
  }
  return { 攻分:攻加值 + 11, 平击:平击 / 400, 暴击:暴击 / 400, 命中:(平击 + 暴击) / 400 };
}

// 同一防具或裸露部位只试算一次。格挡按中等攻骰估计，集群至多挡其中一击。
export function 受伤预估(args, 能格挡, 攻分) {
  const { 守, 方式, 次数 = 1 } = args;
  const slots = 方式 === '神识' ? ['头部'] : Object.keys(部位);
  const memo = new Map();
  const blocked = 能格挡 && 守.配装.格挡.length && 方式 !== '神识';
  return slots.map(pos => {
    const armor = 守.全身甲 || 部位[pos].map(k => 守.配装.按槽.get(k)).find(Boolean);
    if (!memo.has(armor)) {
      const 估算 = 暴击 => {
        const 直击 = 防守结算({ ...args, 暴击 }, pos, 攻分).最终.值.气血伤害;
        if (!blocked) return 直击;
        const { 格挡, 最终 } = 防守结算({ ...args, 暴击 }, pos, 攻分, () => 20);
        if (!格挡?.成功) return 直击;
        const 比例 = Math.min(1, (格挡.格挡分 - 格挡.攻分 + 1) / 20) / 次数;
        return 直击 + (最终.值.气血伤害 - 直击) * 比例;
      };
      memo.set(armor, { 普通:估算(false), 暴击:估算(true) });
    }
    return { 部位:pos, ...memo.get(armor) };
  });
}

function 承伤(v, 来招, 能格挡) {
  if (精神免疫(v, 来招.方式)) return { 单击: 0, 期望: 0 };
  const args = { ...来招, 守:v };
  const hit = 命中预估(args);
  const parts = 受伤预估(args, 能格挡, hit.攻分);
  let 普通 = 0, 重击 = 0;
  for (const x of parts) { 普通 += x.普通; 重击 += x.暴击; }
  return { 单击: 普通 / parts.length, 期望: (普通 * hit.平击 + 重击 * hit.暴击) * 来招.次数 / parts.length };
}
export function 受击评估(p, v, 对手) {
  const 效果 = 状态(p);
  const 余量 = v.气血 + (效果.find(x => x.名称 === '护盾')?.层数 ?? 0);
  const 能格挡 = !效果.some(x => ['眩晕', '冻结', '失能', '缴械'].includes(x.名称));
  let 预期承伤 = 0, 最大单击 = 0;
  for (const x of 对手) {
    const { 单击, 期望 } = 承伤(v, x, 能格挡);
    最大单击 = Math.max(最大单击, 单击);
    预期承伤 += 期望;
  }
  return { 预期承伤, 最大单击, 风险: Math.max(最大单击, 预期承伤) / Math.max(1, 余量) };
}

const slots = { 武器: ['武器一', '武器二'], 饰品: ['饰品一', '饰品二'] };
const idOf = x => typeof x === 'string' ? x : x?.装备ID ?? x?.名称;
const 比较 = (a,b) => a < b ? -1 : a > b ? 1 : 0;

// 打分只比较本人的备选配置。保留明显优于现状的改动，避免小幅收益导致来回切换。
function 配装分(v, 承伤, 流派) {
  const B = 基数(v.L);
  let 威力 = 0;
  for (const 方式 of 流派) {
    const choices = v.配装.进攻.filter(x => x.进攻设置 === '自动使用' && x.装备.攻击动作[方式]);
    if (方式 === '御物' && !choices.length) continue;
    const list = choices.length ? choices.map(x => x.装备) : [undefined];
    for (const 武器 of list) {
      if (武器) {
        const fee = 动作费用(v, [武器]);
        if (fee.气血 || fee.寿命 || fee.灵气 > v.灵气) continue;
      }
      const { 攻击 } = 攻击读数({ 攻: v, 方式, 武器 });
      威力 = Math.max(威力, 攻击 * (1 + 技艺结果(v, 攻击技艺[方式]).判定分 / 20));
    }
  }
  return (威力 + B) * (0.5 + v.遁速 / B) / (承伤 + B * 0.2);
}

// 本人数据与已公开攻势分开传入。只试穿正式、完好或尚可使用的装备。
function 择装(p, slot, 已学, 物品库, 对手) {
  const 备选 = new Map();
  function add(组, key, value) {
    if (!备选.has(key)) 备选.set(key, { 组, key, list: [] });
    备选.get(key).list.push(value);
  }
  const 装备栏 = { ...slot.装备栏 }, 运转功法 = { ...p.运转功法 };
  const 已穿 = new Set(Object.values(装备栏).map(idOf));
  for (const [id, item] of Object.entries(p.持有.装备)) {
    if (已穿.has(id) || item.完整度 === 0 || (item.来源 && item.来源 !== '正式')) continue;
    const x = 读取装备(item, 物品库);
    if (越阶(p.修炼进度.大境界, x.大境界)) continue;
    for (const k of slots[x.类型] ?? (穿戴部位.includes(x.类型) ? [x.类型] : [])) {
      add(装备栏, k, id);
    }
  }
  for (const [id, x] of 已学) {
    if (['心法','身法','护体'].includes(x.类型) && 运转功法[x.类型] !== id) add(运转功法, x.类型, id);
  }
  if (!备选.size) return;
  const 类型 = new Set([...已学.values()].map(x => x.类型));
  const 流派 = ['近身', '御物', ...['咒术', '神识'].filter(k => 类型.has(攻击技艺[k]))];
  const score = () => {
    const v = 读数({ ...p, 运转功法 }, { ...slot, 装备栏 }, 已学, 物品库);
    return 配装分(v, 受击评估(p, v, 对手).预期承伤, 流派);
  };
  let current = score(), changed = false;
  for (const { 组, key, list } of [...备选.values()].sort((a,b) => 比较(a.key,b.key))) {
    const old = 组[key];
    let best = current, choice;
    for (const id of list.sort(比较)) {
      if (组 === 装备栏 && 已穿.has(id)) continue;
      组[key] = typeof old === 'object' && old ? { ...old, [old.装备ID ? '装备ID' : '名称']: id } : id;
      const value = score();
      if (value > best) { best = value; choice = 组[key]; }
    }
    if (choice && best >= current * 1.10) {
      组[key] = choice;
      if (组 === 装备栏) 已穿.add(idOf(choice));
      current = best;
      changed = true;
    } else if (old === undefined) delete 组[key];
    else 组[key] = old;
  }
  if (changed) return { 装备栏, 运转功法 };
}

// 同队内部统一分派，每人至多保护一人。主人濒危时傀儡优先，不比较自身损毁风险。
function 护卫安排(队伍, 玩家名) {
  const 候选 = [], 占用 = new Set(), 分配 = new Map();
  for (const u of 队伍) {
    if (u.主要?.类型 === '保护') {
      占用.add(u.id);
      占用.add(u.主要.目标);
    }
    if (!u.可行动 || u.主要 || u.id === 玩家名) continue;
    const 机械 = u.类别 === '傀儡' && u.主人;
    const 护卫 = u.目标?.类型 === '护卫';
    if (u.目标 && !护卫 && !机械) continue;
    for (const ally of 队伍) {
      if (u === ally || ally.风险 < 1) continue;
      const 指定 = 机械 ? u.主人 : 护卫 ? u.目标.目标 : u.主人;
      if (指定 != null && ally.id !== 指定) continue;
      // 医修优先施救。伤员已经濒死且医修后手时，改用先于普通攻击结算的保护。
      if (指定 == null && ally.id !== 玩家名 && ally.血量 > 0.35) continue;
      if (指定 == null && u.能救治 && ally.可治疗 && ally.血量 <= 0.6 && (u.先手 || ally.血量 > 0.25)) continue;
      const 限度 = { 惜命: 0.5, 正常: 1, 好战: 1, 死战: Infinity }[u.意愿 ?? '正常'];
      if (!机械 && !(护卫 && u.意愿 === '好战') && u.风险 >= 限度) continue;
      候选.push({ id:u.id, 目标:ally.id, 优先:机械 ? 4 : 护卫 ? 3 : u.主人 ? 2 : ally.id === 玩家名 ? 1 : 0,
        风险:u.风险, 余血:ally.血量 });
    }
  }
  候选.sort((a,b) => b.优先 - a.优先 || a.余血 - b.余血 || a.风险 - b.风险 || 比较(a.id,b.id) || 比较(a.目标,b.目标));
  for (const { id, 目标 } of 候选) {
    if (占用.has(id) || 占用.has(目标)) continue;
    占用.add(id);
    占用.add(目标);
    分配.set(id, { 类型:'保护', 目标 });
  }
  return 分配;
}

export function 指定准备(p, slot, 已学, 物品库, 准备) {
  if (p.类别 || slot.集群) throw new Error('仅独立人物可切换战斗配装');
  const 装备栏 = { ...slot.装备栏 }, 运转功法 = { ...p.运转功法 };
  const 格挡策略 = 准备.格挡策略 ?? slot.格挡策略;
  for (const [key, value] of Object.entries(准备.装备栏 ?? {})) {
    if (!穿戴部位.includes(key) && !Object.values(slots).flat().includes(key)) throw new Error('未知装备槽 ' + key);
    if (value === null) delete 装备栏[key];
    else 装备栏[key] = structuredClone(value);
  }
  for (const [key, value] of Object.entries(准备.运转功法 ?? {})) {
    if (value !== null && 已学.get(value)?.类型 !== key) throw new Error('无法运转功法 ' + value);
    运转功法[key] = value;
  }
  const v = 读数({ ...p, 运转功法 }, { ...slot, 装备栏, 格挡策略 }, 已学, 物品库);
  if (v.配装.越阶槽.length) throw new Error('无法换上越阶装备');
  return { 装备栏, 运转功法, 格挡策略 };
}

// 先按队伍截取公开信息，再独立决策。所有决定返回后才允许提交换装。
export function 计划准备(单位, 物品库, 玩家名, 换装) {
  const 队伍 = new Map(), 保护 = new Map();
  const 公开 = new Map();
  for (const u of 单位) {
    const { 阵营, 集群 } = u.slot;
    if (!队伍.has(阵营)) 队伍.set(阵营, []);
    队伍.get(阵营).push(u);
    if (!u.可行动) continue;
    const key = 集群 ?? u.id;
    if (公开.has(key)) 公开.get(key).数量++;
    else 公开.set(key, { 阵营, 攻势:公开攻势(u.v, u.slot.上次出招), 数量:1 });
  }
  for (const [阵营, friends] of 队伍) {
    const 对手 = [...公开.values()].filter(x => x.阵营 !== 阵营)
      .map(x => ({ ...x.攻势, 次数:有效攻击次数(x.数量) }));
    const members = [];
    for (const { id, p, slot, v, 已学, 指令, 主人, 可行动 } of friends) {
      if (slot.集群) continue;
      if (可行动 && !p.类别 && !指令.准备 && !指令.主要 && !指令.额外) {
        const result = 择装(p, slot, 已学, 物品库, 对手);
        if (result) 换装.set(id, result);
      }
      if (friends.length <= 1) continue;
      const outfit = 换装.get(id);
      const self = outfit ? 读数({ ...p, 运转功法:outfit.运转功法 }, { ...slot, ...outfit }, 已学, 物品库) : v;
      const 能救治 = [...已学.values()].some(x => {
        if (x.类型 !== '辅助' || !x.特殊效果.some(e => e.恢复气血)) return false;
        const fee = 动作费用(self,[undefined,x]);
        return !fee.气血 && !fee.寿命 && (!fee.灵气 || (fee.灵气 <= self.灵气 && !状态(p).some(s => s.名称 === '封灵')));
      });
      members.push({ id, 主人, 可行动, 类别:p.类别, 主要:指令.主要, 目标:slot.战斗目标, 意愿:slot.战斗意愿,
        血量:self.气血 / self.气血上限, 能救治, 先手:对手.every(x => self.遁速 > x.遁速),
        可治疗:p.类别 !== '傀儡' && !状态(p).some(x=>x.名称==='禁疗'),
        风险:受击评估(p, self, 对手).风险 });
    }
    for (const [n, a] of 护卫安排(members, 玩家名)) 保护.set(n,a);
  }
  return 保护;
}
