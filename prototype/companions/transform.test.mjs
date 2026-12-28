import test from 'node:test';
import assert from 'node:assert/strict';
import example from '../combat/example.json' with {type:'json'};
import { 编入战况 } from '../combat/companions.mjs';
import { 结算战斗 } from '../combat/session.mjs';
import { 记时 } from '../growth/clock.mjs';
import { 每年秒数 } from '../growth/cultivation.mjs';
import { 推进灵兽时间 } from './growth.mjs';
import { 生成伙伴, 登记伙伴, 进化伙伴 } from './generate.mjs';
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
function 推进(存档,开战,战斗事件,指令={}) {
  存档.时间??={年:1,月:1,日:1,时辰:'子时',秒:0};
  const start=存档.战况??开战;
  const r=结算战斗(存档,指令, {开战,战斗事件});
  记时(r.存档,'顾青',r.耗时秒,start.参战,start.出战记录);
  return JSON.parse(JSON.stringify(r.存档));
}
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
test('跨楼出战后化形先结清全群时间，续战和零秒停战不漏计、不重计',()=>{
  const {存档,开战,单位}=scene();
  单位.数量=3;
  单位.寿元.年内已过秒=每年秒数-1;
  const expected=structuredClone(存档);
  推进灵兽时间(expected,2);
  const 对照=expected.人物.顾青.持有.灵兽.白狐;
  const s=推进(推进(存档,开战));
  assert.equal(s.战况.出战记录.白狐.待结秒,2);
  s.战况.人物.白狐.寿元.寿命-=3;
  s.战况.人物.白狐.资源池.气血损失=9;
  const {人物:p}=化形灵兽({目标:'白狐',姓名:'白灵'},{存档:s,随机});
  const 余群=s.人物.顾青.持有.灵兽.白狐;
  assert.equal(余群.数量,2);
  assert.deepEqual(余群.寿元,对照.寿元);
  assert.deepEqual(余群.修炼进度,对照.修炼进度);
  assert.deepEqual(p.寿元,{...对照.寿元,寿命:对照.寿元.寿命-3});
  assert.equal(p.修炼进度.修炼进度,对照.修炼进度.修炼进度);
  assert.equal(p.资源池.气血损失,9);
  assert.equal(余群.资源池.气血损失,0);
  assert.equal(s.人物.顾青.出战配置.名称,'白狐');
  const save=推进(推进(s),undefined,{类型:'剧情中断',原因:'停战'});
  assert.equal(save.时间.秒,3);
  assert.equal(save.人物.白灵.寿元.年内已过秒,2);
  assert.equal(save.人物.顾青.持有.灵兽.白狐.寿元.年内已过秒,2);
  assert.equal(save.战况,undefined);
});
test('待结秒恰好突破化形门槛时先突破，继承新技能并能继续战斗',()=>{
  const {存档,开战,单位}=scene({L:1.4});
  单位.修炼进度.修炼进度=99.9999999999;
  assert.equal(化形许可(单位).允许,false);
  const expected=structuredClone(存档);
  推进灵兽时间(expected,1);
  const 对照=expected.人物.顾青.持有.灵兽.白狐;
  const s=推进(存档,开战);
  const {人物:p}=化形灵兽({目标:'白狐',姓名:'白灵'},{存档:s,随机});
  assert.equal(p.修炼进度.大境界,'筑基');
  assert.deepEqual(p.属性,对照.属性);
  assert.deepEqual(p.传承技能,对照.技能);
  assert.deepEqual(s.功法库,expected.功法库);
  assert.equal(推进(s).人物.白灵.寿元.年内已过秒,2);
});
test('收回后化形结清待结秒且不重新入场，余群再出战只累计新的秒数',()=>{
  const {存档,开战,单位}=scene();
  单位.数量=2;
  const s=推进(推进(存档,开战),undefined,undefined,{顾青:{额外:{类型:'收回'}}});
  assert.equal(s.战况.参战.白狐.离场,'收回');
  const {人物:p,参战}=化形灵兽({目标:'白狐',姓名:'白灵'},{存档:s,随机});
  assert.equal(参战,false);
  assert.equal(p.寿元.年内已过秒,2);
  assert.equal(s.战况.参战.白灵,undefined);
  const again=推进(s,undefined,undefined,{顾青:{额外:{类型:'放出',名称:'白狐',类别:'灵兽'}}});
  assert.equal(again.战况.出战记录.白狐.待结秒,1);
  const save=推进(again,undefined,{类型:'剧情中断',原因:'停战'});
  assert.equal(save.人物.顾青.持有.灵兽.白狐.寿元.年内已过秒,3);
});
test('待结秒耗尽寿元时不能化形，失败不改动存档',()=>{
  const {存档,开战,单位}=scene();
  单位.寿元.年龄=单位.寿元.寿命-1;
  单位.寿元.年内已过秒=每年秒数-1;
  const s=推进(存档,开战),old=structuredClone(s);
  assert.throws(()=>化形灵兽({目标:'白狐',姓名:'白灵'},{存档:s,随机}),/寿尽/);
  assert.deepEqual(s,old);
});
test('进化保留两条特效的带代价阵法，化形后接续原阵并沿用传承技能校验',()=>{
  const {存档,开战}=scene({L:2.4,Q:1,战斗倾向:['阵法'],关键词:['降低伤害']});
  const {单位}=进化伙伴({主人:'顾青',目标:'白狐',Q:4},{存档,随机});
  const [功法]=单位.技能,术=存档.功法库[功法];
  assert.equal(术.类型,'阵法');
  assert.ok(术.代价);
  assert.equal(术.特殊效果.length,2);
  单位.修炼进度.修炼进度=99.9999999999;
  const s=推进(存档,开战);
  s.战况.阵法={狐阵:{功法,阵营:s.战况.参战.白狐.阵营,维持者:['白狐'],灵气:术.基础数值.灵气容量,已结阵:true}};
  assert.doesNotThrow(()=>推进(s));
  const {人物:p}=化形灵兽({目标:'白狐',姓名:'白灵'},{存档:s,随机});
  assert.notEqual(p.传承技能[0],功法);
  assert.deepEqual(s.战况.阵法.狐阵.维持者,['白灵']);
  assert.equal(s.战况.阵法.狐阵.功法,p.传承技能[0]);
  assert.equal(推进(s).战况.已过轮数,2);
  delete p.传承技能;
  assert.throws(()=>推进(s),/功法代价或补偿词条无效/);
});
test('野外两只灵兽战中化形一只，余群续战后仍能正常回写',()=>{
  const {存档,开战,单位}=scene({},true);
  单位.数量=2;
  const s=结算战斗(存档,{}, {开战:编入战况(开战,{名称:'白狐',类别:'灵兽',单位,阵营:'青岚'})}).存档;
  化形灵兽({目标:'白狐',序号:2,姓名:'白灵'},{存档:s,随机});
  assert.equal(s.战况.集群.白狐.数量,1);
  const save=end(结算战斗(s,{}).存档);
  assert.equal(save.人物.白灵.所在地点,'青丘');
  assert.equal(save.野生灵兽.白狐.数量,1);
});
test('临时遭遇中化形后余群重排，遭遇模板数量与跨轮参战数量一致',()=>{
  const {存档,开战,单位}=scene({},true);
  delete 存档.野生灵兽.白狐;
  delete 单位.所在地点;
  单位.数量=3;
  const s=推进(存档,编入战况(开战,{名称:'白狐',类别:'灵兽',单位,阵营:'青岚'}));
  化形灵兽({目标:'白狐',序号:2,姓名:'白灵'},{存档:s,随机});
  const next=推进(s);
  assert.equal(next.战况.集群.白狐.数量,2);
  assert.equal(next.战况.遭遇记录.白狐.单位.数量,2);
  assert.equal(next.战况.遭遇记录.白狐.数量,undefined);
  assert.ok(end(next).人物.白灵);
});
test('剑灵、鬼魂化形沿用对应种族，预览不改变当前样本',()=>{
  for(const [原型,种族] of [['剑灵','物化生灵'],['鬼魂','冥族']]){
    const sample=创建样本({...请求,原型},37),old=structuredClone(sample.存档);
    assert.equal(试化形(sample).人物.种族,种族);
    assert.deepEqual(sample.存档,old);
  }
});
