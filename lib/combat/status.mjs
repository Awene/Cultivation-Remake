// 状态只存层数。类别决定离场时是否保留，机制决定一层如何消耗。
export const 强控 = ['失能', '眩晕', '冻结'];
export const 行动限制 = [...强控, '沉默', '封灵', '嘲讽', '缴械', '疯狂', '迷惑', '恐惧'];
export const 打断蓄力 = [...强控, '疯狂'];
const 衰减类 = ['流血', '灼烧', '中毒', '蚀灵', '寒霜', '重压'];
const 专用 = ['蓄力', '印记', '被拘禁', '护盾'];
const 类别表 = ['战斗状态', '常规状态'];
export const 按量叠加 = 名称 => 衰减类.includes(名称) || 名称 === '印记';
export const 固定强度 = x => x.类型 === '强化' || x.类型 === '弱化' || ['强化', '弱化'].includes(x.名称);

export const 按行动消耗 = x => 固定强度(x) || 行动限制.includes(x.名称) || ['流血', '霸体', '致残', '禁疗'].includes(x.名称);

export function 强控上限(施术层级, 目标层级) {
  const 差距 = Math.floor(施术层级) - Math.floor(目标层级);
  return Math.max(1, Math.min(3, 1 + 差距));
}

export function 整理状态(x, 名称, 定义 = false) {
  if (定义) {
    x.类别 ??= '战斗状态';
    if (!类别表.includes(x.类别)) throw new Error(名称 + ' 状态类别无效');
    if (行动限制.includes(名称) && x.类别 !== '战斗状态') throw new Error('控制必须属于战斗状态');
  }
  x.层数 ??= 1;
  if (!Number.isSafeInteger(x.层数) || x.层数 < 1) throw new Error(名称 + ' 层数应为正整数');
  if (x.类型 !== undefined && !['强化', '弱化'].includes(x.类型)) throw new Error(名称 + ' 状态类型无效');
}

export function 每次消耗(x) {
  if (x.名称==='叙述' && x.永久) return 0;
  if (专用.includes(x.名称)) return 0;
  if (衰减类.includes(x.名称)) return Math.max(1, Math.round(x.层数 / 10));
  return 1;
}

// 尚未发作的条目不进入常规状态。各自走完延时，随后才与当前的毒层合并。
export function 登记潜伏(pool,状态,剩余秒数) {
  if (![7200,86400].includes(剩余秒数)||!['中毒','叙述'].includes(状态.名称)) throw Error('无效的延时主效');
  (pool.潜伏??=[]).push({状态,剩余秒数});
}
export function 发作间隔(pool) {
  let seconds=Infinity;
  for (const x of pool.潜伏??[]) {
    if (!Number.isSafeInteger(x.剩余秒数)||x.剩余秒数<1||x.剩余秒数>86400) throw Error('潜伏剩余秒数无效');
    seconds=Math.min(seconds,x.剩余秒数);
  }
  return seconds;
}
export function 推进潜伏(pool,seconds) {
  if (!pool.潜伏?.length) return;
  for (const x of pool.潜伏) {
    x.剩余秒数-=seconds;
    if (x.剩余秒数<0) throw Error('错过潜伏发作时刻');
    if (!x.剩余秒数) 合入状态(pool.常规状态,x.状态,new Set());
  }
  pool.潜伏=pool.潜伏.filter(x=>x.剩余秒数);
  if (!pool.潜伏.length) delete pool.潜伏;
}

// 显示名和来源只用于展示。点数和百分比各自比较。
function 同一数值状态(a, b) {
  if (!固定强度(a) || (a.类型 ?? a.名称) !== (b.类型 ?? b.名称)) return false;
  const left = a.效果 ?? {}, right = b.效果 ?? {};
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => {
    if (!Object.hasOwn(right, key)) return false;
    const x = String(left[key]).trim(), y = String(right[key]).trim();
    return x === y || (x.endsWith('%') === y.endsWith('%') && parseFloat(x) === parseFloat(y));
  });
}

export function 整理状态组(list) {
  const result = [], unused = new Set();
  for (const x of list) {
    整理状态(x, x.名称);
    if (固定强度(x) || 按量叠加(x.名称)) 合入状态(result, x, unused);
    else result.push(x);
  }
  return result;
}

// 强控共用上限。强化、弱化只合并同参数同数值的记录。
export function 合入状态(list, entry, 已行动) {
  const name = entry.名称;
  const old = list.findIndex(x => {
    if (name==='叙述') return x.名称===name && x.来源===entry.来源 && x.显示名===entry.显示名 && x.叙述===entry.叙述;
    if (固定强度(entry)) return 同一数值状态(x, entry);
    if (固定强度(x)) return false;
    if (强控.includes(name)) return 强控.includes(x.名称);
    return x.名称 === name && (按量叠加(name) || 行动限制.includes(name) || x.来源 === entry.来源);
  });
  if (old < 0) {
    list.push(entry);
    return true;
  }
  const prev = list[old];
  if (name==='叙述') {
    if (prev.永久 || (!entry.永久 && prev.层数>=entry.层数)) return false;
    list[old]=entry;
    return true;
  }
  if (按量叠加(name)) {
    entry.层数 += prev.层数;
    if (!Number.isSafeInteger(entry.层数)) throw new Error(name + ' 层数超出范围');
  } else {
    // 已经用过的那一次在轮末统一扣除。后手刷新不能把它再算一次。
    const left = prev.层数 - (已行动.has(prev) ? 1 : 0);
    if (left > entry.层数 || (left === entry.层数 && name === '失能' && prev.名称 !== name)) return false;
  }
  list[old] = entry;
  return true;
}

export function 控制抵抗率(来源, 连续受控 = 0) {
  let pos = 0, neg = 0;
  for (const x of 来源) {
    const raw = x?.效果?.控制抵抗;
    if (raw == null) continue;
    if (!/^[+-]?\d+(?:\.\d+)?%?$/.test(String(raw))) throw new Error('控制抵抗应为百分点');
    const amount = parseFloat(raw);
    pos = Math.max(pos, amount);
    neg = Math.min(neg, amount);
  }
  return Math.max(0, Math.min(100, pos + neg + 25 * 连续受控));
}
