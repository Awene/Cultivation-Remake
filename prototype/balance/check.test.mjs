import test from 'node:test';
import assert from 'node:assert/strict';
import { 对战, 试算, 复核, 首领试算 } from './check.mjs';
import { 试招场景 } from './lineups.mjs';

test('同速镜像共用种子并交换先手，试算可重放且不改变输入', () => {
  const scene = 试招场景({}, {});
  const copy = structuredClone(scene.战况);
  const options = { pairs: 4, seed: 853 };
  const r = 对战(scene, options);
  assert.equal(r.场次, 8);
  assert.equal(r.胜, r.负);
  assert.equal(r.胜 + r.负 + r.平 + r.超时, r.场次);
  assert.deepEqual(对战(scene, options), r);
  assert.deepEqual(scene.战况, copy);
});

test('超时单列，短局样本不能判成预算过弱', () => {
  const scene = 试招场景({}, {});
  scene.指令 = () => Object.fromEntries(['试招者', '对手'].map(x => [x, { 主要: { 类型: '跳过' } }]));
  const r = 对战(scene, { pairs: 2, rounds: 1 });
  assert.equal(r.超时, 4);
  assert.equal(r.胜 + r.负 + r.平, 0);
  assert.deepEqual(复核({ 普通: r }), ['经常拖到轮数上限']);
});

test('只有多个对手同向偏离才提示，单独被克制允许保留', () => {
  const group = (...wins) => wins.map(胜 => ({ 胜, 场次: 10, 超时: 0, 无效指令局: 0 }));
  const ref = group(5, 5, 5);
  assert.deepEqual(复核(group(0, 5, 6), ref), []);
  assert.deepEqual(复核(group(0, 2, 6), ref), ['多组明显弱于参照']);
  assert.deepEqual(复核(group(8, 5, 9), ref), ['多组明显强于参照']);
});

test('区分从未满足前提与发动后没有实际收益', () => {
  const row = { 场次: 10, 胜: 5, 超时: 0, 无效指令局: 0, 前提局: 0, 生效局: 0 };
  assert.deepEqual(复核([row]), ['检查触发条件或打法']);
  assert.deepEqual(复核([{ ...row, 前提局: 8 }]), ['复核门槛或实际收益']);
});

test('内置方案均能运行，蓄力招式能主动释放，单项检查复用同档参照', () => {
  const all = 试算({ pairs: 2 });
  assert.ok(all.every(x => !x.合计.无效指令局));
  const partial = 试算({ only: '蓄力爆发', pairs: 2 });
  assert.equal(partial.length, 2);
  assert.deepEqual(partial, all.filter(x => x.名称 === '蓄力爆发' || (x.参照 && x.档位 === 2)));
  const r = partial.find(x => !x.参照).合计;
  assert.ok(r.生效局 > 0 && r.前提局 >= r.生效局 && r.场次 >= r.前提局);
});

test('首领按所属阵营统计，极端配置能标出首轮胜负', () => {
  const { 战况 } = 试招场景({ 饰品: { 效果: { 伤害: '+100', 命中: '+100', 遁速: '+10' } } }, {});
  const a = 首领试算(战况, '试招者', { pairs: 4 });
  const b = 首领试算(战况, '对手', { pairs: 4 });
  assert.equal(a.合计.首轮胜, b.合计.首轮负);
  assert.ok(a.提示.some(n => n.includes('首轮结束')));
  assert.ok(b.提示.some(n => n.includes('首轮落败')));
});

test('配置错误会指出问题，避免对无效场景输出胜率', () => {
  const scene = 试招场景({}, {});
  assert.throws(() => 对战(scene, { pairs: 0 }), /pairs/);
  assert.throws(() => 试算({ only: '不存在' }), /未知方案/);
  assert.throws(() => 首领试算(scene.战况, '场外单位'), /在场/);
  scene.战况.结束 = true;
  assert.throws(() => 对战(scene), /开战前/);
});
