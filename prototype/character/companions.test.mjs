import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成人物, 人物工具定义 } from './generate.mjs';
import { 实力档位 } from './biography.mjs';
import { 计划伙伴, 随机伙伴职业 } from './companions.mjs';
import { 结算战斗 } from '../combat/session.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';
import { 层级 } from '../combat/rules.mjs';
import { 创建样本 } from './profile/model.mjs';
import { 视图 } from './profile/views.mjs';

const rng=n=>()=>(n=(Math.imul(n,1664525)+1013904223)>>>0)/2**32;
const base={姓名:'陆离',L:2.2,同阶实力:'强大',战斗倾向:['咒法']};
const make=(经历,more={},seed=77,host={})=>生成人物({...base,生平:[经历],...more},{随机:rng(seed),...host});
const unit=r=>r.人物.持有[r.伙伴搭配.类别][r.伙伴搭配.名称];

test('仅提供姓名与境界也能抽到随行职业，有对应技艺，依整队预算出战',()=>{
  for(const [seed,职业,技艺,类别] of [[5,'机关师','炼器','傀儡'],[11,'驯兽师','驯兽','灵兽'],[23,'机关师','炼器','傀儡']]){
    const request={姓名:'路人',L:2.2};
    const r=生成人物(request,{随机:rng(seed)}),p=r.人物;
    assert.ok(p.生平.includes(职业));
    assert.equal(p.生产倾向[0],技艺);
    assert.ok(p.技艺.生产类[技艺]>0 && p.战斗倾向.length);
    assert.equal(r.伙伴搭配.类别,类别);
    assert.equal(实力档位.indexOf(r.主人档)+r.伙伴搭配.占档,实力档位.indexOf(p.同阶实力));
    assert.equal(p.出战配置?.类别,seed===23?undefined:类别);
    assert.deepEqual(生成人物(request,{随机:rng(seed)}),r);
  }
});

test('随行职业各约八分之一，不覆盖凡人、手填生平和指定倾向',()=>{
  const counts={驯兽师:0,机关师:0};
  const roll=rng(20261225);
  for(let i=0;i<12000;i++){
    const job=随机伙伴职业({L:2},roll());
    if(job) counts[job]++;
  }
  for(const n of Object.values(counts))assert.ok(n>1300 && n<1700);
  for(const more of [{L:0},{生平:[]},{生平:['独行']},{战斗倾向:['阵法']},{生产倾向:['驯兽']},{关键词:['吸血']}]){
    assert.equal(随机伙伴职业({L:2,...more},rng(5)()),undefined);
  }
});

test('由生平选出专属随从，只有出战位引用，技能独立于人物所学',()=>{
  for(const [经历,类别,原型] of [
    ['驯兽师','灵兽'],['机关师','傀儡'],['驭鬼师','灵兽',/魂/],['魂幡修士','灵兽',/幡/],['炼尸师','傀儡',/尸|僵/],
  ]) {
    const r=make(经历), p=r.人物, u=unit(r);
    const {名称,占档}=r.伙伴搭配;
    assert.deepEqual(p.出战配置,{类别,名称});
    assert.equal(Object.keys(p.持有.灵兽).length+Object.keys(p.持有.傀儡).length,1);
    assert.equal(u.数量,1);
    if(原型)assert.match(u.成长.原型,原型);
    assert.ok(u.技能.every(k=>r.功法库[k] && !p.持有.功法.includes(k)));
    assert.equal(实力档位.indexOf(r.主人档)+占档,实力档位.indexOf(p.同阶实力));
    assert.equal(r.配装档,实力档位.indexOf(r.主人档));
    assert.ok(!('伙伴搭配' in p) && !('主人档' in p));
  }
  assert.deepEqual(人物工具定义.function.parameters.required,['姓名','L']);
  assert.throws(()=>make('驯兽师',{伙伴占档:0}),/不接受/);
});

test('独行、凡人、预算不足和生产随行都不占战斗档位',()=>{
  for(const r of [make('独行',{生产倾向:['驯兽']}),make('常年采集',{L:0})]) {
    assert.equal(r.伙伴搭配.概率,0);
    assert.deepEqual(r.人物.持有.灵兽,{});
    assert.deepEqual(r.人物.持有.傀儡,{});
  }
  for(const 同阶实力 of ['入门','普通']) {
    const r=make('炼尸师',{同阶实力,L:3});
    assert.equal(r.伙伴搭配.占档,0);
    assert.equal(r.主人档,同阶实力);
    assert.equal(unit(r).大境界,'筑基');
    assert.ok(!r.人物.出战配置);
  }
  const p=make('生产灵兽',{生产倾向:['医术']});
  assert.equal(unit(p).生产特长,'医术');
  assert.ok(!p.人物.出战配置);
  assert.equal(p.伙伴搭配.占档,0);
  assert.equal(p.主人档,'强大');
  const a=make('独行',{生产倾向:['医术']});
  assert.deepEqual(a.物品库,p.物品库);
  assert.deepEqual(a.人物.持有.功法,p.人物.持有.功法);
});

test('战斗分档不改主人财富、根基、生产熟练度及寿元，量力安排境界',()=>{
  for(const L of [1,1.2,2,2.4,4.2,8.4]) {
    const options={L,生产倾向:['驯兽','炼器']};
    const a=make('独行',options).人物;
    for(const 角色 of ['驯兽师','机关师']){
      const r=make(角色,options), b=r.人物, u=unit(r);
      assert.equal(a.持有.灵石,b.持有.灵石);
      for(const k of ['属性','寿元','修炼进度','灵根','战斗倾向'])assert.deepEqual(a[k],b[k]);
      assert.deepEqual(a.技艺.生产类,b.技艺.生产类);
      assert.ok(a.技艺.战斗类.咒法>b.技艺.战斗类.咒法);
      if(u.修炼进度)assert.ok(层级(u.修炼进度.大境界,u.修炼进度.小境界)<=L);
      else assert.equal(层级(u.大境界),Math.floor(L));
    }
  }
});

test('自然抽取兼顾生产倾向顺位、财富及战斗主修，特殊来历不会随机出现',()=>{
  const plan=(生产,灵石=100,首骰=0)=>计划伙伴({姓名:'甲',生平:[]},2,{生产,灵石,战斗:['御物'],同阶实力:'普通'},首骰);
  assert.ok(plan(['驯兽','炼器']).概率>plan(['炼器','驯兽']).概率);
  assert.ok(plan(['炼器'],300).概率>plan(['炼器'],20).概率);
  const roll=rng(38);
  let carried=0;
  for(let i=0;i<150;i++) {
    const {伙伴}=plan([],100,roll());
    if(!伙伴)continue;
    carried++;
    assert.match(伙伴.单位.成长.原型,/剑灵|匣|隼|鸢|机关鸟/);
  }
  assert.ok(carried>0 && carried<50);
});

test('独立生成的同名伙伴可合并进库、同轮出战和战后回写',()=>{
  const save={人物:{},功法库:{},物品库:{}},参战={};
  let name;
  for(const id of ['甲','乙']){
    const r=make('驯兽师',{},77,{人物ID:id});
    save.人物[id]=r.人物;
    参战[id]={阵营:id};
    Object.assign(save.功法库,r.功法库);
    Object.assign(save.物品库,r.物品库);
    name??=r.伙伴搭配.名称;
    assert.equal(name,r.伙伴搭配.名称);
    assert.ok(unit(r).技能.every(k=>k.startsWith(id+'/伙伴/')));
  }
  const r=结算战斗(save,{}, {开战:{类型:'死斗',参战},种子:350});
  const state=r.存档.战况;
  assert.equal(r.战报.filter(e=>e.事件==='放出').length,2);
  assert.notEqual(state.参战.甲.当前出战,state.参战.乙.当前出战);
  const index=建立功法索引({...state,功法库:save.功法库});
  for(const id of ['甲','乙']){
    const pet=state.参战[id].当前出战;
    assert.deepEqual([...index.get(pet).keys()],save.人物[id].持有.灵兽[name].技能);
    assert.equal(state.参战[pet].阵营,id);
  }
  const end=结算战斗(r.存档,{}, {战斗事件:{类型:'剧情中断',原因:'离开'}});
  for(const id of ['甲','乙'])assert.deepEqual(end.存档.人物[id].持有.灵兽[name].技能,save.人物[id].持有.灵兽[name].技能);
});

test('预览区分随行、出战和独行，人物数据可按原参数复现',()=>{
  for(const [经历,标题] of [['机关师','出战伙伴'],['生产灵兽','随行伙伴'],['独行','独行']]){
    const sample=创建样本({...base,生平:[经历]},18);
    const html=视图.companions[1](sample);
    assert.ok(html.includes(标题));
    for(const a of sample.伙伴) for(const t of a.技能) assert.ok(html.includes(t.术.名称));
    assert.deepEqual(创建样本(sample.数据.生成入参,18).数据,sample.数据);
  }
});
