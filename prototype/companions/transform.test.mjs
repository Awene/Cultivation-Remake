import test from 'node:test';
import assert from 'node:assert/strict';
import example from '../combat/example.json' with {type:'json'};
import { 编入战况 } from '../combat/companions.mjs';
import { 结算战斗 } from '../combat/session.mjs';
import { 生成伙伴, 登记伙伴 } from './generate.mjs';
import { 化形许可, 化形灵兽 } from './transform.mjs';
import { 创建样本, 试化形 } from './preview/model.mjs';

const 随机=()=>.32;
const 请求={类别:'灵兽',原型:'青丘狐',名称:'白狐',L:2.2,Q:4,生产特长:'炼丹'};
function scene(extra={},野外=false) {
  const {人物,功法库,物品库,...开战}=structuredClone(example.战况),存档={人物,功法库,物品库};
  const x=生成伙伴({...请求,...extra},{存档,随机});
  const 单位=登记伙伴(存档,x,野外?{所在地点:'青丘'}:{主人:'顾青'});
  if(!野外)人物.顾青.出战配置={类别:'灵兽',名称:'白狐'};
  return {存档,开战,单位};
}
const end=存档=>结算战斗(存档,{}, {战斗事件:{类型:'剧情中断',原因:'秘境坍塌'}}).存档;
test('五档化形门槛只看大境界，失败时存档保持原状',()=>{
  const stages=['炼虚','化神','元婴','金丹','筑基'];
  for(const [Q,最低境界] of stages.entries()){
    const L=6-Q;
    const {存档,单位}=scene({Q,L:L-.6});
    assert.equal(化形许可(单位).最低境界,最低境界);
    const old=structuredClone(存档);
    assert.throws(()=>化形灵兽({目标:'白狐'},{存档,随机}),new RegExp(最低境界));
    assert.deepEqual(存档,old);
    assert.equal(化形许可(scene({Q,L}).单位).允许,true);
  }
});
test('化形保留原身、寿元、五维、技能和伤势，移除原兽，不能再次化形',()=>{
  const {存档,单位}=scene();
  单位.资源池.气血损失=5;
  assert.throws(()=>化形灵兽({目标:'白狐',姓名:'顾青'},{存档,随机}),/占用/);
  const {人物:p}=化形灵兽({目标:'白狐',主人:'顾青',姓名:'白灵'},{存档,随机});
  assert.equal(p.种族,'妖族');
  assert.equal(p.原身,单位.种族);
  assert.equal(p.类别,undefined);
  assert.deepEqual(p.属性,单位.属性);
  assert.deepEqual(p.寿元,单位.寿元);
  assert.deepEqual(p.先天属性,单位.成长.先天属性);
  assert.notStrictEqual(p.先天属性,p.属性);
  assert.deepEqual(p.持有.功法,单位.技能);
  assert.ok(p.技艺.生产类.炼丹>0);
  assert.equal(p.资源池.气血损失,5);
  assert.equal(存档.人物.顾青.出战配置,undefined);
  assert.equal(存档.人物.顾青.持有.灵兽.白狐,undefined);
  assert.throws(()=>化形灵兽({目标:'白狐'},{存档,随机}),/找不到/);
});
test('战中化形取实时数值、继承阵营并释放出战位，跨轮和战后不再回写原兽',()=>{
  const {存档,开战}=scene();
  const s=结算战斗(存档,{}, {开战}).存档;
  const slot=s.战况.参战.白狐;
  s.战况.人物.白狐.资源池.气血损失=9;
  s.战况.人物.白狐.资源池.战斗状态=[{名称:'蓄力',层数:2}];
  const r=化形灵兽({目标:'白狐',姓名:'白灵'},{存档:s,随机});
  assert.equal(r.参战,true);
  assert.equal(s.战况.参战.白灵.阵营,slot.阵营);
  assert.equal(r.人物.资源池.气血损失,9);
  assert.equal(r.人物.资源池.战斗状态[0].层数,2);
  assert.equal(s.战况.参战.顾青.当前出战,undefined);
  assert.equal(s.战况.出战记录.白狐,undefined);
  assert.equal(s.战况.参战.白狐,undefined);
  const save=end(结算战斗(s,{}).存档);
  assert.equal(save.人物.白灵.种族,'妖族');
  assert.equal(save.人物.顾青.持有.灵兽.白狐,undefined);
});
test('野外两只灵兽战中化形一只，余群仍能正常回写',()=>{
  const {存档,开战,单位}=scene({},true);
  单位.数量=2;
  const s=结算战斗(存档,{}, {开战:编入战况(开战,{名称:'白狐',类别:'灵兽',单位,阵营:'青岚'})}).存档;
  化形灵兽({目标:'白狐',序号:2,姓名:'白灵'},{存档:s,随机});
  assert.equal(s.战况.集群.白狐.数量,1);
  const save=end(s);
  assert.equal(save.人物.白灵.所在地点,'青丘');
  assert.equal(save.野生灵兽.白狐.数量,1);
});
test('剑灵、鬼魂化形沿用对应种族，预览不改变当前样本',()=>{
  for(const [原型,种族] of [['剑灵','物化生灵'],['鬼魂','冥族']]){
    const sample=创建样本({...请求,原型},37),old=structuredClone(sample.存档);
    assert.equal(试化形(sample).人物.种族,种族);
    assert.deepEqual(sample.存档,old);
  }
});
