import test from 'node:test';
import assert from 'node:assert/strict';
import { 层级, 读数, 命中, 伤害 } from '../combat/rules.mjs';
import { 五维, 先天分配合规 } from '../growth/curves.mjs';
import { 天资档位, 天资分布, 灵根分布, 体质分布, 体质库, 生成人物根基 } from './talent.mjs';

const 数量表 = { 单灵根: 1, 双灵根: 2, 三灵根: 3, 四灵根: 4 };
const 总点 = x => Object.values(x).reduce((a, b) => a + b, 0);
function 随机源(seed = 42) {
  return { 随机: () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 };
}

test('凡人不暗抽灵根，指定天资、五行也不改变未检测状态', () => {
  for (const 天资 of 天资档位) {
    const result = 生成人物根基({ L: 0, 天资 }, 随机源());
    assert.deepEqual(result.灵根, { 品阶: '未检测', 五行: ['未知'] });
    for (const 五行倾向 of [...'金木水火土', '混沌']) {
      assert.deepEqual(生成人物根基({ L: 0, 天资, 五行倾向 }, 随机源()), result);
    }
  }
});

test('每档天资逐百分位核验灵根分布，五灵根原概率全部归入四灵根', () => {
  assert.deepEqual(灵根分布.劣等, [95, 5, 0, 0]);
  assert.deepEqual(灵根分布.普通, [65, 30, 5, 0]);
  for (const 天资 of 天资档位) {
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 100; i++) {
      const { 灵根 } = 生成人物根基({ L: 1, 天资 }, { 随机: () => (i + 0.5) / 100 });
      counts[4 - 数量表[灵根.品阶]]++;
    }
    assert.deepEqual(counts, 灵根分布[天资]);
  }
});

test('一到四种属性互异，必含指定项。混沌可独立指定，不会凑成五灵根', () => {
  const env = 随机源();
  for (const 天资 of 天资档位) {
    for (const 五行倾向 of [undefined, ...'金木水火土', '混沌']) {
      for (let i = 0; i < 100; i++) {
        const { 灵根 } = 生成人物根基({ L: 3.2, 天资, 五行倾向 }, env);
        const { 品阶, 五行 } = 灵根;
        assert.equal(五行.length, 数量表[品阶]);
        assert.equal(new Set(五行).size, 五行.length);
        if (五行倾向) assert.ok(五行.includes(五行倾向));
        assert.equal(五行.includes('混沌'), 五行倾向 === '混沌');
      }
    }
  }
});

test('独立和互补两条路径各自保留体质概率。互补时相对较弱的灵根对应较强体质', () => {
  const 品阶表 = ['凡体', '灵体', '道体', '仙体'];
  for (const 天资 of 天资档位) {
    for (const 互补 of [true, false]) {
      const counts = [0, 0, 0, 0];
      let previous = 3;
      for (let i = 0; i < 100; i++) {
        const u = (i + 0.5) / 100;
        // 灵根品阶、其余五行、是否互补、独立分位。
        const n = 数量表[生成人物根基({ L: 1, 天资 }, { 随机: () => u }).灵根.品阶];
        const draws = [u, ...Array(n - 1).fill(0), 互补 ? 0 : 0.8, u];
        const r = 生成人物根基({ L: 1, 天资, 五行倾向: '木' }, { 随机: () => draws.shift() ?? 0 });
        const k = 品阶表.indexOf(r.体质.品阶);
        counts[k]++;
        if (互补) assert.ok(previous >= k);
        previous = k;
      }
      assert.deepEqual(counts, 体质分布[天资]);
    }
  }
});

test('覆盖全部境界与小境界，随机不出绝世，先天点数合规，后天按每次突破加五点', () => {
  const env = 随机源(789);
  for (const [k, 比例] of Object.values(天资分布).entries()) {
    assert.equal(总点(比例), 100);
    assert.equal(比例.at(-1), 0);
    for (const 小 of k ? [0, 0.2, 0.4] : [0]) {
      const L = k + 小;
      for (const source of [{ 随机: () => 0 }, { 随机: () => 1 - Number.EPSILON }, env]) {
        const { 天资, 境界, 体质, 先天属性, 属性 } = 生成人物根基({ L }, source);
        assert.equal(层级(境界.大境界, 境界.小境界), L);
        assert.notEqual(天资, '绝世');
        assert.ok(先天分配合规(体质.品阶, 先天属性));
        const 次数 = Math.max(0, k - 1);
        assert.equal(总点(属性) - 总点(先天属性), 5 * 次数);
        for (const key of 五维) assert.ok(属性[key] >= 先天属性[key] && 属性[key] <= 先天属性[key] + 2 * 次数);
      }
    }
  }
});

test('同一随机序列可复现，修改档案不影响体质库和下一人', () => {
  const run = () => 生成人物根基({ L: 3.4, 天资: '绝世' }, 随机源());
  const one = run(), two = run();
  assert.deepEqual(one, two);
  one.体质.效果.命中 = '+999';
  one.境界.大境界 = '大乘';
  one.属性.悟性 = 99;
  assert.deepEqual(run(), two);
});

test('体质示例接入战斗常驻效果，分别验证攻守判定、遁速和承伤', () => {
  const unit = 体质 => 读数({
    体质, 修炼进度: { 大境界: '金丹', 小境界: '前期' },
    属性: { 根骨: 10, 气感: 10, 机敏: 10, 神魂: 10 },
    技艺: { 战斗类: {} }, 持有: { 装备: {} },
    资源池: { 气血损失: 0, 灵气损失: 0, 战斗状态: [], 常规状态: [] },
  }, {});
  const base = unit(体质库.凡体[0]);
  const [剑, 心] = 体质库.灵体.map(unit);
  const [雷, 圣] = 体质库.道体.map(unit);
  const [虚, 生] = 体质库.仙体.map(unit);
  const check = (攻, 守, 方式) => 命中(攻, 守, 方式, 0, 10, 10);
  assert.equal(check(剑, base, '御物').攻加值 - check(base, base, '御物').攻加值, 1);
  assert.equal(check(base, 心, '神识').守加值 - check(base, base, '神识').守加值, 1);
  assert.equal(check(base, 虚, '近身').守加值 - check(base, base, '近身').守加值, 2);
  assert.equal(雷.遁速, 1296);
  for (const [守, 倍率] of [[圣, 0.94], [生, 0.9]]) {
    assert.equal(伤害({ 攻: base, 守, 方式: '御物' }).受伤倍率, 倍率);
  }
});

test('拒绝无效 L、手填灵根或体质、非法五行和越界随机源', () => {
  for (const L of [undefined, 0.2, -1, 1.1, 3.6, 9, '1', NaN]) assert.throws(() => 生成人物根基({ L }), /L 取/);
  for (const extra of [{ 灵根: '五灵根' }, { 体质: '仙体' }, { 五行倾向: '阴' }, { 天资: '天才' }]) {
    assert.throws(() => 生成人物根基({ L: 1, ...extra }));
  }
  for (const x of [1, -0.1, NaN]) assert.throws(() => 生成人物根基({ L: 1 }, { 随机: () => x }), /随机源/);
});
