// 对比同额的实际成品，复用战斗原型、种子、换位和对手。保留原先的手工样例供对照。
import { pathToFileURL } from 'node:url';
import { 大境界, 分配 } from './prices.mjs';
import { 技艺基数, 技艺参考 } from '../growth/scales.mjs';
import { 对战, 复核 } from './check.mjs';
import { 对手, 试招场景, 方案 } from './lineups.mjs';

const 观察 = name => 方案.find(x => x.名称 === name).观察;
const 常驻 = name => n => ({ 饰品: { 效果: { [name]: '+' + n } } });

export function 同价方案(境界 = '炼气', 品质 = '凡', 额外百分比 = 0) {
  const settings = { 境界, 品质, 额外百分比 };
  const { 总额, B, 词条上限 } = 分配(settings, []);
  const rows = [];
  function add(名称, 编号, 生成, 跟踪, 首条占比 = 0.5) {
    const list = [编号].flat();
    const { 正面, 已用 } = 分配(settings, list.map((id, i) => ({
      编号: id, 投入: list.length === 1 ? 总额 : 总额 * (i ? 1 - 首条占比 : 首条占比),
    })));
    const output = 正面.every(x => x.可用) && 生成(...正面.map(x => x.数值));
    rows.push({ 名称, 总额, 已用, 结果: 正面.map(x => x.文本).join('、'), 成品: output && { ...output, 观察: 跟踪 } });
  }
  add('增伤', 'P01', n => 常驻('伤害')(n + '%'));
  add('固定伤害', 'P01值', 常驻('伤害'));
  add('命中', 'P08', 常驻('命中'));
  add('闪避', 'P09', 常驻('闪避'));
  add('减伤', 'P19', n => ({ 饰品: { 效果: { 受伤倍率: '-' + n + '%' } } }));
  add('固定减免', 'P04', 常驻('减免'));
  add('饮血', 'A02吸', n => ({ 武器: { 触发效果: [{ 触发: '造成气血伤害后', 吸血: n + '%' }] } }), 观察('饮血'));
  add('荆棘', 'A12', n => ({ 饰品: { 触发效果: [{ 触发: '受到攻击伤害后', 反伤: n + '%' }] } }), 观察('荆棘'));
  if (词条上限 === 2) {
    add('攻守平分', ['P01', 'P19'], (a, d) => ({ 饰品: { 效果: { 伤害: '+' + a + '%', 受伤倍率: '-' + d + '%' } } }));
    const 爆炎 = (层数, 每层伤害) => ({
      层数, 招式: { 特殊效果: [
        { 触发: '命中后', 施加状态: '灼烧' },
        { 触发: '施加状态后', 条件: { 状态: '灼烧' }, 引爆: { 阈值: '3S', 消耗: '全部', 名称: '爆炎', 五行: '火', 每层伤害 } },
      ] },
    });
    add('灼烧引爆', ['A03火', 'A08爆'], 爆炎, 观察('灼烧引爆'));
    add('偏重叠层', ['A03火', 'A08爆'], 爆炎, 观察('灼烧引爆'), 0.75);
  }
  return { rows, B };
}

function 场景(build, enemy, 境界, B) {
  const scene = 试招场景(build, enemy);
  const s = scene.战况;
  if (build.层数) s.状态库.灼烧.层数 = build.层数;
  for (const p of Object.values(s.人物)) {
    p.修炼进度.大境界 = 境界;
    p.技艺.战斗类.炼体 = 技艺基数(大境界.indexOf(境界)) * 技艺参考.专精;
    p.持有.装备.剑.五行精华.金 = B / 10;
  }
  if (enemy.名称 === '耐打') s.人物.对手.持有.装备.佩.效果 = { 减免: '+' + B * 0.4 };
  for (const a of Object.values(s.功法库)) {
    a.大境界 = 境界;
    a.基础数值.伤害 = B / 5;
    a.消耗 = '灵气: ' + B / 5;
  }
  return scene;
}

export function 同价快检(境界 = '炼气', 品质 = '凡', options = {}) {
  if (!大境界.slice(1).includes(境界)) throw new Error('快检样例适用于炼气至大乘');
  const { rows, B } = 同价方案(境界, 品质);
  const result = rows.map(({ 成品, ...row }) => {
    if (!成品) return { ...row, 提示: ['未达到起价'] };
    const 分组 = Object.fromEntries(对手.map(x => [x.名称, 对战(场景(成品, x, 境界, B), options)]));
    return { ...row, 分组 };
  });
  for (const r of result) {
    if (r.分组) r.提示 = 复核(r.分组, r === result[0] ? null : result[0].分组);
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [境界 = '炼气', 品质 = '凡', seed = 42, pairs = 8] = process.argv.slice(2);
  const rows = 同价快检(境界, 品质, { seed, pairs });
  console.log(境界 + ' · ' + 品质 + '品 · 每件上限 ' + rows[0].总额 + ' · 参照为全额增伤，种子 ' + seed);
  console.table(rows.map(({ 名称, 结果, 分组, 提示 }) => {
    const data = Object.values(分组 ?? {});
    const sum = key => data.reduce((s, x) => s + x[key], 0);
    return { 名称, 结果, 胜场: sum('胜') + '/' + sum('场次'),
      ...Object.fromEntries(Object.entries(分组 ?? {}).map(([key, r]) => [key, Math.round(100 * r.胜 / r.场次) + '%'])),
      生效局: data[0]?.生效局 == null ? '—' : sum('生效局'), 提示: 提示.join('，') || '—' };
  }));
}
