import example from './example.json' with { type: 'json' };
import { 生成功法 } from './arts.mjs';
import { resolveRound } from './round.mjs';

let state = structuredClone(example.战况);
const id = 'art_006';
state.功法库[id] = 生成功法({
  名称: '守山阵', 描述: '借山势化解冲击。', 类型: '阵法', 五行: '土', 大境界: '炼气', 品质: '凡',
  分配: { 灵气容量: 50, 坚韧度: 50 },
  特殊效果: [{ 触发: '阵法光环', 目标: '友方', 修正: '减免', 数值: '+3' }],
});
console.log('守山阵', state.功法库[id].基础数值);
const charge = { 类型: '结阵', 功法: id };
for (const 额外 of [charge, { 类型: '聚气' }, charge]) {
  const round = resolveRound(state, { 顾青: { 额外 } });
  state = round.战况;
  console.log(round.战报.find(e => e.事件 === 额外.类型).文本);
}

const sword = { 方式: '近身', 装备: '斩岩剑', 功法: 'art_002' };
const breakArray = { 方式: '破阵' };
for (const [attack, die] of [[sword, 16], [breakArray, 17], [breakArray, 18]]) {
  const 主要 = { 类型: '攻击', 目标: Object.keys(state.阵法)[0], 目标类型: '阵法', ...attack };
  const round = resolveRound(state, { 秦烈: { 主要 } }, { 骰序: [die, 9] });
  console.log('\n从同一座满灵气的阵法开始');
  for (const e of round.战报) if (['命中', '攻阵', '破阵', '维持阵法'].includes(e.事件)) console.log(e.文本);
}
