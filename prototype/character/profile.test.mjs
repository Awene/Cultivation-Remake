import test from 'node:test';
import assert from 'node:assert/strict';
import { 创建样本,复现参数,示例,境界项 } from './profile/model.mjs';
import { 身份,视图 } from './profile/views.mjs';
import { 生成人物 } from './generate.mjs';
import { 读数,技艺结果 } from '../combat/rules.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';

test('世家幻修示例展示实穿的短裙、丝袜、高跟鞋和五种不同幻术',()=>{
  const [,编号,请求]=示例.find(x=>x[0]==='世家幻修');
  const s=创建样本(请求,编号);
  assert.match(视图.gear[1](s),/短裙 · 丝袜 · 高跟鞋/);
  for (const k of ['下装','袜装','足部']) {
    assert.equal(s.装备.find(x=>x.槽===k).定义.名称,s.结果.衣样.衣物[k].名称);
  }
  const 幻术=s.功法.filter(x=>x.定义.类型==='幻术');
  assert.equal(new Set(幻术.map(x=>x.定义.特殊效果[0].施加状态)).size,5);
});

test('全部示例的生成、浏览与 JSON 复现均不改变人物变量',()=>{
  for(const [,seed,req] of 示例){
    const sample=创建样本(req,seed);
    const file=JSON.stringify(sample.数据);
    for(const [,view] of Object.values(视图)) assert.doesNotMatch(view(sample),/undefined|NaN|\[object Object\]/);
    assert.equal(JSON.stringify(sample.数据),file);
    const [,id,args]=复现参数(file);
    assert.deepEqual(创建样本(args,id).数据,sample.数据);
    assert.deepEqual(Object.keys(sample.数据).sort(),['抽样编号','生成入参','人物','物品库','功法库'].sort());
    for (const x of [...sample.装备,...sample.行囊,...sample.功法])
      assert.ok(x.词条.every(line=>typeof line==='string' && line.length));
  }
});

test('战斗读数与人物生成器一致，越阶装备和传承典籍只进背包',()=>{
  for(const [,seed,req] of 示例.slice(1,4)){
    const s=创建样本(req,seed);
    let n=seed;
    const r=生成人物(req,{随机:()=>(n=(Math.imul(n,1664525)+1013904223)>>>0)/2**32});
    assert.deepEqual(s.p,r.人物);
    const name=req.姓名;
    const learned=建立功法索引({功法库:r.功法库,人物:{[name]:r.人物},参战:{[name]:{}}}).get(name);
    const v=读数(r.人物,r.人物.战斗配装,learned,r.物品库);
    assert.equal(s.战斗.气血,v.气血);
    assert.deepEqual(s.功法.map(x=>x.id),[...learned.keys()]);
    for(const t of s.技艺.战斗类) assert.equal(t.威力加值,技艺结果(v,t.名称).威力加值);
    if (s.p.生平.includes('身负重伤')) assert.ok(v.气血<v.气血上限);
    else {
      const id=name+'/传承';
      assert.equal(s.行囊[0].id,id);
      assert.ok(!s.装备.some(x=>x.id===id) && !learned.has(id));
      if(seed===50)assert.equal(s.行囊[0].记载.名称,r.功法库[id].名称);
    }
  }
});

test('全境界出招试算可用，凡人不带功法，特殊字符仅显示为文本',()=>{
  const 姓名='<i>云</i>';
  for (const [L] of 境界项) {
    const s=创建样本({姓名,L,同阶实力:'致命',战斗倾向:['咒法','御物','神识','炼体'],生平:['修行<一>']},0xffffffff);
    assert.match(身份(s),/&lt;i&gt;云/);
    assert.doesNotMatch(身份(s),/<一>/);
    assert.doesNotMatch(视图.battle[1](s),/undefined|NaN/);
    if (!L) assert.deepEqual(s.功法,[]);
  }
  assert.throws(()=>创建样本({姓名,L:1},-1),/编号/);
  assert.throws(()=>复现参数('{}'),/完整/);
  assert.throws(()=>复现参数('[]['),/JSON/);
});
