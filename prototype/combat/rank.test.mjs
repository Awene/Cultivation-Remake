import test from 'node:test';
import assert from 'node:assert/strict';
import example from './example.json' with {type:'json'};
import { resolveRound } from './round.mjs';
import { 建立功法索引 } from './arts.mjs';
import { 读取联动 } from '../effects/profile.mjs';

const 场景 = () => structuredClone(example.战况);
const 进攻 = { 类型:'攻击',方式:'近身',目标:'顾青',装备:'斩岩剑',功法:'art_002' };
const 事件 = (r,name) => r.战报.filter(x => x.事件 === name);

test('越阶的已学功法按人过滤，不参加托管、联动与运转，突破后原 ID 可用', () => {
  const s = 场景();
  s.功法库.art_002.大境界 = '筑基';
  s.功法库.art_002.特殊效果 = [{触发:'动作后',施加状态:'蓄力',层数:1}];
  s.功法库.art_001.大境界 = '筑基';
  s.人物.沈砚.持有.功法.push('art_002');
  s.人物.沈砚.修炼进度.大境界='筑基';
  const index = 建立功法索引(s);
  assert.equal(index.get('秦烈').has('art_002'),false);
  assert.equal(index.get('沈砚').has('art_002'),true);
  assert.equal(读取联动('秦烈',{存档:s}).提供.has('蓄力'),false);
  const r = resolveRound(s, {秦烈:{主要:进攻}});
  assert.ok(事件(r,'无效').some(x=>x.文本.includes('境界')));
  assert.equal(事件(r,'伤害').length,0);
  assert.equal(r.战况.人物.顾青.运转功法.护体,null);
  assert.ok(r.战况.人物.秦烈.持有.功法.includes('art_002'));
  assert.equal(s.人物.顾青.运转功法.护体,'art_001');
  const auto = resolveRound(s, {秦烈:{主要:进攻}}, {自动战斗:'改令'});
  assert.ok(事件(auto,'改令').some(e=>e.动作?.类型==='攻击' && e.动作.功法!=='art_002'));
  s.人物.秦烈.修炼进度.大境界='筑基';
  assert.ok(建立功法索引(s).get('秦烈').has('art_002'));
  assert.equal(事件(resolveRound(s,{秦烈:{主要:进攻}}),'无效').length,0);
});

test('旧配装越阶的武器、饰品和护甲自动卸回背包，保留完整度，不能提供任何触发或被动', () => {
  const s = 场景();
  const bag = s.人物.秦烈.持有.装备;
  bag.斩岩剑.大境界='筑基';
  bag.赤金冠.大境界='筑基';
  bag.玉环={物品ID:'环',完整度:46};
  s.物品库={环:{名称:'青玉环',描述:'青玉制。',类型:'饰品',大境界:'金丹',品质:'玄',
    五行精华:{金:1,木:1,水:1,火:1,土:1},效果:{遁速:'+999'},
    触发效果:[{触发:'战斗开始',获得蓄力:9}]}};
  s.参战.秦烈.装备栏.饰品一='玉环';
  const ref = 场景();
  ref.参战.秦烈.装备栏={};
  const r = resolveRound(s, {秦烈:{主要:进攻}});
  assert.deepEqual(r.战况.人物.秦烈.持有.装备,bag);
  assert.deepEqual(r.战况.参战.秦烈.装备栏,{});
  assert.equal(事件(r,'伤害').length,0);
  assert.deepEqual(r.轮后.秦烈,resolveRound(ref,{}).轮后.秦烈);
  assert.equal(事件(r,'境界不足').length,3);
});

test('越阶阵法移除不合格维持者，不能自行变成环境阵，不影响原有无主阵', () => {
  const s = 场景();
  s.功法库.art_006.大境界='金丹';
  s.阵法={一:{功法:'art_006',维持者:['顾青']},二:{功法:'art_006',维持者:[]}};
  const r = resolveRound(s,{顾青:{额外:{类型:'结阵',功法:'art_006'}}});
  assert.equal(r.战况.阵法.一,undefined);
  assert.ok(r.战况.阵法.二);
  assert.equal(事件(r,'结阵').length,0);
  assert.ok(事件(r,'无效').some(x=>x.文本.includes('境界')));
  const p = s.人物.沈砚;
  p.修炼进度.大境界='金丹';
  p.持有.功法.push('art_006');
  s.阵法.一.维持者.push('沈砚');
  assert.deepEqual(resolveRound(s,{}).战况.阵法.一.维持者,['沈砚']);
});

test('炼气修士仍能用高阶丹药和符箓', () => {
  const s=场景();
  s.人物.秦烈.持有.物品.火星符.大境界='筑基';
  s.人物.顾青.持有.物品.回春丹.大境界='金丹';
  const r=resolveRound(s,{
    顾青:{额外:{类型:'使用',物品:'回春丹'}},
    秦烈:{额外:{类型:'使用',物品:'火星符',目标:'沈砚'}},
  },{骰序:[20,1]});
  assert.equal(事件(r,'无效').length,0);
  assert.equal(r.战况.人物.顾青.持有.物品.回春丹.数量,1);
  assert.equal(r.战况.人物.秦烈.持有.物品.火星符,undefined);
  assert.ok(事件(r,'伤害').length>0);
});
