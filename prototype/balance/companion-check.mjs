// 方案 C：蜂后或机关核心按一个完整单位结算。样例仅用于隔离体型影响。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { 对战 } from './check.mjs';
import { 基数, 层级 } from '../combat/rules.mjs';
import { 生成功法 } from '../combat/arts.mjs';
import { 单位集群, 转移归属 } from '../combat/companions.mjs';
import { 展开集群, 提取个体, 合并集群 } from '../combat/groups.mjs';
import { resolveRound } from '../combat/round.mjs';

const 尺寸 = ['微型', '小型', '中型', '大型', '巨型'];
const 境界 = ['炼气', '筑基', '金丹'];
const 种类 = ['灵兽', '傀儡'];
const 精华 = (金, 木, 土) => ({ 金, 木, 水: 0, 火: 0, 土 });

// 每个场景只改变一项。不同攻防比用于防止恰好相差一次击杀导致的偏差。
function 样本(类别, 大境界, 体型, 技能, 金 = 2, 数量 = 1) {
  const B = 基数(层级(大境界)), 金值 = 金 * B / 10, 土值 = 2 * B / 10;
  const common = { 数量, 体型, 品质: '玄', 技能: 技能 ? [技能] : [] };
  if (类别 === '傀儡') return {
    ...common, 大境界, 五行精华: 精华(金值, 3 * B / 10, 土值),
    灵气容量: 2 * B, 资源池: { 结构损失: 0, 灵气损失: 0 },
  };
  return {
    ...common, 种族: '试算兽', 寿元: { 年龄: 8, 寿命: 120 },
    修炼进度: { 大境界, 小境界: '前期', 修炼进度: 0 },
    属性: { 根骨: 10, 气感: 10, 神魂: 10, 机敏: 10, 悟性: 10 },
    特长: ['炼体'], 资源池: { 气血损失: 0, 灵气损失: 0 },
    天然攻击: { 名称: '爪', 五行精华: 精华(金值, 0, 0) },
    天然防御: { 名称: '甲', 五行精华: 精华(0, 0, 土值) },
  };
}

function 技能库(大境界) {
  const make = (名称, 攻击范围) => 生成功法({
    大境界, 品质: '玄', 名称, 描述: '攻击前方。', 类型: '近身', 五行: '土',
    分配: { 伤害: 100 - 攻击范围, 攻击范围 },
  });
  return { 单攻: make('直刺', 0), 范围: make('横扫', 25) };
}

function 场景(类别, 大境界, 体型, 左, 右, 金) {
  const 单位 = (尺寸, 技能, 阵营) => 展开集群(单位集群(类别, 样本(类别, 大境界, 尺寸, 技能, 金), 阵营))[0];
  const a = 单位(体型, 左, '队伍1'), b = 单位('中型', 右, '队伍2');
  return {
    类型: '死斗', 人物: { 甲: a.人物, 乙: b.人物 }, 参战: { 甲: a.参战, 乙: b.参战 },
    功法库: 技能库(大境界),
  };
}

// 对照样本没有其他闪避修正，抵消已实装的体型加值即可复现旧版。
const 旧版补偿 = { 微型: -4, 小型: -2, 中型: 0, 大型: 1, 巨型: 2 };
export function 体型对战(类别, pairs = 32, seed = 42, 旧版 = false) {
  const rows = [];
  for (const [左, 右] of [[null, null], ['单攻', '单攻'], ['范围', '范围'], ['范围', '单攻']]) {
    for (const 体型 of 尺寸) {
      const row = { 类别, 体型, 左: 左 ?? '普攻', 右: 右 ?? '普攻', 场次: 0, 胜: 0, 负: 0, 平: 0, 超时: 0, 总轮数: 0 };
      for (const [i, 大境界] of 境界.entries()) {
        for (const 金 of [1, 2, 3]) {
          const 战况 = 场景(类别, 大境界, 体型, 左, 右, 金);
          if (旧版) 战况.人物.甲.体质 = { 效果: { 闪避: String(旧版补偿[体型]) } };
          const r = 对战({ 战况, 主角: '甲' }, { pairs, rounds: 24, seed: seed + i * 3 + 金 - 1 });
          assert.equal(r.无效指令局, 0);
          for (const k of ['场次', '胜', '负', '平', '超时', '总轮数']) row[k] += r[k];
        }
      }
      rows.push(row);
    }
  }
  return rows;
}

// 真实野外群体按个体展开，蜂后与机关核心都用单体。对比同模板的出手、受击与伤势。
export function 提取检查(类别) {
  const 群 = 单位集群(类别, 样本(类别, '筑基', '微型', '单攻', 2, 100), '队伍1');
  群.资源池 = { 气血损失: 37, 灵气损失: 12 };
  const [原成员] = 展开集群(群);
  const { 个体, 剩余 } = 提取个体(群, 1);
  assert.deepEqual(个体.人物, 原成员.人物);
  assert.equal(剩余.数量, 99);
  for (const k of ['气血损失', '灵气损失']) {
    assert.equal(剩余.资源池[k] + 个体.人物.资源池[k], 群.资源池[k]);
  }
  // 对比直接生成与从满状态集群中提取的同模板个体。
  const fresh = 单位集群(类别, 样本(类别, '筑基', '微型', '单攻', 2, 100), '队伍1');
  const small = 提取个体(fresh).个体;
  const solo = 场景(类别, '筑基', '微型', '单攻', '范围', 2);
  assert.deepEqual(small.人物, solo.人物.甲);
  const attack = (目标, 功法) => ({ 主要: { 类型: '攻击', 方式: '近身', 目标, 功法 } });
  const act = { 甲: attack('乙', '单攻'), 乙: attack('甲', '范围') };
  const normal = resolveRound(solo, act);
  const extracted = resolveRound({ ...solo, 参战: { ...solo.参战, 甲: small.参战 } }, act);
  assert.deepEqual(normal.战报, extracted.战报);
  assert.deepEqual(normal.轮后, extracted.轮后);
  const groupBattle = { ...solo, 人物: { 乙: solo.人物.乙 }, 参战: { 乙: solo.参战.乙 }, 集群: { 甲: fresh } };
  const shots = resolveRound(groupBattle, { 甲: act.甲 }, { 骰序: Array(32).fill(1) });
  const hits = resolveRound(groupBattle, { 乙: act.乙 });
  const coverage = r => r.战报.find(e => e.事件 === '范围').覆盖数量;
  const multiple = { ...solo, 人物: { 乙: solo.人物.乙 }, 参战: { 乙: solo.参战.乙 } };
  const orders = {};
  let rest = fresh;
  for (const id of ['一', '二', '三', '四']) {
    const { 个体: m, 剩余 } = 提取个体(rest, 1);
    rest = 剩余;
    multiple.人物[id] = m.人物;
    multiple.参战[id] = m.参战;
    orders[id] = act.甲;
  }
  const together = resolveRound(multiple, orders, { 骰序: Array(16).fill(1) });
  for (const unit of Object.values(multiple.参战)) delete unit.计入集火;
  const independent = resolveRound(multiple, orders, { 骰序: Array(16).fill(1) });
  return {
    类别, 百只出手: shots.集火[0].出手数, 百只被覆盖: coverage(hits),
    提取单只出手: extracted.集火[0].出手数, 提取单只被覆盖: coverage(extracted),
    四只同队提取单位出手: together.集火[0].出手数,
    解除标记后出手: independent.战报.filter(e => e.事件 === '命中').length,
  };
}

// 新草案要求保留血脉。用完全相同的基础数值检查品质能否单独区分模板。
export function 血脉检查() {
  const make = 品质 => 单位集群('灵兽', { ...样本('灵兽', '筑基', '微型', '单攻', 2, 3), 品质 }, '队伍1');
  const high = make('天');
  let 可混合 = true;
  try { 合并集群(high, make('凡')); }
  catch (err) {
    if (!err.message.includes('同模板')) throw err;
    可混合 = false;
  }
  return { 天品提取后品质: 提取个体(high).个体.人物.品质 ?? '缺失', 凡天同数值可合并: 可混合 };
}

// 实际从野外收服并通过主人的默认出战配置进入战斗，不直接把集群插进参战表。
function 主人(大境界) {
  return {
    寿元: { 年龄: 30, 寿命: 180 },
    修炼进度: { 大境界, 小境界: '前期', 修炼进度: 0 },
    属性: { 根骨: 10, 气感: 10, 神魂: 10, 机敏: 10, 悟性: 10 },
    技艺: { 战斗类: { 炼体: 40 * 基数(层级(大境界)) } },
    持有: { 装备: {}, 物品: {}, 功法: [], 灵兽: {}, 傀儡: {} },
    资源池: { 气血损失: 0, 灵气损失: 0, 战斗状态: [], 常规状态: [] },
  };
}

export function 出战检查(类别, 数量) {
  const 表 = 类别 === '灵兽' ? '野生灵兽' : '无主傀儡';
  const unit = 样本(类别, '筑基', '微型', '单攻', 2, 数量);
  const save = 转移归属({
    人物: { 甲: 主人('筑基'), 乙: 主人('筑基') },
    [表]: { 青卫: { ...unit, 所在地点: '试炼场' } },
  }, { 类别, 名称: '青卫', 新主: '甲' });
  save.人物.甲.出战配置 = { 类别, 名称: '青卫' };
  const s = {
    类型: '死斗', 人物: save.人物, 参战: { 甲: { 阵营: '队伍1' }, 乙: { 阵营: '队伍2' } },
    功法库: 技能库('筑基'),
  };
  const deploy = resolveRound(s, {});
  const id = deploy.战况.参战.甲.当前出战;
  assert.ok(id);
  // 全部故意掷出 1，避免目标中途阵亡造成出手数偏低。
  const test = resolveRound(deploy.战况, {
    [id]: { 主要: { 类型: '攻击', 方式: '近身', 目标: '乙', 功法: '单攻' } },
  }, { 骰序: Array(64).fill(1) });
  assert.ok(!test.战报.some(e => e.事件 === '无效'));
  return { 类别, 原群: 数量, 收服数量: save.人物.甲.持有[类别].青卫.数量, 余群: save[表].青卫?.数量 ?? 0,
    出战数量: deploy.顺序.length - 2, 集火出手: test.战报.filter(e => e.事件 === '命中').length };
}

// 同一名修士各带一名同阶同类单位，仅甲方的体型变化。默认托管优先攻击登记在前的敌方主人。
export function 携伴对战(类别, pairs = 32, seed = 42) {
  return 尺寸.map(体型 => {
    const 主仆 = (名称, 大小) => {
      const p = 主人('筑基');
      p.持有[类别][名称] = 样本(类别, '筑基', 大小, '单攻');
      p.出战配置 = { 类别, 名称 };
      return p;
    };
    const 战况 = {
      类型: '死斗', 人物: { 甲: 主仆('甲伴', 体型), 乙: 主仆('乙伴', '中型') },
      参战: { 甲: { 阵营: '队伍1' }, 乙: { 阵营: '队伍2' } }, 功法库: 技能库('筑基'),
    };
    const r = 对战({ 战况, 主角: '甲' }, { pairs, seed, rounds: 24 });
    assert.equal(r.无效指令局, 0);
    return { 类别, 体型, 胜: r.胜, 场次: r.场次, 超时: r.超时 };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [n = '4', start = '42', mode = '现行', kind] = process.argv.slice(2);
  if (!['现行', '旧版'].includes(mode) || (kind && !种类.includes(kind))) {
    throw new Error('用法：node prototype/balance/companion-check.mjs [换位对数] [种子] [现行|旧版] [灵兽|傀儡]');
  }
  const pairs = Number(n), seed = Number(start);
  for (const 类别 of kind ? [kind] : 种类) {
    if (mode === '现行') {
      if (类别 === '灵兽') console.table([血脉检查()]);
      console.table([提取检查(类别)]);
      console.table([出战检查(类别, 1), 出战检查(类别, 100)]);
      console.table(携伴对战(类别, pairs, seed));
    }
    console.table(体型对战(类别, pairs, seed, mode === '旧版').map(row => ({
      ...row, 胜率: (row.胜 * 100 / row.场次).toFixed(1) + '%',
      平均轮数: (row.总轮数 / row.场次).toFixed(2),
    })));
  }
}
