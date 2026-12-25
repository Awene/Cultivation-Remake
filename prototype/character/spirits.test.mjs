import test from 'node:test';
import assert from 'node:assert/strict';
import { 调整器灵 } from './spirits.mjs';
import { 生成人物 } from './generate.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 结算战斗 } from '../combat/session.mjs';
import example from '../combat/example.json' with {type:'json'};

const call=(存档,操作,extra)=>调整器灵({器灵:'凝霜',操作,...extra},{存档});
function fixture(){
  const {人物,功法库,物品库,...开战}=structuredClone(example.战况);
  const s=结算战斗({人物,功法库,物品库},{},{开战}).存档;
  s.人物.凝霜={种族:'物化生灵',原身:'剑灵'};
  s.人物.秦烈.持有.装备.斩岩剑.完整度=78;
  call(s,'绑定',{持有者:'秦烈',装备ID:'斩岩剑'});
  return s;
}
test('离体移除持有实例及战内外配装，跨轮归器保留完整度与原配置',()=>{
  const s=fixture(),p=s.人物.秦烈;
  const old=structuredClone(p.战斗配装.装备栏.武器一);
  call(s,'离体');
  assert.equal(p.战斗配装.装备栏.武器一,undefined);
  assert.equal(p.持有.装备.斩岩剑,undefined);
  assert.equal(s.战况.参战.秦烈.装备栏.武器一,undefined);
  assert.throws(()=>读取配装(p.持有.装备,{装备栏:{武器一:old}}),/未持有/);
  assert.throws(()=>call(s,'离体'),/已经/);
  const next=结算战斗(JSON.parse(JSON.stringify(s)),{}).存档;
  assert.equal(call(next,'归器').已归位,true);
  assert.deepEqual(next.战况.参战.秦烈.装备栏.武器一,old);
  assert.equal(next.人物.秦烈.持有.装备.斩岩剑.完整度,78);
  assert.equal(next.人物.凝霜.离体本源,undefined);
  assert.throws(()=>call(next,'归器'),/不符/);
  assert.doesNotThrow(()=>结算战斗(next,{}));
});
test('归器时同名实例和被占槽位均保留',()=>{
  const s=fixture(),p=s.人物.秦烈;
  const copy=structuredClone(p.持有.装备.斩岩剑);
  delete copy.本源ID;
  call(s,'离体');
  p.持有.装备.斩岩剑=copy;
  p.战斗配装.装备栏.武器一='斩岩剑';
  const r=call(s,'归器');
  assert.equal(r.已归位,false);
  assert.equal(p.战斗配装.装备栏.武器一,'斩岩剑');
  assert.notEqual(r.装备ID,'斩岩剑');
  assert.equal(p.持有.装备[r.装备ID].本源ID,s.人物.凝霜.本源ID);
  assert.equal(call(s,'离体').装备ID,r.装备ID);
  assert.equal(p.持有.装备.斩岩剑,copy);
});
test('绑定跟随正式实例转移，共用定义的另一件装备保持可用',()=>{
  const {人物:p,物品库}=生成人物({姓名:'甲',L:2},{随机:()=>.3});
  const s={人物:{甲:p,乙:{持有:{装备:{}}},凝霜:{种族:'物化生灵'}},物品库};
  const [id,item]=Object.entries(p.持有.装备)[0];
  const old=structuredClone(物品库);
  s.人物.乙.持有.装备.同款=structuredClone(item);
  call(s,'绑定',{持有者:'甲',装备ID:id});
  s.人物.乙.持有.装备.收下=item;
  delete p.持有.装备[id];
  assert.equal(call(s,'离体').持有者,'乙');
  assert.ok(s.人物.乙.持有.装备.同款);
  assert.equal(s.人物.乙.持有.装备.收下,undefined);
  assert.deepEqual(物品库,old);
});
