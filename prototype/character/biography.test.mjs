import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成人物 } from './generate.mjs';
import { 生成资历, 反推生平 } from './biography.mjs';
import { 结算战斗 } from '../combat/session.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 读取物品 } from '../combat/items.mjs';
import { 打坐试算 } from '../growth/cultivation.mjs';

test('人物战斗与生产熟练度都是整数，末位已学技艺至少为 1，未学为 0', () => {
  const 参数 = { L: 0, 战斗倾向: ['炼体'], 生产倾向: ['医术', '培育'], 同阶实力: '普通' };
  const { 战斗类, 生产类 } = 生成资历({ 生平: [] }, 参数, () => 0.5).技艺;
  assert.deepEqual([战斗类.炼体, 生产类.医术, 生产类.培育, 战斗类.御物], [15, 15, 8, 0]);
  for (const L of [0, 1, 1.2, 2.4, 5.4, 8.4]) {
    for (const 生平 of [['专精一道'], ['博采众长']]) {
      const { 技艺 } = 生成资历({ 生平 }, {
        L, 同阶实力: '入门', 战斗倾向: Object.keys(战斗类), 生产倾向: Object.keys(生产类),
      }, () => 0.5);
      for (const t of Object.values(技艺).flatMap(Object.values))
        assert.ok(Number.isSafeInteger(t) && t > 0);
    }
  }
});

const rng = seed => () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 2**32;
const base = {姓名:'陆长青',L:1.4,同阶实力:'普通',战斗倾向:['御物'],生平:['家道中落','身经百战']};
const 生成 = (input,seed=13) => 生成人物({...base,...input},{随机:rng(seed)});

test('生平修正实战熟练度，财富独立，显式实力不影响同种子的灵石',()=>{
  const make = (生平,同阶实力) => 生成({生平,同阶实力}).人物;
  const [甲,乙,丙] = [['身经百战'],['养尊处优'],['养尊处优','家境富裕']].map(x=>make(x,'普通'));
  assert.equal(甲.同阶实力,'强大');
  assert.equal(乙.同阶实力,'入门');
  assert.ok(甲.技艺.战斗类.御物>乙.技艺.战斗类.御物);
  assert.equal(乙.持有.灵石,甲.持有.灵石);
  assert.ok(丙.持有.灵石>乙.持有.灵石);
  assert.deepEqual(丙.技艺,乙.技艺);
  assert.equal(make(['身经百战'],'致命').持有.灵石,甲.持有.灵石);
  assert.equal(make(['身经百战'],'致命').同阶实力,'致命');
  for(let i=0;i<100;i++)
    assert.notEqual(生成资历({生平:['身经百战']},{L:4},()=>i/100).同阶实力,'致命');
});

test('保留文字生平，有序倾向可超过两项，数值只结算一次',()=>{
  const r=生成({生平:['丹药堆砌','丹药堆砌','掠夺修行','身负重伤','曾守孤城三十年'],
    战斗倾向:['阵法','御物','神识'],生产倾向:['制符','炼器','医术']});
  const p=r.人物;
  assert.deepEqual(p.生平,['丹药堆砌','掠夺修行','身负重伤','曾守孤城三十年']);
  const c=p.技艺.战斗类,b=p.技艺.生产类;
  assert.ok(c.阵法>c.御物 && c.御物>c.神识);
  assert.ok(b.制符>b.炼器 && b.炼器>b.医术);
  assert.ok(p.修炼进度.丹毒>0 && p.修炼进度.天谴>0 && p.资源池.气血损失>0);
  const prior=structuredClone(p);
  反推生平(p,base.L,['奇遇连连']);
  assert.deepEqual(p,prior);
  assert.throws(()=>生成({生产倾向:['制符','制符']}),/生产倾向/);
  assert.throws(()=>生成({同阶实力:'无敌'}),/实力/);
  assert.throws(()=>生成({灵石:5000}),/不接受/);
});

test('高阶传承武器只入包，转交不复制，达标后可以直接配装',()=>{
  const a=生成({}), b=生成({姓名:'乙',L:3,生平:[]},18);
  const id='陆长青/传承';
  const 物品库={...a.物品库,...b.物品库};
  assert.equal(物品库[id].大境界,'金丹');
  assert.equal(物品库[id].类型,'武器');
  assert.ok(a.人物.持有.装备[id]);
  assert.ok(!Object.values(a.人物.战斗配装.装备栏).includes(id));
  const 开战={类型:'死斗',参战:{陆长青:{阵营:'甲'},乙:{阵营:'乙'}}};
  const 存档={人物:{陆长青:a.人物,乙:b.人物},功法库:{...a.功法库,...b.功法库},物品库};
  const r=结算战斗(存档,{陆长青:{额外:{类型:'传递',目标:'乙',装备:id}}},{开战});
  assert.equal(r.存档.人物.陆长青.持有.装备[id],undefined);
  const p=r.存档.人物.乙;
  assert.deepEqual(p.持有.装备[id],a.人物.持有.装备[id]);
  const 配装=读取配装(p.持有.装备,{装备栏:{武器一:id}},p.持有.物品,物品库,p.修炼进度.大境界);
  assert.ok(配装.已装备.has(id));
  assert.equal(r.存档.人物.陆长青.持有.灵石,a.人物.持有.灵石);
});

test('传承典籍保留功法定义，未学不会自动出招，同阶心法能打坐',()=>{
  const {人物:p,物品库,功法库}=生成({},50);
  const id='陆长青/传承';
  const 书=读取物品(p.持有.物品,id,物品库);
  assert.equal(书.类型,'典籍');
  assert.equal(功法库[书.内容.功法ID].大境界,'金丹');
  assert.ok(!p.持有.功法.includes(书.内容.功法ID));
  const 存档={人物:{陆长青:p},功法库,物品库,参战:{陆长青:{阵营:'甲'}}};
  assert.ok(!建立功法索引(存档).get('陆长青').has(书.内容.功法ID));
  assert.ok(打坐试算(存档,{人物:'陆长青',时长秒:3600}).正常进度>0);
});

test('修士的越阶定制衣物只放背包，同一套衣样补齐能穿的三件',()=>{
  const 穿戴计划={上装:{名称:'祖传宝甲',L:3,Q:2},下装:{名称:'定制长裙',Q:1}};
  const {人物:p,成品,物品库,衣样}=生成人物({姓名:'甲',L:1.4,生平:[],战斗倾向:['神识']},{穿戴计划,随机:rng(2)});
  assert.ok(p.持有.装备['甲/上装']);
  assert.equal(物品库['甲/上装'].名称,'祖传宝甲');
  assert.notEqual(p.战斗配装.装备栏.上装,'甲/上装');
  assert.equal(成品.上装.装备.名称,衣样.衣物.上装.名称);
  assert.equal(成品.下装.装备.名称,'定制长裙');
  assert.equal(成品.下装.装备.品质,'黄');
  assert.equal(成品.足部.装备.名称,衣样.衣物.足部.名称);
  const 配装=读取配装(p.持有.装备,p.战斗配装,{},物品库,'炼气');
  assert.equal(配装.按槽.size,3);
  assert.ok(!配装.已装备.has('甲/上装'));
});

test('凡人正常穿戴同阶装备，越阶定制品只持有，仍不自动学习功法',()=>{
  for (const 战斗倾向 of [[],['御物'],['炼体'],['阵法']]) {
    const r=生成人物({姓名:'甲',L:0,战斗倾向,生平:['家道中落','身负重伤']},
      {穿戴计划:{上装:{L:3,Q:2}},随机:()=>0});
    const p=r.人物;
    assert.ok(p.持有.装备['甲/上装']);
    assert.equal(r.物品库['甲/上装'].大境界,'金丹');
    assert.equal(r.成品.上装.装备.大境界,'凡人');
    const 栏=p.战斗配装.装备栏;
    assert.ok(栏.上装 && 栏.下装 && 栏.足部);
    assert.equal(Boolean(栏.武器一),战斗倾向[0]!=='阵法');
    for (const id of Object.values(栏)) assert.equal(r.物品库[id].大境界,'凡人');
    assert.deepEqual(r.功法库,{});
    assert.equal(p.运转功法.心法,null);
    assert.deepEqual(p.持有.功法,[]);
  }
});
