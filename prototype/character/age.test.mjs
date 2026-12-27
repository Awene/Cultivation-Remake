import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成岁月 } from './age.mjs';
import { 生成人物, 人物工具定义 } from './generate.mjs';
import { 境界历程 } from '../growth/cultivation.mjs';

test('生成时生平洗髓确实加点才占用本境机会', () => {
  const 生成=生平=>生成人物({姓名:'元清',L:4,生平},{随机:()=>.32}).人物;
  assert.equal(生成(['曾经洗髓']).修炼进度.已洗髓,true);
  assert.equal(生成([]).修炼进度.已洗髓,undefined);
});

test('同一入道年龄和进度下，四灵根八十六岁进炼气后期，单灵根三十岁', () => {
  const 到后期 = 品阶 => {
    const seq = [0.5,0.5,0,0.5];
    const p = { 境界: { 大境界:'炼气', 小境界:'后期' }, 灵根:{品阶}, 属性:{气感:10,根骨:10}, 生平:['游历'] };
    return 生成岁月(p, () => seq.shift());
  };
  assert.equal(到后期('四灵根').寿元.年龄,86);
  assert.equal(到后期('单灵根').寿元.年龄,30);
});

test('人物生成全境界余寿为正，凡人不暗修，生平和外观年龄不由工具强填', () => {
  for (const [i,L] of 人物工具定义.function.parameters.properties.L.enum.entries()) {
    for (const 随机 of [() => 0, () => 0.5, () => 0.99999]) {
      const { 人物:p, 剩余寿命 } = 生成人物({姓名:'甲',L,生平:[]}, {随机});
      assert.deepEqual(p.生平,[]);
      assert.equal(p.寿元.寿命,境界历程[i].寿命);
      assert.equal(p.寿元.外观年龄,undefined);
      assert.ok(Number.isInteger(p.寿元.年龄) && 剩余寿命 > 0);
      assert.equal(剩余寿命,p.寿元.寿命 - p.寿元.年龄);
      if (!L) assert.equal(p.修炼进度.修炼进度,0);
    }
  }
  assert.throws(() => 生成人物({姓名:'乙',L:1,年龄:50}),/不接受/);
});

test('允许根据瓶颈与修行速度推断生平，明确给定的生平优先', () => {
  const 生成 = 生平 => 生成人物({姓名:'甲',L:5.4,天资:'劣等',生平}, {随机:()=>0.01});
  assert.deepEqual(生成().人物.生平, ['奇遇连连','久困瓶颈']);
  const tag = ['屡次燃寿','多次突破失败','寿元将尽'];
  const r = 生成(tag);
  assert.deepEqual(r.人物.生平,tag);
  assert.equal(r.人物.修炼进度.修炼进度,100);
  assert.ok(r.剩余寿命 >= 1 && r.剩余寿命 <= 5);
});
