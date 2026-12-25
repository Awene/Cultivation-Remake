import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { resolveRound, 轮次种子 } from '../combat/round.mjs';
import { 方案, 对手, 试招场景 } from './lineups.mjs';

const 百分比 = n => Math.round(n * 100) + '%';

function 整数(value, name, min, max) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(name + ' 应为 ' + min + '～' + max + ' 的整数');
  return n;
}

// 先混合种子，避免给战斗中的线性随机数发生器喂入等差数列。
function 场次种子(seed, i) {
  let x = (seed + Math.imul(i + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

// 每次从同一份开战状态出发。交换登记顺序可抵消同速时的先手偏差，速度差仍然生效。
export function 对战({ 战况, 主角, 指令, 观察 }, { pairs = 8, rounds = 12, seed = 42 } = {}) {
  pairs = 整数(pairs, 'pairs', 1, 10000);
  rounds = 整数(rounds, 'rounds', 1, 100);
  seed = 整数(seed, 'seed', 0, 0xffffffff);
  if (!战况?.参战 || 战况.结束 || 战况.已过轮数 > 0) throw new Error('请提供开战前的战况');
  const 阵营 = 战况.参战[主角]?.阵营;
  if (阵营 == null || 战况.参战[主角].离场) throw new Error('找不到在场的参战单位 ' + 主角);
  const entries = Object.entries(战况.参战);
  if (new Set(entries.map(([, u]) => u.阵营)).size !== 2) throw new Error('试算需要两个阵营');
  const 反序 = { ...战况, 参战: Object.fromEntries(entries.reverse()) };
  const 统计 = { 场次: pairs * 2, 胜: 0, 负: 0, 平: 0, 超时: 0, 首轮胜: 0, 首轮负: 0,
    总轮数: 0, 无效指令局: 0, ...(观察 && { 前提局: 0, 生效局: 0 }) };
  for (let i = 0; i < pairs; i++) {
    const 初值 = 场次种子(seed, i);
    for (const start of [战况, 反序]) {
      let s = start, 前提 = false, 生效 = false, 无效 = false, k = 0;
      while (k < rounds && !s.结束) {
        const r = resolveRound(s, 指令?.(s) ?? {}, { 自动战斗: true, 种子: 轮次种子(k, 初值) });
        if (观察) {
          前提 ||= r.战报.some(观察.前提);
          生效 ||= r.战报.some(观察.生效);
        }
        if (r.战报.some(e => e.事件 === '无效')) 无效 = true;
        s = r.战况;
        k++;
      }
      统计.总轮数 += k;
      if (前提) 统计.前提局++;
      if (生效) 统计.生效局++;
      if (无效) 统计.无效指令局++;
      if (!s.结束) 统计.超时++;
      else if (s.胜方 == null) 统计.平++;
      else {
        const result = s.胜方 === 阵营 ? '胜' : '负';
        统计[result]++;
        if (k === 1) 统计['首轮' + result]++;
      }
    }
  }
  return 统计;
}

function 合计(分组) {
  const rows = Object.values(分组);
  return Object.fromEntries(Object.keys(rows[0]).map(key => [key,
    rows.reduce((sum, row) => sum + row[key], 0)]));
}

function 通用提示(r) {
  const notes = [];
  if (r.无效指令局) notes.push('检查无效指令');
  if (r.超时 >= r.场次 / 4) notes.push('经常拖到轮数上限');
  return notes;
}

export function 复核(分组, 对照) {
  const total = 合计(分组);
  const notes = 通用提示(total);
  if (total.生效局 != null && total.生效局 <= total.场次 * 0.1)
    notes.push(total.前提局 > total.场次 * 0.1 ? '复核门槛或实际收益' : '检查触发条件或打法');
  if (!对照 || total.无效指令局 || total.超时 >= total.场次 / 4) return notes;
  const gaps = Object.entries(分组).flatMap(([名称, r]) => {
    const b = 对照[名称];
    if (b.无效指令局 || r.超时 >= r.场次 / 4 || b.超时 >= b.场次 / 4) return [];
    return [100 * (r.胜 * b.场次 - b.胜 * r.场次) / (r.场次 * b.场次)];
  });
  if (gaps.filter(g => g >= 30).length >= 2) notes.push('多组明显强于参照');
  if (gaps.filter(g => g <= -30).length >= 2) notes.push('多组明显弱于参照');
  return notes;
}

export function 试算(options = {}) {
  const selected = options.only && 方案.find(x => x.名称 === options.only);
  if (options.only && !selected) throw new Error('未知方案，可选 ' + 方案.map(x => x.名称).join('、'));
  const list = selected ? 方案.filter(x => x === selected || (x.参照 && x.档位 === selected.档位)) : 方案;
  const rows = list.map(build => {
    const 对局 = Object.fromEntries(对手.map(enemy => [enemy.名称, 对战(试招场景(build, enemy), options)]));
    return { 名称: build.名称, 档位: build.档位, 参照: !!build.参照, 观察: build.观察?.名称, 对局, 合计: 合计(对局) };
  });
  for (const row of rows) {
    const base = rows.find(x => x.档位 === row.档位 && x.参照);
    row.提示 = 复核(row.对局, row === base ? null : base?.对局);
  }
  return rows;
}

export function 首领试算(战况, 主角, options) {
  const r = 对战({ 战况, 主角 }, options);
  const 提示 = 通用提示(r);
  if (!提示.length) {
    if (r.胜 >= r.场次 * 0.9) 提示.push('首领方几乎全胜');
    if (r.负 >= r.场次 * 0.9) 提示.push('首领方几乎全败');
  }
  if (r.首轮胜 >= r.场次 / 2) 提示.push('首领方常在首轮结束战斗');
  if (r.首轮负 >= r.场次 / 2) 提示.push('首领方常在首轮落败');
  return { 首领: 主角, 合计: r, 提示 };
}

function main() {
  const { values: args } = parseArgs({ options: {
    pairs: { type: 'string', default: '8' }, rounds: { type: 'string', default: '12' },
    seed: { type: 'string', default: '42' }, only: { type: 'string' }, json: { type: 'boolean' },
    boss: { type: 'string' }, scene: { type: 'string' },
  } });
  if (!!args.scene !== !!args.boss || (args.scene && args.only)) throw new Error('请同时指定 --scene 文件和 --boss 参战名，省略 --only');
  if (args.scene) {
    const data = JSON.parse(readFileSync(args.scene, 'utf8').replace(/^\uFEFF/, ''));
    const report = 首领试算(data.战况 ?? data, args.boss, args);
    if (args.json) return console.log(JSON.stringify({ ...args, ...report }, null, 2));
    console.log(report.首领 + ' 所在阵营 · 双方自动托管');
    const { 总轮数, ...counts } = report.合计;
    console.table([{ ...counts, 均轮: (总轮数 / counts.场次).toFixed(1) }]);
    console.log(report.提示.join('，') || '未见明显异常');
    return;
  }
  const rows = 试算(args);
  if (args.json) return console.log(JSON.stringify({ ...args, 方案: rows }, null, 2));
  console.log('每组 ' + args.pairs + ' 对换位局，最多 ' + args.rounds + ' 轮，种子 ' + args.seed + '。各列为胜场占比，含超时局。关键表现为满足前提→产生效果的场数。');
  console.table(rows.map(({ 名称, 档位, 参照, 观察, 对局, 合计: r, 提示 }) => ({
    方案: 名称, 试算档: 档位 + (参照 ? '★' : ''),
    ...Object.fromEntries(Object.entries(对局).map(([name, x]) => [name, 百分比(x.胜 / x.场次)])),
    均轮: (r.总轮数 / r.场次).toFixed(1), 超时: r.超时,
    关键表现: 观察 ? 观察 + ' ' + r.前提局 + '→' + r.生效局 : '—', 复核: 提示.join('，') || '—',
  })));
  console.log('共 ' + rows.reduce((n, row) => n + row.合计.场次, 0) + ' 场。★ 为同档参照。小样本只提示复核，不自动改价。');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
