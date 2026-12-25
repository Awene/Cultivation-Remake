import test from 'node:test';
import assert from 'node:assert/strict';
import { 可选穿搭, 抽取穿搭, 协调款式, 空款 } from './outfit.mjs';
import { 生成人物 } from './generate.mjs';

const 女款={体质:{元阴:true,元阳:null}};
const rng=seed=>()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
const 高筒靴=['长靴','高跟靴','绣靴','雪靴','战靴'];
const 露踝=['裸足','舞鞋','细带鞋','凉鞋'];

test('随机试穿保留可见的脚链、腿带，厚薄和长短相容，头部和外套留空率符合总体目标',()=>{
  const 随机=rng(417);
  let 无头饰=0,无外套=0,脚链=0,裸足=0,腿带=0;
  const n=3000;
  for(let i=0;i<n;i++){
    const {衣物:o}=抽取穿搭(女款,随机);
    const [上,下,鞋,袜,外,内,饰]=['上装','下装','足部','袜装','外套','内衣','饰品'].map(k=>o[k].分类);
    if(o.头部.空置)无头饰++;
    if(o.外套.空置)无外套++;
    if(饰==='脚链'){
      脚链++;
      if(o.足部.空置)裸足++;
      assert.ok(露踝.includes(鞋) && o.袜装.空置);
    }
    if(饰==='腿带'){
      腿带++;
      assert.ok(下.endsWith('裙') && o.袜装.空置);
    }
    if(高筒靴.includes(鞋))assert.notEqual(袜,'短袜');
    if(鞋==='凉鞋')assert.ok(o.袜装.空置);
    if(上==='夹袄'||外==='狐裘')assert.ok(!['细带鞋','凉鞋','裸足'].includes(鞋));
    if(下.endsWith('裤'))assert.ok(!['内裙','网纱内衣','白绫','缎带内衣'].includes(内));
    if(下.endsWith('裤')&&下!=='短裤')assert.ok(!['渔网袜','吊带袜','过膝袜','裤袜'].includes(袜));
  }
  assert.ok(腿带>30 && 脚链>30);
  assert.ok(裸足/脚链>0.7 && 裸足/脚链<0.9);
  assert.ok(Math.abs(无头饰/n-0.5)<0.04);
  assert.ok(Math.abs(无外套/n-0.7)<0.04);
});

test('舞装通常不穿外套，飘带避免叠披帛，手选披肩和空头饰仍可保留',()=>{
  const 随机=rng(938);
  let 披搭=0,生平留空=0;
  const 头饰=new Set();
  for(let i=0;i<600;i++){
    const {衣物:o}=抽取穿搭(女款,随机,i%2?{上装:'舞衣'}:{下装:'舞裙'});
    assert.ok(!['夹袄','重甲','轻甲','绷带裹胸'].includes(o.上装.分类));
    头饰.add(o.头部.分类);
    if(!o.外套.空置){
      披搭++;
      assert.ok(['披帛','披肩','长披肩'].includes(o.外套.分类));
      assert.notEqual(o.饰品.分类,'飘带');
    }
    if(抽取穿搭({...女款,生平:['舞姬']},随机).衣物.外套.空置)生平留空++;
  }
  assert.ok(披搭>0 && 披搭<60);
  assert.ok(生平留空>500);
  assert.ok(头饰.size>=5 && 头饰.has(空款.头部) && 头饰.has('面纱'));
  const 款式={上装:'舞衣',饰品:'飘带',头部:空款.头部};
  const 请求={姓名:'云绡',L:2.2,元阴:true,生平:['舞姬']};
  const 舞者=生成人物(请求,{随机:()=>0.99,款式});
  assert.ok(!舞者.成品.外套 && !舞者.成品.头部 && 舞者.成品.饰品);
  const 指定=生成人物(请求,{随机:()=>0,款式:{...款式,外套:'披肩'}});
  assert.equal(指定.衣样.衣物.外套.分类,'披肩');
  assert.ok(指定.人物.战斗配装.装备栏.外套);
});

test('练功、披甲、夜行和御寒的搭配随用途变化',()=>{
  const 随机=rng(518);
  const 试=指定=>抽取穿搭(女款,随机,指定).衣物;
  let 练功留空=0,冬装留空=0,战盔=0;
  for(let i=0;i<400;i++){
    const 练功=试({上装:'绷带裹胸'}),冬装=试({上装:'夹袄'});
    const 夜行=试({上装:'紧身衣',下装:'紧身裤'}),重装=试({上装:'重甲'});
    if(练功.外套.空置)练功留空++;
    if(冬装.外套.空置)冬装留空++;
    if(重装.头部.分类==='战盔')战盔++;
    assert.ok(冬装.足部.分类.endsWith('靴'));
    assert.ok(夜行.头部.空置 || ['面纱','面具','头巾','发带'].includes(夜行.头部.分类));
    assert.ok(夜行.外套.空置 || ['斗篷','短褂','风衣'].includes(夜行.外套.分类));
    assert.ok(练功.外套.空置 || ['短褂','披风'].includes(练功.外套.分类));
  }
  assert.ok(练功留空>320 && 冬装留空<180 && 战盔>200);
});

test('双向选款以最后操作为准，不覆盖其他相容部位',()=>{
  for(const [a,b] of [
    [{足部:'长靴'},{袜装:'短袜'}],
    [{头部:'战盔'},{下装:'舞裙'}],
    [{下装:'紧身裤'},{饰品:'腿带'}],
    [{袜装:'丝袜'},{饰品:'腿带'}],
    [{足部:'短靴'},{饰品:'脚链'}],
    [{足部:'凉鞋'},{外套:'狐裘'}],
  ]){
    const [k,v]=Object.entries(a)[0],[j,w]=Object.entries(b)[0];
    const 选中={...a,...b};
    for(const 优先 of [k,j]){
      const 调整=协调款式(选中,优先);
      assert.equal(调整[优先],选中[优先]);
      assert.ok(调整[k]!==v || 调整[j]!==w);
      const {衣物}=抽取穿搭(女款,rng(203),调整);
      assert.equal(衣物[优先].分类,选中[优先]);
      assert.ok(衣物[k].分类!==v || 衣物[j].分类!==w);
    }
  }
  assert.deepEqual(协调款式({外套:'披帛',足部:'长靴',袜装:'短袜'},'袜装'),{外套:'披帛',袜装:'短袜'});
});

test('男女款可同时指定的任意两类都能保留并补成一套',()=>{
  for(const 人物 of [女款,{体质:{元阴:null,元阳:true}}]){
    const 槽=Object.entries(可选穿搭(人物)).map(([k,v])=>[k,[...new Set(v.map(x=>x.分类)),...(空款[k]?[空款[k]]:[])]]);
    const 随机=rng(154);
    for(const [i,[a,xs]] of 槽.entries())for(const [b,ys] of 槽.slice(i+1)){
      for(const x of xs)for(const y of ys){
        const 指定=协调款式({[a]:x,[b]:y});
        if(指定[a]!==x || 指定[b]!==y)continue;
        const {衣物}=抽取穿搭(人物,随机,指定);
        assert.equal(衣物[a].分类,x);
        assert.equal(衣物[b].分类,y);
      }
    }
  }
});

test('空头饰与空外套不入库，脚链、腿带均按实际槽位装备，显式定制可保留头部与外套',()=>{
  const 请求={姓名:'洛',元阴:true,L:1,生平:[],战斗倾向:['幻术']};
  for(const 饰品 of ['腿带','脚链']){
    const 款式={头部:空款.头部,外套:空款.外套,饰品,...(饰品==='脚链'?{足部:'裸足'}:{})};
    const {人物:p,衣样,物品库}=生成人物(请求,{随机:rng(25),款式});
    const 栏=p.战斗配装.装备栏;
    assert.ok(栏.饰品一 && 物品库[栏.饰品一].类型==='饰品');
    for(const k of ['头部','外套','袜装']) {
      assert.ok(衣样.衣物[k].空置 && !栏[k] && !Object.values(物品库).some(x=>x.类型===k));
    }
    if(饰品==='脚链')assert.ok(!栏.足部);
    else assert.ok(衣样.衣物.下装.分类.endsWith('裙'));
  }
  const {成品}=生成人物(请求,{随机:()=>0,穿戴计划:{头部:{名称:'旧冠'},外套:{名称:'旧斗篷'}}});
  assert.equal(成品.头部.装备.名称,'旧冠');
  assert.equal(成品.外套.装备.名称,'旧斗篷');
});
