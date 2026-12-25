import test from 'node:test';
import assert from 'node:assert/strict';
import { 生成人物, 人物工具定义 } from './generate.mjs';
import { 抽配装品质, 配装概率 } from './loadout.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 结算战斗 } from '../combat/session.mjs';

test('从凡人到大乘都穿齐三件，主修炼体或有御物技艺时另配武器', () => {
  for (const L of 人物工具定义.function.parameters.properties.L.enum) {
    for (const 战斗倾向 of [['炼体'],['神识'],['幻术','御物']]) {
      const { 人物:p, 物品库 } = 生成人物({ 姓名:'青衣', L, 战斗倾向, 生平:[], 同阶实力:'入门' }, { 随机:()=>0 });
      const 栏 = p.战斗配装.装备栏;
      const 带武器 = 战斗倾向[0] !== '神识';
      assert.equal(Boolean(栏.武器一),带武器);
      for (const 位置 of ['上装','下装','足部']) {
        const 物 = 物品库[栏[位置]];
        assert.equal(物.类型,位置);
        assert.equal(物.大境界,p.修炼进度.大境界);
        assert.equal(物.品质,'凡');
      }
      const 结果 = 读取配装(p.持有.装备,p.战斗配装,{},物品库,p.修炼进度.大境界);
      assert.equal(结果.按槽.size,带武器 ? 4 : 3);
    }
  }
});

test('未检测灵根的凡人可用生成的 L=0 武器进行近身攻击', () => {
  const 生成 = 姓名 => 生成人物({姓名,L:0,战斗倾向:['炼体'],生平:[]},{随机:()=>0.5});
  const a=生成('甲'), b=生成('乙');
  const 存档={人物:{甲:a.人物,乙:b.人物},物品库:{...a.物品库,...b.物品库},功法库:{}};
  assert.equal(a.人物.灵根.品阶,'未检测');
  const 装备=a.人物.战斗配装.装备栏.武器一;
  const 开战={类型:'死斗',参战:{甲:{阵营:'甲'},乙:{阵营:'乙'}}};
  const r=结算战斗(存档,{甲:{主要:{类型:'攻击',方式:'近身',目标:'乙',装备}}},{开战,骰序:[17,4]});
  assert.ok(r.战报.some(x=>x.装备===装备 && x.L===0 && x.事件==='命中'));
  assert.ok(Number.isFinite(r.轮后.乙.气血));
});

test('逐档遍历整套品质分布，强大至多一件天品，致命与顶配可抽两件', () => {
  for (const [档,概率] of 配装概率.entries()) {
    for (const 武器 of [false,true]) {
      const 件数 = 武器 ? 4 : 3;
      const 统计 = [0,0,0,0,0,0];
      for (let n=0; n<100; n++) {
        const 序列 = [(n%8)/8, (n+0.5)/100, 0, 0.999999, 0.5];
        const 品质 = Object.values(抽配装品质(档,武器,()=>序列.shift()));
        assert.equal(品质.length,件数);
        assert.ok(品质.every(q=>Number.isInteger(q) && q>=0 && q<=4));
        const 天品 = 品质.filter(q=>q===4).length;
        assert.ok(天品 <= (档 < 2 ? 0 : 档 === 2 ? 1 : 2));
        assert.ok(品质.filter(q=>q===3).length <= (天品 ? 0 : 1));
        统计[天品===2 ? 5 : Math.max(...品质)]++;
      }
      assert.deepEqual(统计,概率);
      assert.equal(统计[4]+统计[5],[0,0,5,20,35][档]);
      assert.equal(统计[5],[0,0,0,2,5][档]);
    }
  }
  assert.deepEqual(抽配装品质(3,true,()=>0.999999),{上装:2,下装:2,足部:4,武器一:4});
});

test('同一战力的修士按生平调整配装档，灵石独立，抽样结果不写进人物', () => {
  const 生成 = 生平 => 生成人物({姓名:'甲',L:2,战斗倾向:['神识'],同阶实力:'普通',生平},{随机:()=>0.5});
  const 平常 = 生成([]);
  assert.equal(平常.配装档,1);
  assert.equal(生成(['世家子弟']).配装档,2);
  assert.equal(生成(['家道中落']).配装档,0);
  assert.equal(生成(['世家子弟','常年逃亡']).配装档,1);
  const 有钱 = 生成(['家境富裕']);
  assert.ok(有钱.人物.持有.灵石 > 平常.人物.持有.灵石);
  assert.equal(有钱.配装档,平常.配装档);
  assert.ok(!('配装档' in 平常.人物));
});
