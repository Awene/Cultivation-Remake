import test from 'node:test';
import assert from 'node:assert/strict';
import example from '../combat/example.json' with {type:'json'};
import { 生成人物根基 } from './talent.mjs';
import { 生成人物, 人物工具定义 } from './generate.mjs';
import { 五维偏向, 种族表 } from './races.mjs';
import { 读数, 命中, 伤害 } from '../combat/rules.mjs';
import { resolveRound } from '../combat/round.mjs';

function rng(s) {return ()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32;}
test('人物默认人族，巫族可指定炼丹和其他职业',()=>{
  assert.deepEqual(人物工具定义.function.parameters.properties.种族.enum,Object.keys(种族表));
  assert.equal(生成人物根基({L:1}).种族,'人族');
  assert.throws(()=>生成人物根基({L:1,种族:'物族'}),/种族/);
  const {人物}=生成人物({姓名:'青石',种族:'巫族',L:2.2,生产倾向:['炼丹']},{随机:rng(7)});
  assert.equal(人物.种族,'巫族');
  assert.equal(人物.生产倾向[0],'炼丹');
});
test('同一根基抽样，偏向改变五维分配，不增加总点数',()=>{
  const sum=x=>Object.values(x).reduce((a,b)=>a+b,0);
  for(const [种族,key] of Object.entries(五维偏向)) {
    let delta=0;
    for(let i=1;i<=150;i++) {
      const roll=种族=>生成人物根基({L:3.2,种族},{随机:rng(i*104729)}).属性;
      const a=roll('人族'),b=roll(种族);
      assert.equal(sum(a),sum(b));
      delta+=b[key]-a[key];
    }
    assert.ok(delta>0,种族+key);
  }
});
function data(种族,原身) {
  const p={...example.战况.人物.顾青,种族,原身,运转功法:{}};
  return 读数(p,{装备栏:{}},new Map(),{});
}
test('冥族闪避提高，只有神识命中后增加伤害，天魔精神抵抗覆盖神识与幻术',()=>{
  const 攻=data('人族'),冥=data('冥族'),魔=data('域外异类','域外天魔');
  for(const 方式 of ['近身','御物','咒术','神识','幻术']) {
    const 精神=['神识','幻术'].includes(方式);
    const guard=v=>命中(攻,v,方式,0,12,10,null,undefined,()=>.5).守加值;
    assert.equal(guard(冥)-guard(攻),精神?0:2,方式);
    assert.equal(guard(魔)-guard(攻),精神?3:0,方式);
    assert.equal(guard(data('域外异类','虚空巨兽')),guard(攻));
  }
  for(const 方式 of ['近身','御物','咒术','神识','追加','环境']){
    const harm=v=>伤害({攻,守:{...v,灵气:0},方式,已见攻击:{基础:40,攻击:40,穿透:0,灵穿:0}}).气血伤害;
    assert.equal(harm(冥),方式==='神识'?50:harm(攻),方式);
  }
});
test('域外天魔能抵抗负面状态和控制，增益照常生效',()=>{
  function run(施加状态,原身) {
    const s=structuredClone(example.战况),a=s.功法库.art_006;
    Object.assign(s.人物.顾青,{种族:'域外异类',原身});
    const good=施加状态==='护盾';
    a.基础数值.作用范围=2;
    a.品质='地';
    a.特殊效果=[{触发:'阵法轮初',目标:good?'友方':'敌方',...(good?{获得护盾:5}:{施加状态,层数:1})}];
    s.阵法={试:{阵营:good?'青岚':'赤霄',功法:'art_006',维持者:[]}};
    return resolveRound(s,{},{种子:2015}).战报.find(e=>e.目标==='顾青'&&(good?e.事件==='护盾':e.名称===施加状态))?.事件;
  }
  for(const [状态,结果] of [['中毒','状态抵抗'],['封灵','控制抵抗'],['护盾','护盾']]){
    assert.equal(run(状态,'域外天魔'),结果,状态);
    assert.equal(run(状态,'虚空巨兽'),状态==='护盾'?'护盾':'状态',状态);
  }
});
