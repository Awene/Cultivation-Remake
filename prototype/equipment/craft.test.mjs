import test from 'node:test';
import assert from 'node:assert/strict';
import { 工艺文案 } from './craft.mjs';
import { 外形, 穿戴外形, 特有外形 } from './appearances.mjs';
import { 衣橱 } from '../character/wardrobe.mjs';
import { 生成装备, 创建装备生成器, 登记装备 } from './generate.mjs';
import { 读取配装, 选择进攻装备, 定位装备, 损伤装备 } from '../combat/equipment.mjs';

test('同名两把剑使用独立的物品定义、装备实例和完整度，按槽或编号只能命中对应物品',()=>{
  const 库={}, 名称='听雪长剑';
  const 造 = (五行,Q)=>生成装备({名称,子类:'刀剑',五行,L:2,Q},{随机:()=>0});
  const 水剑=造('水',1),火剑=造('火',3);
  const 装备={甲:登记装备(库,'水剑图样',水剑),乙:登记装备(库,'火剑图样',火剑)};
  assert.throws(()=>登记装备(库,'水剑图样',火剑),/物品ID已存在/);
  const 装备栏={武器一:'甲',武器二:'乙'};
  const 配装=读取配装(装备,{装备栏},{},库);
  const 甲=选择进攻装备(配装,'近身','甲'),乙=选择进攻装备(配装,'近身','乙');
  assert.equal(甲.装备.名称,名称);
  assert.equal(乙.装备.名称,名称);
  assert.deepEqual(甲.装备.五行精华,水剑.装备.五行精华);
  assert.deepEqual(乙.装备.五行精华,火剑.装备.五行精华);
  assert.notDeepEqual(甲.装备.五行精华,乙.装备.五行精华);
  assert.equal(定位装备(配装,{目标装备:'乙'},{}).槽,'武器二');
  assert.equal(定位装备(配装,{目标装备:名称},{}),undefined);
  损伤装备({装备},装备栏,定位装备(配装,{目标位置:'武器一'},{}),100);
  assert.deepEqual(装备栏,{武器二:'乙'});
  assert.equal(装备.甲.完整度,0);
  assert.equal(装备.乙.完整度,100);
  assert.equal(读取配装(装备,{装备栏},{},库).按槽.get('武器二').装备.名称,名称);
});

test('用料与纹样名称、描述成对生成，保留同一器形及手填文字',()=>{
  const 造 = (描述分类,值,请求={})=>生成装备({L:2,Q:2,...请求},{描述分类,随机:()=>值}).装备;
  const 丝袜=造('丝袜',0.5);
  assert.match(丝袜.名称,/丝袜$/);
  assert.match(丝袜.描述,/^丝袜以.*丝织成。/);
  const 笛=造('笛子',0.5);
  assert.match(笛.名称,/竹笛$/);
  assert.match(笛.描述,/竹笛以.*竹制成/);
  const 剑=造('长剑',0.8),袍=造('道袍',0.8);
  assert.match(剑.名称,/纹长剑$/);
  assert.ok(剑.描述.startsWith('长剑的剑脊錾着'+剑.名称.slice(0,-2)));
  assert.ok(袍.描述.startsWith('道袍的衣襟绣着'+袍.名称.slice(0,-2)));
  assert.equal(造('道袍',0.8,{名称:'手织道袍'}).名称,'手织道袍');
  const 手填=造('道袍',0.5,{描述:'师父亲手裁的旧道袍。'});
  assert.equal(手填.描述,'师父亲手裁的旧道袍。');
  assert.doesNotMatch(手填.名称,/冰蚕丝|云棉布|云雷纹/);
});

test('文案覆盖衣橱和具体器形，三档用料不串档，连接处不重复',()=>{
  const 形态=new Set([...Object.values(衣橱).flat().map(x=>x.分类),
    ...Object.values({...外形,...穿戴外形,...特有外形}).flat().map(x=>x[0])]);
  const 取 = (形,档,用材=true,r=0)=>工艺文案(形,档,用材,[],[],()=>r);
  for(const 形 of 形态) {
    if(形==='奇珍') continue;
    for(const 档 of [0,1,2]) {
      for(const 用材 of [true,false]) for(let i=0;i<16;i++) {
        const {名称,描述}=取(形,档,用材,i/16);
        assert.doesNotMatch(名称,/(.)\1|undefined/);
        assert.ok(描述.startsWith(形));
        assert.match(描述,/^[^。]+。[^。]+。$/);
        assert.doesNotMatch(描述,/undefined|NaN/);
      }
    }
  }
  assert.deepEqual([0,1,2].map(档=>取('丝袜',档).名称),['桑蚕丝袜','冰蚕丝袜','万载冰蚕丝袜']);
  assert.match(取('丝袜',1).描述,/冰蚕丝/);
  assert.equal(取('玉佩',0).名称,'青玉佩');
  assert.equal(取('长剑',1).名称,'玄铁长剑');
  assert.equal(取('古琴',1).名称,'雷击木古琴');
  assert.equal(取('阵盘',1,true,0.25).名称,'落星石阵盘');
  assert.equal(取('道袍',1).名称,'云棉布道袍');
});

test('近期同一器形用料和纹样耗尽后仍能换名，手填同名保持原样',()=>{
  const 造=创建装备生成器({随机:()=>0.5});
  const 生成=(请求={})=>造({L:2,Q:1,子类:'刀剑',...请求},{描述分类:'长剑'}).装备;
  const 店铺=Array.from({length:24},()=>生成());
  assert.equal(new Set(店铺.map(x=>x.名称)).size,24);
  assert.ok(店铺.some(x=>x.名称.endsWith('纹长剑')));
  const 原名=店铺[0].名称;
  assert.equal(生成({名称:原名}).名称,原名);
});
