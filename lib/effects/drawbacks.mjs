import { 价目, 生成代价 } from '../balance/prices.mjs';

// DS 只提交代价名称，方向由代价本身决定。装备实例保存强度绝对值。
export const 负面表 = [
  ['P01', '降低伤害', '降伤'],
  ['P07', '降低遁速', '降速', '迟缓'],
  ['P08', '降低命中', '降命中'],
  ['P09', '降低闪避', '降闪避'],
  ['P19', '增加受伤倍率', '易伤', '受伤增加'],
  ['P29', '增加动作消耗', '增耗', '消耗增加'],
  ['A04血', '额外耗血', '耗血', '武器耗血', '额外消耗气血'],
  ['A04灵', '额外耗灵', '耗灵', '武器耗灵', '额外消耗灵气'],
].map(([编号, 名称, ...别名]) => ({
  编号, 名称, 别名, 参数: 价目.find(x => x.编号 === 编号).名称, 使用时: 编号.startsWith('A04'),
}));

export function 分离代价(keys) {
  const 正面 = [], 指定 = new Set();
  let 请求负面 = false;
  for (const key of keys) {
    const x = 负面表.find(t => t.名称 === key || t.别名.includes(key));
    if (x) 指定.add(x);
    if (x || key === '负面') 请求负面 = true;
    else 正面.push(key);
  }
  if (指定.size > 1) throw new Error('每件装备只允许一项负面');
  return { 请求负面, 指定代价: [...指定][0], 正面 };
}

// 使用时扣费的武器至少要有一个依赖本件出招的收益，避免闲置武器白拿返还。
export const 出招收益 = t => t.触发 !== '放出后' && ['P01', 'P02', 'P03', 'P17', 'P18', 'P26', 'P27', 'P38', 'A02吸'].includes(t.编号)
  || t.触发 === '命中后';
export const 可搭配 = (t, debt) => !debt || (t.编号 !== debt.编号 && !(debt.使用时 && ['P29', 'A16'].includes(t.编号)));

export function* 代价方案(b, 类型, 指定代价, 指定, random) {
  if (指定代价?.使用时 && 类型 !== '武器') throw new Error('只有武器能额外耗血或耗灵');
  const options = (指定代价 ? [指定代价] : 负面表).filter(x =>
    (!x.使用时 || 类型 === '武器') && 指定.every(t => 可搭配(t, x)));
  if (!options.length) throw new Error('指定的正负面效果冲突');
  const start = Math.floor(random() * options.length);
  const 原价 = b.总额 * (0.1 + random() * 0.4);
  // 先试抽中的代价。若取整为零或指定组合超出预算，再试有效的上限。
  for (const x of [...options.slice(start), ...options.slice(0, start)]) {
    let last = 0;
    for (const amount of [原价, b.总额 / 2]) {
      const debt = 生成代价(b, x.编号, amount);
      if (!debt || debt.代价值 === last) continue;
      last = debt.代价值;
      yield { ...x, ...debt };
    }
  }
}
