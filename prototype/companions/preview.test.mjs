import test from 'node:test';
import assert from 'node:assert/strict';
import { 初始, 创建样本, 导出样本, 试改, 复现, 示例功法, 读取功法, 原型库 } from './preview/model.mjs';

const 默认 = 类别 => 创建样本(初始[类别].请求,初始[类别].编号);
const 换招 = {技能改造:[{槽位:1}]};

test('全部伙伴原型可显示参战属性、精华与技能文本',()=>{
  for(const {类别,名} of 原型库) for(const 原型 of 名){
    const s=创建样本({类别,原型,L:2,Q:3},42);
    assert.equal(s.技能.length,2);
    assert.ok(s.v.气血上限>0 && s.v.灵气上限>0);
    assert.ok(s.部件.every(x=>x.总量>0));
    for(const x of s.技能) {
      assert.equal(x.词条.length,x.术.特殊效果?.length??0);
      assert.doesNotMatch(x.词条.join('')+x.耗费,/NaN|undefined/);
    }
  }
});

test('灵兽学习功法后再升阶，回放保留换招结果和成长数值',()=>{
  const s=默认('灵兽'), old=structuredClone(s);
  const [原书]=示例功法();
  const 术=读取功法(JSON.stringify({成品:{功法:原书}}));
  const learned=试改(s,换招,123,术);
  const grown=试改(learned,{L:3},456);
  assert.deepEqual(s,old);
  assert.equal(learned.技能[1].id,s.技能[1].id);
  assert.equal(grown.技能[0].术.名称,原书.名称);
  assert.notDeepEqual(grown.技能[0].词条,learned.技能[0].词条);
  const result=导出样本(grown);
  assert.deepEqual(导出样本(复现(JSON.stringify(result))),result);
});

test('傀儡同阶改装保留另一技能，禁止按灵兽方式学习',()=>{
  const s=默认('傀儡');
  const next=试改(s,{技能改造:[{槽位:2,关键词:['治疗']}]},98);
  assert.deepEqual(next.技能[0],s.技能[0]);
  assert.notEqual(next.技能[1].id,s.技能[1].id);
  assert.throws(()=>试改(s,换招,12,示例功法()[0]),/灵兽/);
});

test('低阶样本升地品开启第二槽，非法改动不污染已有样本',()=>{
  const s=创建样本({类别:'灵兽',原型:'青丘狐',L:0,Q:0},28);
  assert.throws(()=>试改(s,换招,32,示例功法()[0]),/越阶/);
  assert.equal(试改(s,{Q:3},33).技能.length,2);
  assert.equal(s.技能.length,1);
  assert.throws(()=>复现('{}'),/样本/);
});
