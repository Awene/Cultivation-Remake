import { readFileSync } from 'node:fs';
import { resolveRound } from './round.mjs';

const args = process.argv.slice(2);
const file = args.find(x => !x.startsWith('--')) ?? new URL('./example.json', import.meta.url);
const source = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const seed = args.find(x => x.startsWith('--seed='));
if (seed) {
  source.种子 = Number(seed.slice(7));
  source.骰序 = [];
}
const result = resolveRound(source.战况, source.指令, source);
if (args.includes('--compare')) {
  if (typeof file === 'string' || args.includes('--json')) throw new Error('--compare 用于内置案例的文字对照');
  const copy = structuredClone(source.战况);
  copy.参战.顾青.装备栏.头部 = '玄铁盔';
  const other = resolveRound(copy, source.指令, source);
  console.log('同一轮、相同骰值，只替换顾青的头盔');
  for (const [name, r] of [['旧藤盔', result], ['玄铁盔', other]]) {
    const after = r.轮后.顾青;
    const first = r.战报.find(e => e.行动者 === '秦烈' && e.阶段 === '主要' && e.事件 === '伤害');
    const gear = r.战报.some(e => e.事件 === '破甲' && e.防具 === name) ? '本击穿透' : '本击未穿透';
    console.log(`${name}（${gear}）  首剑伤害 ${first?.总伤 ?? 0}  轮末气血 ${after.气血}  轮末灵气 ${after.灵气}`);
  }
} else if (args.includes('--json')) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const { 战况, 顺序, 轮前, 轮后, 战报 } = result;
  console.log(`第 ${战况.已过轮数} 轮 · ${战况.类型} · 经过 1 秒`);
  console.log(顺序.map(n => n + '(' + 轮前[n].遁速 + ')').join(' → '));
  for (const e of 战报) console.log(`[${e.阶段}] ${e.行动者}  ${e.文本}`);
  console.log('\n' + (战况.结束 ? (战况.胜方 == null ? '无胜方' : 战况.胜方 + ' 获胜') : '本轮结束，等待下一轮指令'));
  for (const n of 顺序) {
    const v = 轮后[n], old = 轮前[n];
    const body = v.结构 !== undefined ? `结构 ${old.结构}→${v.结构}/${v.结构上限}  完整度 ${v.完整度}%`
      : `气血 ${old.气血}→${v.气血}/${v.气血上限}  寿命 ${old.寿命}→${v.寿命}`;
    console.log(`${n}  ${body}  灵气 ${old.灵气}→${v.灵气}/${v.灵气上限}  ${v.离场 ?? v.状态.join('、')}`);
  }
}
