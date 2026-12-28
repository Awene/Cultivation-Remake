import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成人物 } from '../character/generate.mjs';
import { 取样 } from '../crafting/names.mjs';
import { 执行生产 } from '../crafting/tools.mjs';
import { 功法类型, 建立功法索引 } from '../combat/arts.mjs';
import { 执行资产 } from '../inventory/assets.mjs';
import { 估值 } from '../economy/value.mjs';
import { 执行典籍 } from './books.mjs';
import { 切换心法 } from './practice.mjs';
import { 生成装备 } from '../equipment/generate.mjs';
import { 时间戳 } from './clock.mjs';

const who='沈青舟';
const {人物,物品库,功法库}=生成人物({姓名:who,L:4,生平:[]},{随机:取样('读书')});
const base={人物:{[who]:人物},物品库,功法库,时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}};
人物.属性.悟性=10;
人物.技艺.战斗类.阵法=0;
const spec={step:1,name:'星斗阵解',realm:'元婴',quality:'凡',skill:'阵法'};
const create=(args=spec)=>执行典籍(base,who,'generate_book',args);
const inspect=(s,bookId)=>执行典籍(s,who,'inspect_books',bookId?{bookId}:{});
const study=(s,bookId,more={})=>执行典籍(s,who,'study_book',{step:1,bookId,...more});
function owned(args){
  const {save,书目:{bookId}}=create(args);
  save.人物[who].持有.物品[bookId]=2;
  return {save,bookId};
}

const site='照水石壁',地点={节点:'水府',具体地点:'石室'};
function 观摩(s,source,tool='study_book',args={}){
  const nodes={水府:{gm:{studies:[{site,place:'石室',...source}]}}};
  return 执行典籍(s,who,tool,{...(tool!=='inspect_books'&&{step:1}),site,...args},[],nodes);
}

test('现场沿用整册门槛与词条，查阅、拒绝和中断不会登记功法或发放物品',()=>{
  const source={book:{name:'照水心诀',realm:'元婴',quality:'地',artType:'心法',element:'水',keywords:['参悟所得']}};
  const s=structuredClone({...base,地点}),p=s.人物[who];
  p.持有.灵石=200000;
  p.技艺.战斗类.神识=0;
  p.战斗配装.装备栏={};
  p.运转功法={};
  p.属性.悟性=19;
  const before=structuredClone(s);
  assert.equal(观摩(s,source,'inspect_books').还差,.2);
  assert.throws(()=>观摩(s,source),/还差 0\.2/);
  assert.deepEqual(s,before);
  p.属性.悟性=20;
  const {bookId,预计所得,需时辰,数量}=观摩(s,source,'inspect_books');
  assert.equal(数量,0);
  assert.ok(!s.物品库[bookId]&&!s.功法库[bookId]);
  const {save,研读}=观摩(s,source);
  assert.equal(研读.实得,预计所得);
  assert.equal(研读.所得倍率,1);
  assert.equal(save.人物[who].持有.物品[bookId],undefined);
  assert.ok(save.人物[who].持有.功法.includes(bookId));
  assert.throws(()=>观摩(save,source),/已经读完/);
  const copy=执行典籍(save,who,'scribe_book',{artId:bookId,step:1});
  assert.equal(copy.抄录.bookId,bookId);
  assert.throws(()=>study(copy.save,bookId),/已经读完/);
  p.寿元.年龄=p.寿元.寿命-1;
  p.寿元.年内已过秒=365*86400-需时辰*7200;
  const out=观摩(s,source);
  assert.equal(out.reason,'寿尽');
  assert.equal(out.研读.实得,0);
  assert.deepEqual(out.save.物品库,s.物品库);
  assert.deepEqual(out.save.功法库,s.功法库);
  assert.deepEqual(out.save.人物[who].持有,p.持有);
  assert.equal(out.save.人物[who].研读进度,undefined);
});

test('现场只允许当前地点绑定的内容，拒绝越权、冒名、混填和战中或在途操作',()=>{
  const s={...base,地点},source={book:{name:'照水',skill:'阵法',realm:'元婴',quality:'玄'}};
  for(const k of ['inspect_books','study_book','scribe_book']){
    for(const t of [base,{...s,地点:{...地点,节点:'邻洞'}},{...s,地点:{...地点,具体地点:'石室外'}},{...s,战况:{}},{...s,在途:{}}])
      assert.throws(()=>观摩(t,source,k),/无法接触/);
    for(const param of [{bookId:'另一本'},{site:'别处'},{nodeId:'水府'},{rubbing:true},{book:source.book},{reward:123}])
      assert.throws(()=>观摩(s,source,k,param));
  }
  assert.throws(()=>观摩(s,source,'scribe_book'),/无法拓印/);
  assert.throws(()=>观摩(s,source,'scribe_book',{artId:'照水'}),/只能指定一项/);
  assert.throws(()=>观摩(s,{...source,bookId:'别本'}),/唯一书目/);
  assert.throws(()=>观摩(s,{book:{...source.book,realm:'大乘'}}),/境界不足/);
  assert.throws(()=>执行典籍(s,who,'study_book',{step:1,site}),/无法接触/);
  assert.throws(()=>执行典籍(s,who,'study_book',{step:1}),/请选择/);
});

test('拓印无需先达参悟门槛，费用不足不动存档，中断时只交付完成的拓本',()=>{
  const s=structuredClone({...base,地点}),p=s.人物[who];
  const source={rubbing:true,book:{name:'灵泉残阵图',realm:'大乘',quality:'凡',skill:'阵法'}};
  const {bookId,可读,拓印:{每册时辰,每册灵石}}=观摩(s,source,'inspect_books');
  assert.equal(可读,false);
  const copy=()=>观摩(s,source,'scribe_book',{quantity:2});
  p.持有.灵石=每册灵石*2-1;
  const old=structuredClone(s);
  assert.throws(copy,/灵石不足/);
  assert.deepEqual(s,old);
  p.持有.灵石++;
  p.寿元.年龄=p.寿元.寿命-1;
  for(const n of [1,2]){
    p.寿元.年内已过秒=365*86400-每册时辰*7200*n;
    const {save,抄录,reason}=copy(),q=save.人物[who];
    assert.equal(reason,'寿尽');
    assert.equal(抄录.完成册数,n-1);
    assert.equal(q.持有.灵石,每册灵石*(3-n));
    assert.equal(q.持有.物品[bookId]??0,n-1);
    assert.equal(!!save.物品库[bookId],n===2);
    assert.equal(q.研读进度,undefined);
    assert.deepEqual(q.技艺,p.技艺);
  }
});

test('现场也可引用既有配方书，残方只给技艺，全本解锁同一配方',()=>{
  for(const completeness of [70,100]){
    const {save,生产:{bookId}}=执行生产({...base,地点},who,'generate_recipe',{step:1,form:'丹药',realm:'筑基',quality:'凡',completeness});
    const out=观摩(save,{bookId});
    assert.equal(out.研读.完整度,completeness);
    assert.equal(!!out.研读.解锁,completeness===100);
    assert.equal(out.save.人物[who].持有.物品[bookId],undefined);
    assert.throws(()=>观摩(out.save,{bookId}),/已经读完/);
  }
});

test('书目与实物分开，查阅无副作用，拒绝改变同名书、指定骰值及损坏的内容',()=>{
  const {save,书目:{bookId}}=create();
  assert.throws(()=>study(save,bookId),/持有/);
  assert.throws(()=>执行典籍(save,who,'generate_book',{...spec,quality:'天'}),/同名/);
  assert.deepEqual(执行典籍(save,who,'generate_book',{...spec,step:2}).save,save);
  for(const a of [{artType:'阵法'},{skill:'医道'},{element:'火'},{name:'<panel>'},{reward:20}])
    assert.throws(()=>create({...spec,...a}));
  save.人物[who].持有.物品[bookId]=1;
  const old=structuredClone(save);
  const x=inspect(save,bookId);
  assert.equal(x.可读,true);
  assert.deepEqual([x.研读分,x.门槛],[20,16]);
  assert.equal(x.预计所得,100000);
  for(const extra of [{roll:20},{step:0},{sections:1},{sections:5}]) assert.throws(()=>study(save,bookId,extra));
  for(const unavailable of [{...save,战况:{}},{...save,在途:{}}]){
    assert.equal(inspect(unavailable,bookId).可读,false);
    assert.throws(()=>study(unavailable,bookId),/战斗或赶路/);
  }
  assert.deepEqual(save,old);
  delete save.物品库[bookId].内容;
  assert.match(inspect(save,bookId).限制,/文献/);
  assert.throws(()=>study(save,bookId));
});

test('同阶前期零技艺按品质划分门槛，差零点二分重复请求不耗时，达到即可读完',()=>{
  for(const [quality,门槛] of Object.entries({凡:16,黄:18,玄:20,地:22,天:24})){
    const {save,bookId}=owned({...spec,quality});
    const x=inspect(save,bookId);
    assert.equal(x.门槛,门槛);
    assert.equal(x.可读,门槛<=20);
  }
  const {save,bookId}=owned({...spec,quality:'地'});
  save.人物[who].属性.悟性=19;
  const original=structuredClone(save);
  const x=inspect(save,bookId);
  assert.deepEqual([x.研读分,x.还差,x.可读,x.预计所得],[21.8,0.2,false,0]);
  for(let i=0;i<3;i++) assert.throws(()=>study(save,bookId),/还差 0\.2 分/);
  assert.deepEqual(save,original);
  save.时间.日++;
  assert.deepEqual(inspect(save,bookId),x);
  save.人物[who].属性.悟性=20;
  const out=study(save,bookId);
  assert.equal(out.研读.结果,'读完');
  assert.equal(out.研读.研读分,out.研读.门槛);
  assert.equal(out.elapsedSeconds,43200);
  assert.equal(out.研读.实得,inspect(save,bookId).预计所得);
  assert.deepEqual(study(save,bookId),out);
  save.人物[who].属性.悟性=10;
  save.人物[who].技艺.战斗类.阵法=100000;
  assert.equal(inspect(save,bookId).可读,true);
});

test('整册读完只发一次，另一个持有人单独学习',()=>{
  const {save,bookId}=owned();
  const done=study(save,bookId);
  const p=done.save.人物[who];
  assert.equal(done.elapsedSeconds,28800);
  assert.equal(p.研读进度[bookId],true);
  assert.equal(时间戳(done.save.时间)-时间戳(save.时间),28800);
  assert.equal(p.技艺.战斗类.阵法,100000);
  assert.equal(p.持有.物品[bookId],2);
  assert.throws(()=>study(done.save,bookId),/已经读完/);
  done.save.人物.同门=structuredClone(人物);
  done.save.人物.同门.持有.物品[bookId]=1;
  assert.equal(执行典籍(done.save,'同门','inspect_books',{bookId}).已读,false);
  assert.equal(save.人物[who].研读进度,undefined);
});

test('高阶传本不可提前读，突破后整册读完，功法入库后不自动运转',()=>{
  for(const artType of 功法类型){
    const {save,bookId}=owned({step:1,name:'云中'+artType,realm:'化神',quality:'玄',artType});
    save.人物[who].属性.悟性=35;
    assert.throws(()=>study(save,bookId),/境界/);
    const p=save.人物[who];
    assert.ok(!p.持有.功法.includes(bookId));
    p.修炼进度.大境界='化神';
    p.属性.悟性=10;
    const out=study(save,bookId);
    assert.equal(out.elapsedSeconds,9*7200);
    assert.equal(out.研读.实得,inspect(save,bookId).预计所得);
    assert.equal(out.save.人物[who].持有.功法.filter(id=>id===bookId).length,1);
    assert.deepEqual(out.save.人物[who].运转功法,p.运转功法);
    assert.ok(建立功法索引({...out.save,参战:{[who]:{}}}).get(who).has(bookId));
  }
});

test('读完筑基丹方返回已学配方和估值，已学配方换另一本也不重复发放',()=>{
  const {save,生产:{bookId,配方ID,材料,产物,估值}}=执行生产(base,who,'generate_recipe',{step:1,form:'丹药',keywords:['筑基丹方']});
  save.人物[who].持有.物品[bookId]=1;
  const low=structuredClone(save),p=low.人物[who];
  p.修炼进度.大境界='炼气';
  assert.throws(()=>study(low,bookId),/境界/);
  const out=study(save,bookId);
  assert.equal(out.生产,undefined);
  assert.equal(out.研读.配方.配方ID,配方ID);
  assert.deepEqual(out.研读.配方.材料,材料);
  assert.deepEqual(out.研读.配方.产物,产物);
  assert.equal(out.研读.配方.估值.单价,估值.单价);
  assert.equal(out.研读.配方.估值.每份用料,估值.每份用料);
  assert.equal(out.研读.实得,Math.round(1000*10000/(10000+save.人物[who].技艺.生产类.炼丹)));
  out.save.物品库.副本=out.save.物品库[bookId];
  out.save.人物[who].持有.物品.副本=1;
  assert.throws(()=>study(out.save,'副本'),/已掌握/);
});

test('配方书未达标时不耗时，达到门槛后整册计时并按查阅结果结算',()=>{
  const {save,生产:{bookId}}=执行生产(base,who,'generate_recipe',{step:1,form:'丹药',realm:'元婴',quality:'地'});
  const p=save.人物[who];
  p.持有.物品[bookId]=1;
  p.技艺.生产类.炼丹=0;
  p.属性.悟性=19;
  const before=structuredClone(save);
  assert.throws(()=>study(save,bookId),/还差 0\.2 分/);
  assert.deepEqual(save,before);
  p.属性.悟性=20;
  const preview=inspect(save,bookId);
  const direct=study(save,bookId);
  assert.equal(direct.研读.结果,'读完');
  assert.equal(direct.elapsedSeconds,preview.需时辰*7200);
  assert.equal(direct.研读.实得,preview.预计所得);
});

test('读方中断不解锁、不返配方详情、不扣书或发放技艺',()=>{
  const {save,生产:{bookId,配方ID}}=执行生产(base,who,'generate_recipe',{step:1,form:'丹药',keywords:['筑基丹方']});
  save.人物[who].持有.物品[bookId]=1;
  const life=save.人物[who].寿元;
  Object.assign(life,{年龄:life.寿命-1,年内已过秒:365*86400-1});
  const out=study(save,bookId),p=out.save.人物[who];
  assert.equal(out.reason,'寿尽');
  assert.equal(out.elapsedSeconds,1);
  assert.equal(out.研读.实得,0);
  assert.equal(out.研读.配方,undefined);
  assert.equal(out.研读.解锁,undefined);
  assert.ok(!p.持有.配方?.includes(配方ID));
  assert.equal(p.持有.物品[bookId],1);
  assert.equal(p.研读进度?.[bookId],undefined);
});

test('寿尽打断只计时，不给技艺或写入进度',()=>{
  const {save,bookId}=owned();
  const life=save.人物[who].寿元;
  life.年龄=life.寿命-1;
  life.年内已过秒=365*86400-14407;
  const out=study(save,bookId);
  assert.equal(out.reason,'寿尽');
  assert.equal(out.elapsedSeconds,14407);
  assert.equal(out.save.人物[who].研读进度,undefined);
  assert.equal(out.研读.实得,0);
});

test('整册研读仅以 true 去重，数字计数不能抵扣时间或视为完成',()=>{
  const {save,bookId}=owned();
  save.人物[who].研读进度={[bookId]:true};
  assert.throws(()=>study(save,bookId),/已经读完/);
  for(const 研读进度 of [[],null,...[-1,0,1,2,3,null,false].map(x=>({[bookId]:x}))]){
    save.人物[who].研读进度=研读进度;
    assert.throws(()=>study(save,bookId),/研读进度/);
  }
});

test('读书只取有效饰品与运转心法的最高减难和收益，递减与加成各一次',()=>{
  const {save,bookId}=owned({...spec,quality:'地'}),p=save.人物[who];
  const book=()=>inspect(save,bookId);
  p.运转功法={};
  p.战斗配装.装备栏={};
  assert.equal(book().可读,false);
  const item=生成装备({L:2,Q:3,位置:'饰品',子类:'佩饰',关键词:['参悟减难','参悟所得']},{随机:()=>.22}).装备;
  item.效果={参悟减难:'+2',参悟所得:'+10%'};
  save.物品库.玉佩=item;
  p.持有.装备.玉佩={物品ID:'玉佩',完整度:100};
  p.战斗配装.装备栏.饰品一='玉佩';
  assert.equal(book().门槛,20);
  assert.equal(book().预计所得,220000);
  save.功法库.心诀={名称:'心诀',描述:'静心',类型:'心法',五行:'混沌',大境界:'筑基',品质:'地',基础数值:{修炼速度:10},
    特殊效果:[{触发:'运转时',修正:'参悟减难',数值:'+1'},{触发:'运转时',修正:'参悟所得',数值:'+25%'}]};
  p.持有.功法.push('心诀');
  p.运转功法.心法='心诀';
  assert.equal(book().门槛,20);
  assert.equal(book().预计所得,250000);
  p.持有.装备.玉佩.完整度=0;
  assert.equal(book().可读,false);
  p.技艺.战斗类.阵法=1000000;
  assert.equal(book().效率,.5);
  assert.equal(study(save,bookId).研读.实得,125000);
});

test('典籍可按议定的原价交割，库存和在场买家灵石不足时整单不变',()=>{
  const {save,bookId}=owned();
  const {单价}=估值(save.物品库[bookId]);
  save.人物.买家={人物ID:'buyer',npc信息:{},持有:{物品:{},灵石:单价}};
  const old=structuredClone(save);
  const sell=(quantity,currency)=>执行资产(save,who,'change_assets',{
    step:1,npcName:'买家',reason:'双方商定书价',currency,items:[{action:'失去',id:bookId,kind:'物品',quantity}]
  },{在场:['buyer']}).save;
  assert.throws(()=>sell(2,2*单价),/灵石不足/);
  assert.throws(()=>sell(1000,单价));
  assert.deepEqual(save,old);
  const after=sell(1,单价);
  assert.equal(after.人物.买家.持有.物品[bookId],1);
  assert.equal(after.人物.买家.持有.灵石,0);
  assert.equal(after.人物[who].持有.灵石,save.人物[who].持有.灵石+单价);
  assert.equal(after.人物[who].持有.物品[bookId],1);
});

test('传本可指定参悟词条，读完仍须切换心法才起效，禁止直接填写强度',()=>{
  const args={step:1,name:'明心真诀',realm:'筑基',quality:'地',artType:'心法',keywords:['参悟减难','参悟所得']};
  const {save,bookId}=owned(args);
  const p=save.人物[who];
  p.战斗配装.装备栏={};
  p.运转功法={};
  for(const more of [{quality:'凡'},{artType:'神识'},{keywords:['参悟减难+99']},{keywords:['参悟所得','参悟所得']}])
    assert.throws(()=>create({...args,...more}));
  const read=study(save,bookId);
  assert.equal(read.研读.所得倍率,1);
  const next=执行典籍(read.save,who,'generate_book',spec);
  const id=next.书目.bookId;
  next.save.人物[who].持有.物品[id]=1;
  assert.equal(inspect(next.save,id).参悟减难,0);
  const s=切换心法(next.save,who,{step:1,artId:bookId}).save;
  assert.ok(inspect(s,id).参悟减难>0);
  assert.ok(study(s,id).研读.实得>100000);
  assert.throws(()=>执行典籍(s,who,'generate_book',{...args,keywords:['排毒效率']}),/同名/);
});
