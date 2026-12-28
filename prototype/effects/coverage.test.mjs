import test from 'node:test';
import assert from 'node:assert/strict';
import { 价目, 预算, 报价, 大境界, 品质系数 } from '../balance/prices.mjs';
import { 模板 } from './catalog.mjs';
import { 原装词条 } from './generate.mjs';
import { 心法可选项 } from './practice.mjs';
import { 负面表 } from './drawbacks.mjs';
import { 功法类型 } from '../combat/arts.mjs';
import { 功法词池 } from '../arts/effects.mjs';
import { 生成功法 } from '../arts/generate.mjs';
import { 战斗词池 } from '../consumables/catalog.mjs';
import { 生成定义 } from '../inventory/generate.mjs';
import { 执行典籍, 典籍工具集 } from '../growth/books.mjs';
import { 取样 } from '../crafting/names.mjs';

const 档={realm:'金丹',quality:'天'};
const 功法池=功法类型.map(类型=>[类型,功法词池(类型,undefined,模板.map(t=>t.名称))]);

test('逐个登记装备，含依赖其他来源的联动，能从成品反查原词条',()=>{
  for(const {名称,编号} of 模板){
    const s={物品库:{}};
    const id=生成定义(s,{...档,form:'装备',keywords:[名称]});
    const 词=原装词条(s.物品库[id]);
    // 有些成品会附加低血或灵根条件。
    assert.ok(词.some(t=>t.编号===编号 && t.名称.endsWith(名称)),名称);
  }
  assert.throws(()=>生成定义({物品库:{}},{...档,form:'装备',keywords:['灵兽增伤','虚构词条']}),/未识别/);
});

test('战斗消耗品所有主效均能由物品登记入口生成',()=>{
  for(const t of 战斗词池){
    const s={物品库:{}};
    const id=生成定义(s,{...档,form:'符箓',keywords:[t.名称]});
    const 物=s.物品库[id];
    assert.deepEqual(Object.keys(物.效果),Object.keys(t.生成(1)),t.名称);
    if(物.效果.施加状态) {
      const {名称,参数}=t.生成(1).施加状态;
      assert.equal(物.效果.施加状态.名称,名称);
      assert.equal(物.效果.施加状态.参数,参数);
    }
  }
});

test('心法修炼、场景、让利与聚灵阵逐项走典籍参数和登记回执',()=>{
  const 入口=典籍工具集.find(t=>t.function.name==='generate_book').function.parameters.properties.keywords;
  for(const key of [...心法可选项,'双修让利','聚灵']){
    assert.ok(入口.items.enum.includes(key),key);
    const args={step:1,...档,name:'测试传本',artType:key==='聚灵'?'阵法':'心法',keywords:[key]};
    const {书目}=执行典籍({功法库:{},物品库:{}},'甲','generate_book',args);
    if(key==='聚灵') assert.ok(书目.聚灵>0);
    else assert.ok(书目.修炼词条.some(x=>x.startsWith(key==='双修让利'?'双修分配比例-':key+'+')),key);
  }
});

test('逐类试生功法，先试常规预算，再试附带代价，核实被动功法不可负担的起价',()=>{
  for(const [类型,池] of 功法池) for(const t of 池){
    const 生成=额外=>生成功法({L:3,Q:4,类型,关键词:[t.名称,...额外]},{随机:取样([类型,t.名称])});
    let r;
    try{ r=生成([]); }
    catch(e){
      assert.match(e.message,/预算不足/);
      if(['心法','身法','护体'].includes(类型)&&['化毒蓄力','强驱散'].includes(t.名称)){
        const b=预算({境界:大境界[3],品质:Object.keys(品质系数)[4]});
        assert.ok(报价(b,t.编号,1,t)>b.总额*0.5*1.25);
        assert.throws(()=>生成(['负面']),/不足/);
        continue;
      }
      r=生成(['负面']);
    }
    assert.deepEqual(r.未匹配,[],类型+t.名称);
    assert.ok(r.词条.some(x=>x.名称===t.名称),类型+t.名称);
  }
});

test('按编号反查价目未被常规生成池或装备代价直接引用的变体，新增时核实用途',()=>{
  const 已用=new Set([...模板,...功法池.flatMap(([,池])=>池),...战斗词池,...负面表].map(x=>x.编号));
  const 待核对=价目.map(x=>x.编号).filter(x=>!已用.has(x)).sort();
  assert.deepEqual(待核对,[
    'P01值','P07值','P27率','P32率','P34','A02春','A02回','A06加','A08穿','A10补','A15',
  ].sort());
});

test('四门生产阵法仅提供本阵强度，按书名复用与残本削减，不能套用聚灵或其他技艺',()=>{
  for(const k of ['炼丹辅助','炼器辅助','制符辅助','医术辅助']){
    const a={...档,step:1,name:'试阵',artType:'阵法',keywords:[k]};
    const book=(s,args)=>执行典籍(s,'甲','generate_book',{...a,...args});
    const r=book({功法库:{},物品库:{}});
    const x=r.save.功法库[r.书目.典籍.内容.功法ID].特殊效果[0];
    assert.equal(x.触发,'阵法自身');
    assert.equal(x.目标,'本阵');
    assert.equal(x.修正,k);
    assert.equal(r.书目.生产辅助,k+x.数值);
    assert.equal(r.书目.聚灵,undefined);
    const {keywords,...残}=a;
    const b=执行典籍(r.save,'甲','generate_book',{...残,completeness:60});
    const y=b.save.功法库[b.书目.典籍.内容.功法ID].特殊效果[0];
    assert.equal(y.修正,k);
    assert.ok(parseFloat(y.数值)<parseFloat(x.数值));
    assert.throws(()=>book(r.save,{keywords:['聚灵']}),/内容不符/);
    assert.throws(()=>book(r.save,{keywords:['聚灵',k]}),/阵法/);
    assert.throws(()=>生成功法({L:2,Q:4,类型:'护体',关键词:[k]}),/仅限心法与阵法/);
  }
  assert.throws(()=>生成功法({L:2,Q:4,类型:'心法',关键词:['炼器辅助','炼丹辅助']}),/只选一项/);
});
