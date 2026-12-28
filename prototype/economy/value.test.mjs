import test from 'node:test';
import assert from 'node:assert/strict';
import { 估值,合价,价格系数,品质表 } from './value.mjs';
import { 查询价值 } from './tools.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 筑基丹,筑基丹书ID,筑基物品 } from '../consumables/foundation.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 生成消耗品 } from '../consumables/generate.mjs';

const base={大境界:'筑基',品质:'玄'};
const pill={...base,类型:'消耗品',形式:'丹药'};
test('所有境界品质和类别按单件取整，低阶保底，高价合计越界拒绝',()=>{
  for(const [k,row] of Object.entries(价格系数)) for(const [L,realm] of 大境界.entries()) for(const [q,品质] of 品质表.entries()){
    const 类型=({防具:'外套',火焰:'工具',生产工具:'工具',配方典籍:'典籍',丹药:'消耗品',毒物:'消耗品',蛊虫:'消耗品',灵酒:'消耗品',符箓:'消耗品'})[k]??k;
    const r=估值({类型,大境界:realm,品质,形式:k,子类:k,内容:{配方ID:'方'}},{来源:k});
    assert.equal(r.类别,k);
    assert.equal(r.单价,Math.max(1,Math.round(10**L*row[q])));
  }
  assert.equal(估值({...base,类型:'素材',大境界:'炼气',品质:'凡'}).单价,1);
  assert.equal(估值({...pill,品质:'黄',大境界:'炼气',制造加成:-50}).单价,3);
  assert.throws(()=>合价(600000000000,99999));
});
test('完整度、制造加成与作者价，包含零耐久，禁止无效定价',()=>{
  const x={...base,名称:'剑',描述:'',类型:'武器',制造加成:20};
  assert.equal(估值(x,{完整度:50}).单价,2160);
  assert.equal(估值(x,{完整度:0}).单价,720);
  assert.equal(估值({...x,价值:900},{完整度:0}).单价,900);
  for(const 价值 of [0,-1,0.3,'10',Number.MAX_SAFE_INTEGER+1])
    assert.throws(()=>物品定义({x:{...x,价值}},'x'),/价值/);
  assert.equal(估值({类型:'杂物',价值:17}).单价,17);
  assert.throws(()=>估值({类型:'杂物'}));
});
test('特殊药效看字段，突破药不叠加工艺，配方典籍与丹药分别估值',()=>{
  for(const [关键词,单价] of [['修为丹',900],['降谴丹',3000],['突破加成丹',1250],['突破辅助丹',2000],['回血',300]]){
    const {物品}=生成消耗品({L:2,Q:2,形式:'丹药',关键词:[关键词]},{额外百分比:20,随机:()=>.2});
    assert.equal(估值({...物品,名称:'同名丹'}).单价,单价);
  }
  assert.equal(估值(筑基丹).单价,200);
  assert.equal(估值(筑基物品[筑基丹书ID]).单价,10);
  assert.throws(()=>生成消耗品({L:2,Q:2,形式:'丹药',价值:99999}));
});
test('按真实持有查询，知识与实体分开，伙伴逐只估价，分页不暴露未持有功法',()=>{
  const 持有={物品:{},配方:['方'],功法:['术'],灵兽:{鹿:{修炼进度:base,品质:'玄',数量:2}},
    傀儡:{甲:{...base,数量:3,成长:{技能:[{制造加成:10}]}}}};
  const s={人物:{人:{持有}},物品库:{},功法库:{术:base,隐:base}};
  for(let i=0;i<21;i++){持有.物品[i]=2;s.物品库[i]=pill}
  const get=(source,id)=>查询价值(s,'人',{source,id});
  assert.equal(get('物品').下一页,20);
  assert.equal(查询价值(s,'人',{source:'物品',offset:20}).列表.length,1);
  assert.equal(get('灵兽','鹿').合计,10000);
  assert.equal(get('傀儡','甲').合计,13200);
  assert.equal(get('功法','术').单价,10000);
  assert.throws(()=>get('功法','隐'));
  assert.throws(()=>get('配方','方'));
  assert.throws(()=>get('货样'));
  assert.throws(()=>get('物品','__proto__'));
});
