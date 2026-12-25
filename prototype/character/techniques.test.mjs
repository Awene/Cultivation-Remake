import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成人物, 人物工具定义 } from './generate.mjs';
import { 拟定所学, 所学分布 } from './techniques.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';
import { 结算战斗 } from '../combat/session.mjs';

const rng = seed => () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 2**32;
const base = { 姓名:'甲', L:3, 同阶实力:'致命', 战斗倾向:['咒法'], 五行倾向:'火', 生平:[] };
const 生成 = (输入={}, seed=18) => 生成人物({...base,...输入},{随机:rng(seed)});

test('同一幻修的幻术按实际状态去重，忽略名称、层数、品质和词条顺序',()=>{
  for (let seed=1;seed<=60;seed++) {
    const 请求={姓名:'云霓',L:3.2,同阶实力:'致命',战斗倾向:['幻术'],元阴:true,元阳:null};
    const {人物:p,功法库}=生成人物(请求,{随机:rng(seed)});
    const 组合=p.持有.功法.map(id=>功法库[id]).filter(x=>x.类型==='幻术').map(术=>
      术.特殊效果.map(e=>e.清空状态 ? '清空'+e.清空状态 : e.施加状态.参数 ?? e.施加状态).sort().join('/'));
    assert.ok(组合.length);
    assert.equal(new Set(组合).size,组合.length,'种子 '+seed+'，'+组合.join('、'));
  }
});

test('固定随机值和同义关键词也能保留不同招式，去重记录不进入功法库',()=>{
  for (const L of [1,3,8]) for (const 战斗倾向 of [['幻术'],['咒法'],['阵法']]) {
    const 关键词=战斗倾向[0]==='咒法'?['吸血','饮血']:战斗倾向[0]==='幻术'?['迷惑']:[];
    const {人物:p,功法库,功法搭配}=生成人物({...base,L,战斗倾向,关键词},{随机:()=>0.5});
    assert.deepEqual(功法搭配.未匹配,[]);
    const 招式=p.持有.功法.map(id=>功法库[id]).filter(x=>!['心法','身法','护体','阵法'].includes(x.类型));
    if (关键词[0]==='吸血') assert.equal(招式.filter(x=>x.特殊效果.some(e=>e.吸血)).length,1);
    if (关键词[0]==='迷惑') assert.equal(招式.filter(x=>x.特殊效果.some(e=>e.施加状态==='迷惑')).length,1);
    assert.ok(招式.every(x=>!('效果编号' in x)));
    assert.equal(new Set(招式.map(x=>JSON.stringify([x.类型,x.特殊效果]))).size,招式.length);
  }
});

test('按修正后实力独立抽身法和护体，心法必有，招式门数落在各档区间',()=>{
  for(const [同阶实力,概率,最少,最多] of [['入门',50,2,2],['普通',80,2,3],['强大',100,3,4],['致命',100,4,6]]) {
    const 统计={身法:0,护体:0}, 数量=new Set();
    for(let i=0;i<100;i++){
      const first = (i+0.5)/100, count=最少+Math.floor(first*(最多-最少+1));
      const seq=[first,...Array(count-1).fill(0),first,1-first];
      const {常驻,招式}=拟定所学({...base,同阶实力},()=>seq.shift());
      assert.equal(常驻[0],'心法');
      for (const k of Object.keys(统计)) if (常驻.includes(k)) 统计[k]++;
      数量.add(招式.length);
    }
    assert.deepEqual(统计,{身法:概率,护体:概率});
    assert.deepEqual([...数量],Array.from({length:最多-最少+1},(_,i)=>最少+i));
  }
  assert.deepEqual(拟定所学({...base,同阶实力:'入门',生平:['常年逃亡','名门弟子']},()=>0.99).常驻,['心法','身法','护体']);
  const r=生成({同阶实力:'普通',生平:['身经百战']});
  assert.equal(r.人物.同阶实力,'强大');
  assert.ok(Object.values(r.人物.运转功法).every(Boolean));
});

test('多门同类功法各有 ID，完整登记后可被战斗读取，所学共享一套品质分布',()=>{
  for(const r of [0,0.5,0.999999]){
    const {人物:p,功法库}=生成人物(base,{随机:()=>r});
    const ids=p.持有.功法;
    assert.equal(ids.length,new Set(ids).size);
    const index=建立功法索引({人物:{甲:p},功法库,参战:{甲:{}}}).get('甲');
    assert.equal(index.size,ids.length);
    assert.ok(ids.length>=7 && ids.length<=9);
    assert.deepEqual(Object.entries(p.运转功法).map(([k,id])=>index.get(id).类型),['心法','身法','护体']);
    assert.ok(!('功法搭配' in p));
    if (r>0.99) {
      assert.ok(index.has('甲/咒法/6'));
      assert.equal([...index.values()].filter(x=>x.品质==='天').length,2);
      assert.equal(index.get('甲/咒法').品质,'天');
    }
  }
  const {人物:p,功法库}=生成({同阶实力:'入门',战斗倾向:['御物','炼体','咒法','神识','阵法','幻术']});
  const types=p.持有.功法.map(id=>功法库[id].类型);
  for(const k of ['御物','近身','咒法','神识','阵法','幻术']) assert.ok(types.includes(k));
});

test('自动联动随实力增加，主动点名关键词时优先，低预算可由辅助术提供蓄力',()=>{
  assert.deepEqual(Object.values(所学分布).map(x=>x.联动),[10,30,60,90]);
  assert.ok(!人物工具定义.function.parameters.required.includes('关键词'));
  const low = { L:1,同阶实力:'入门',战斗倾向:['御物'] };
  const r=生成({...low,关键词:['蓄力','蓄力增伤']});
  assert.deepEqual(r.功法搭配.未匹配,[]);
  assert.deepEqual(r.功法搭配.联动,[]);
  assert.ok(r.功法库['甲/辅助'].特殊效果.some(e=>e.获得蓄力));
  assert.equal(r.功法库['甲/御物'].消耗蓄力,'全部');
  assert.deepEqual(生成({...low,关键词:['灼烧']}).功法搭配.未匹配,['灼烧']);
  assert.deepEqual(生成({关键词:['不存在的效果']}).功法搭配.未匹配,['不存在的效果']);
  assert.throws(()=>生成({关键词:['吸血1000%']}),/强度/);
  assert.equal(生成({关键词:['燃寿','吸血']}).功法库['甲/咒法'].消耗,'寿命: 3');
  assert.deepEqual(生成({L:0,关键词:['吸血']}).人物.持有.功法,[]);
});

test('自动搭配只展示两门都已生成的联动，不把传承典籍算进所学',()=>{
  for(const 战斗倾向 of [['阵法'],['幻术'],['咒法'],['神识'],['炼体'],['御物']]) {
    const {人物:p,功法库,功法搭配}=生成人物({...base,战斗倾向},{随机:()=>0});
    assert.equal(功法搭配.联动.length,2);
    assert.equal(Object.keys(功法搭配.词条).length,p.持有.功法.length);
    const all=p.持有.功法.flatMap(id=>功法库[id].特殊效果);
    if(战斗倾向[0]==='阵法') {
      assert.ok(all.some(e=>e.获得蓄力));
      assert.ok(all.some(e=>e.触发==='获得蓄力后' && e.追加伤害));
    } else {
      assert.ok(all.some(e=>e.施加状态==='灼烧'));
      assert.ok(all.some(e=>e.引爆));
    }
  }
});

test('实战验证灼烧引爆、蓄力落雷与吸血护盾',()=>{
  for(const [关键词,时机,事件] of [
    [['灼烧','引爆'],'施加状态后','引爆消耗'],
    [['蓄力','蓄力落雷'],'获得蓄力后','追加伤害'],
    [['吸血','回血护盾'],'恢复气血后','吸血']
  ]){
    const a=生成({关键词}), b=生成({姓名:'乙',同阶实力:'普通',战斗倾向:['炼体'],五行倾向:undefined},22);
    const 存档={人物:{甲:a.人物,乙:b.人物},物品库:{...a.物品库,...b.物品库},功法库:{...a.功法库,...b.功法库}};
    assert.deepEqual(a.功法搭配.未匹配,[]);
    a.人物.资源池.气血损失=100;
    if (事件==='引爆消耗') b.人物.资源池.战斗状态.push({名称:'灼烧',来源:'甲',层数:299,效果:{}});
    const 开战={类型:'死斗',参战:{甲:{阵营:'甲'},乙:{阵营:'乙'}}};
    const r=结算战斗(存档,{甲:{主要:{类型:'攻击',方式:'咒术',目标:'乙',功法:'甲/咒法'}}},{开战,骰序:[17,2,4,1,1,1,1]});
    assert.ok(r.战报.some(e=>e.事件===事件),事件);
    assert.ok(r.战报.some(e=>e.事件==='触发' && e.来源==='甲/心法' && e.时机===时机),时机);
    if (事件==='吸血') assert.ok(r.轮后.甲.状态.includes('护盾'));
  }
});
