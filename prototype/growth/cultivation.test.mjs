import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成功法 } from '../arts/generate.mjs';
import { 境界历程, 灵气供需, 打坐试算, 每年秒数, 突破增寿 } from './cultivation.mjs';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' ≠ ' + b);
function 示例() {
  const 人 = { 属性: { 根骨: 10, 气感: 10 }, 灵根: { 品阶: '四灵根', 五行: ['金','木','水','火'] },
    修炼进度: { 大境界: '炼气', 小境界: '前期', 修炼进度: 0, 丹毒: 60, 天谴: 8 },
    运转功法: { 心法: '经' }, 持有: { 功法: ['经'] } };
  const { 功法 } = 生成功法({ L:1, Q:0, 类型:'心法', 五行:'火' }, { 随机: () => 0.4 });
  return { 人物: { 甲: 人 }, 功法库: { 经: 功法 }, 地点: { 世界: '凡界', 具体地点: '荒野' } };
}
const 算 = (s, env, 时长秒 = 每年秒数) => 打坐试算(s, { 人物:'甲', 时长秒 }, env);

test('浓度是当前值，缺省用界域，显式零保留，供需相当时一倍，继续增加收益递减', () => {
  assert.deepEqual(灵气供需(1, '凡界'), { 浓度:1, 来源:'界域', 需求:1, 供需比:1, 倍率:1 });
  assert.equal(灵气供需(1,'灵界').浓度,10);
  assert.equal(灵气供需(1,'冥界').浓度,0.25);
  assert.equal(灵气供需(1,'未知').来源,'默认');
  assert.equal(灵气供需(1,'地球',{界域基础:2}).浓度,2);
  const s = 示例(), before = structuredClone(s);
  const at = 灵气浓度 => 算(s, { 灵气浓度, 界域基础:10 });
  assert.equal(at(0).进度增加,0);
  assert.equal(at(0).排毒,0);
  assert.equal(at(1).灵气.倍率,1);
  assert.ok(at(3).进度增加 - at(2).进度增加 < at(2).进度增加 - at(1).进度增加);
  assert.ok(at(9999).灵气.倍率 < 2);
  assert.throws(() => at(-1),/浓度/);
  assert.deepEqual(s,before);
  s.地点.灵气浓度=0;
  assert.equal(算(s).进度增加,0);
  assert.equal(at(2).灵气.浓度,2);
});

test('实装心法按当前境界换算，灵根不合减半，混沌通用，低阶心法衰减', () => {
  const s = 示例();
  close(算(s).年进度,100/12);
  s.功法库.经.五行 = '土';
  close(算(s).年进度,50/12);
  s.功法库.经.五行 = '混沌';
  close(算(s).年进度,100/12);
  s.人物.甲.修炼进度.大境界 = '筑基';
  assert.equal(算(s).心法.倍率,0.1);
  s.人物.甲.运转功法.心法 = null;
  assert.equal(算(s).心法.契合,null);
  s.人物.甲.运转功法.心法 = '断链';
  assert.throws(() => 算(s),/心法/);
});

test('一秒打坐保留小数，进度满后照常排毒，天谴不变', () => {
  const s = 示例();
  close(算(s,{},1).进度增加 * 每年秒数, 100/12);
  const p = s.人物.甲;
  p.修炼进度.修炼进度 = 100;
  p.资源池 = { 常规状态: [{ 效果: { 修炼速度: '+20%' } }] };
  p.属性.根骨 = 20;
  const r = 算(s);
  close(r.正常进度,10);
  assert.equal(r.进度增加,0);
  close(r.排毒,24);
  assert.equal(r.修炼进度.天谴,8);
  assert.equal(算(s,{},100 * 每年秒数).修炼进度.丹毒,0);
  assert.throws(() => 算(s,{},0.25),/时长/);
  p.灵根 = { 品阶:'未检测', 五行:['未知'] };
  assert.throws(() => 算(s),/灵根/);
  Object.assign(p.修炼进度, { 大境界:'凡人', 小境界:'凡人' });
  assert.throws(() => 算(s),/引气/);
});

test('每阶段独立增寿，跨境只加差额，保留已用掉的寿命', () => {
  assert.deepEqual(境界历程.filter(s=>s.小境界==='后期').map(s=>s.寿命), [130,220,400,760,1480,2880,5580,10980]);
  for (const [i,s] of 境界历程.entries()) if (i)
    assert.equal(突破增寿(境界历程[i-1],s), s.增寿);
  assert.equal(124 + 突破增寿(境界历程[3], 境界历程[4]),174);
  assert.equal(突破增寿(境界历程[3],境界历程[3]),0);
});
