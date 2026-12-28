import test from 'node:test';
import assert from 'node:assert/strict';
import { 例局, 新战局, 推演, 复盘, 导出局, 查看局面, 示例名, 随机战局, 随机队员, 默认境界, 意愿 } from './model.mjs';
import { 内容, 队列, 战报, 决策, 统计, 侧栏, 山门 } from './views.mjs';
import { 结算战斗 } from '../session.mjs';
import { 轮次种子 } from '../round.mjs';

test('战斗预览 · 随机战局同阶等人数，只补齐生成器的必填项，导出后可复盘',()=>{
  const base=例局(4);
  const c=随机战局(base,()=>0.9);
  assert.equal(c.类型,base.类型);
  assert.equal(c.自动用物,base.自动用物);
  assert.equal(c.玩家名,'');
  assert.equal(c.名单.length,6);
  assert.equal(c.名单.filter(x=>x.队===1).length,3);
  assert.equal(new Set(c.名单.map(x=>x.请求.姓名)).size,6);
  assert.equal(new Set(c.名单.map(x=>x.请求.L)).size,1);
  for(const x of c.名单){
    assert.deepEqual(Object.keys(x.请求).sort(),['L','姓名']);
    assert.ok(意愿.includes(x.意愿));
  }
  const g=新战局(c);
  const f=推演(g);
  assert.deepEqual(复盘(JSON.parse(JSON.stringify(导出局(g)))).frames[1].轮后,f.轮后);
});

test('战斗预览 · 快速添加 NPC 跟随本队首位人物的境界，空队可匹配凡人对手',()=>{
  const c=例局(4);
  const before=structuredClone(c);
  const member=随机队员(c.名单,1);
  assert.equal(member.请求.L,c.名单[1].请求.L);
  assert.equal(member.队,1);
  assert.deepEqual(c,before);
  assert.equal(默认境界([],0),2.2);
  c.名单[0].请求.L=0;
  assert.equal(随机队员(c.名单,2).请求.L,0);
});

test('战斗预览 · 全部示例从开局到终局的战报和单位面板均可回看',()=>{
  for(let i=0;i<示例名.length;i++){
    const game=新战局(例局(i));
    for(let n=0;n<12;n++){
      const f=推演(game);
      if(f.结局)break;
      if(f.交涉)推演(game,{事件:'拒绝'});
    }
    assert.ok(game.frames.at(-1).结局,示例名[i]);
    for(const [j,f] of game.frames.entries()){
      const list=查看局面(game,j);
      const texts=[队列(game,list,'',{},f),山门(list,f),战报(list,f,'',false),决策(list,f,''),统计(list,game.frames.slice(0,j+1))];
      for(const u of list){
        texts.push(侧栏(u,game.config));
        for(let k=0;k<4;k++)texts.push(内容(u,k,game,f));
      }
      for(const s of texts)assert.doesNotMatch(s,/undefined|NaN|\[object Object\]/,示例名[i]+' 第'+j+'轮');
    }
  }
});

test('战斗预览 · 开局合阵、待成、无主可同场，补满延至下轮生效，导出可重放',()=>{
  const g=新战局(例局(6)), first=g.frames[0];
  assert.deepEqual(first.阵法['阵/队伍1'].维持者,['沈知微','陆青衡']);
  assert.deepEqual(first.阵法['阵/无主'].维持者,[]);
  const unit='闻天工', key='阵/队伍2', art=first.阵法[key].功法;
  assert.equal(first.阵法[key].状态,'结阵中');
  const skip={类型:'跳过'};
  const 指令=Object.fromEntries([...g.units.keys()].map(id=>[id,{主要:skip,额外:skip}]));
  const second=推演(g,{指令:{...指令,[unit]:{主要:skip,额外:{类型:'结阵',功法:art}}}});
  assert.equal(second.阵法[key].状态,'下轮生效');
  assert.equal(second.战报.some(e=>e.行动者===key),false);
  assert.match(队列(g,查看局面(g,1),'',{},second),/下轮生效/);
  const third=推演(g,{指令});
  assert.equal(third.阵法[key].状态,'运转中');
  assert.ok(third.战报.some(e=>e.行动者===key&&e.事件==='阵法伤害'));
  assert.match(战报(查看局面(g,2),third,key,true),/金光伏魔阵/);
  assert.doesNotMatch(战报(查看局面(g,2),third,key,true),/万毒蚀骨阵/);
  const copy=复盘(JSON.parse(JSON.stringify(导出局(g))));
  assert.deepEqual(copy.frames.map(f=>f.阵法),g.frames.map(f=>f.阵法));
  assert.deepEqual(copy.frames.map(f=>f.战报),g.frames.map(f=>f.战报));
});

test('战斗预览 · 凡人可用低预算试阵，不改正式生成规则',()=>{
  const config=例局(6);
  for(const x of config.名单)x.请求.L=0;
  config.布阵[0].阵名='玄岩护山阵';
  const g=新战局(config);
  for(const x of Object.values(g.frames[0].阵法)){
    const art=g.frames[0].存档.功法库[x.功法];
    assert.equal(art.大境界,'凡人');
    assert.ok(art.特殊效果.length);
  }
  assert.doesNotThrow(()=>推演(g));
});

test('战斗预览 · 只传授不占阵位，环境阵不授予人物，不允许跨队维持',()=>{
  const config=例局(6);
  config.布阵[0].起始='只传授';
  const g=新战局(config);
  assert.equal(g.frames[0].阵法['阵/队伍1'],undefined);
  for(const name of ['沈知微','陆青衡']) {
    const learned=g.frames[0].存档.人物[name].持有.功法;
    assert.ok(learned.includes('试阵/队伍1'));
    assert.ok(!learned.includes('试阵/无主'));
  }
  config.布阵[0].维持者=['闻天工'];
  assert.throws(()=>新战局(config),/维持者/);
  config.布阵[0].维持者=[];
  assert.throws(()=>新战局(config),/维持者/);
});

test('战斗预览 · 消阵之后保留独立统计，反伤不计入攻阵者输出',()=>{
  const f={阵法索引:{护阵:{阵营:'队伍2',功法:'阵术',维持者:[]}},存档:{功法库:{阵术:{名称:'伏山阵'}}},战报:[
    {行动者:'护阵',事件:'阵法伤害',目标:'甲',实扣气血:6},
    {行动者:'护阵',事件:'恢复',目标:'乙',资源:'气血',实回:4},
    {行动者:'甲',事件:'攻阵',目标:'护阵',实扣灵气:13},
    {行动者:'甲',事件:'反伤',来源:'护阵',目标:'甲',实扣:3},
    {行动者:'甲',事件:'阵法消散',阵法ID:'护阵'},
  ]};
  const chart=统计([{id:'甲',队:0},{id:'乙',队:1}],[f,{战报:[]}]);
  assert.match(chart,/伏山阵 · 赤霄<\/span>.*?<b>9<\/b>/);
  assert.match(chart,/<td>甲<\/td><td>0\/0<\/td><td>9<\/td><td>0<\/td><td>13<\/td>/);
  assert.match(chart,/<td>伏山阵 · 赤霄<\/td><td>—<\/td><td>0<\/td><td>4<\/td>/);
});

test('战斗预览 · 仅按需记录真实候选，不改变骰值、战报或存档',()=>{
  const g=新战局(例局());
  const run=记录决策=>结算战斗(g.frames[0].存档,{},{
    开战:g.开战,自动战斗:true,记录决策,种子:轮次种子(0,g.config.种子),
  });
  const {决策,...result}=run(true);
  assert.deepEqual(result,run());
  assert.ok(决策.some(x=>x.候选?.length));
  for(const d of 决策.filter(d=>d.候选)){
    assert.ok(d.候选.length<=5);
    assert.ok(d.候选.every((x,i,a)=>i===0||x.评分<=a[i-1].评分));
  }
  assert.equal(推演(g,{连续:true}).决策.length,决策.length);
});

test('战斗预览 · 指定准备和动作，保存后复盘，可从开局重新试打',()=>{
  const g=新战局(例局());
  const input={指令:{沈知微:{准备:{格挡策略:'禁止'},主要:{类型:'攻击',方式:'御物',目标:'秦烈'},额外:{类型:'聚气'}}}};
  const first=推演(g,input);
  assert.deepEqual(first.决策.filter(x=>x.行动者==='沈知微'&&x.来源==='指定').map(x=>x.阶段),['准备','主要','额外']);
  assert.ok(first.决策.some(x=>x.来源==='托管'));
  const stop=推演(g,{事件:'停战'});
  assert.equal(stop.秒,1);
  assert.ok(stop.结局);
  const data=JSON.parse(JSON.stringify(导出局(g)));
  const copy=复盘(data);
  assert.deepEqual(copy.frames.at(-1).存档,stop.存档);
  assert.deepEqual(copy.frames[1].战报,first.战报);
  copy.frames.length=1;
  assert.deepEqual(推演(copy,input).轮后,first.轮后);
  data.记录[0].轮后.沈知微.气血++;
  assert.throws(()=>复盘(data),/复盘/);
});

test('战斗预览 · 玩家遇险不提交试算轮，手动推进照常结算',()=>{
  const game=新战局(例局(4));
  const before=structuredClone(game.frames);
  assert.equal(推演(game,{连续:true}).暂停,'玩家遇险');
  assert.deepEqual(game.frames,before);
  assert.ok(推演(game).结局);
});

test('战斗预览 · 编队校验、初始状态和四队分配',()=>{
  const c=例局();
  c.名单.forEach((x,i)=>x.队=i);
  Object.assign(c.名单[0],{气血:50,灵气:0,余寿:1});
  const g=新战局(c);
  const [u]=查看局面(g,0);
  assert.equal(u.x.灵气,0);
  assert.equal(u.x.气血,Math.round(u.x.气血上限/2));
  assert.equal(u.x.寿命-u.p.寿元.年龄,1);
  assert.equal(new Set(Object.values(g.开战.参战).map(x=>x.阵营)).size,4);
  c.名单[0].气血=101;
  assert.throws(()=>新战局(c),/气血/);
  c.名单[0].气血=50;
  c.名单[1].请求.姓名=c.名单[0].请求.姓名;
  assert.throws(()=>新战局(c),/重复/);
});

test('战斗预览 · 统计包括傀儡结构损失、修复及吸血，排除回灵',()=>{
  const list=[{id:'甲',队:0},{id:'乙',队:1}];
  const events=[
    {事件:'伤害',实扣结构:35,目标:'乙'},{事件:'恢复',资源:'灵气',实回:20},
    {事件:'吸血',实回气血:3},{事件:'修复结构',修复:5},
  ].map(e=>({...e,行动者:'甲'}));
  const html=统计(list,[{战报:events}]);
  assert.match(html,/<td>甲<\/td><td>0\/0<\/td><td>0<\/td><td>8<\/td>/);
  assert.match(html,/<td>乙<\/td><td>0\/0<\/td><td>35<\/td>/);
});

test('战斗预览 · 未结算只看实践次数，停战后展示收获，复盘可重建且不改旧帧',()=>{
  const game=新战局(例局(0)),a=推演(game);
  const list=查看局面(game,1);
  assert.match(统计(list,game.frames),/待战后结算/);
  assert.doesNotMatch(战报(list,a,'',false),/战后技艺成长/);
  const b=推演(game,{事件:'停战'});
  assert.ok(b.技艺成长.length);
  assert.match(战报(list,b,'',false),/战后技艺成长/);
  assert.match(统计(list,game.frames),/战后技艺成长/);
  const replay=复盘(JSON.parse(JSON.stringify(导出局(game))));
  assert.deepEqual(replay.frames.at(-1).技艺成长,b.技艺成长);
  assert.deepEqual(replay.frames[1].存档.战况.技艺实践,a.存档.战况.技艺实践);
});
