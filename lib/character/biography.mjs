import { 基数, 技艺基数, 技艺参考 } from '../growth/scales.mjs';
import { 攻击技艺 } from '../combat/rules.mjs';

export const 实力档位 = ['入门','普通','强大','致命'];
export const 生产技艺 = ['炼器','驯兽','培育','医术','炼丹','制符'];
const 战斗技艺 = Object.values(攻击技艺);
const 熟练度 = [技艺参考.基础,技艺参考.兼修,技艺参考.专精,技艺参考.大师];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const pick = (list, random) => list[Math.floor(random() * list.length)];

// 省略才抽取。不同组可以组合，普通路人经常没有特别经历。
const 经历组 = [
  ['家境贫寒','家境富裕','商贾出身','家道中落','败家成性'],
  ['散修出身','名门弟子','世家子弟','失去传承'],
  ['苦修之士','大器晚成','丹药堆砌','多次突破失败','屡次燃寿'],
  ['身经百战','养尊处优','生死搏杀','常年逃亡','专精一道','博采众长'],
  ['潜心钻研','百艺傍身','匠人传承','常年采集'],
];
export function 初始生平(输入, L, 随机) {
  if (输入 !== undefined) return [...new Set(输入.map(x => x.trim()))];
  const 候选 = L ? [...经历组] : [经历组[0],经历组[3],经历组[4]];
  const 结果 = [];
  for (const 概率 of [0.45,0.2]) {
    if (随机() < 1 - 概率) break;
    const [组] = 候选.splice(Math.floor(随机() * 候选.length), 1);
    结果.push(pick(组, 随机));
  }
  return 结果;
}

// 给定同一组随机数，财富和实力使用各自的输入；显式指定实力也不挪动财富的抽样。
export function 生成资历(p, 请求, 随机) {
  const { L } = 请求, B = 基数(L), k = Math.floor(L);
  const 有 = (...词) => 词.some(x => p.生平.includes(x));
  const 实力骰 = 随机(), 财富骰 = 随机();
  const 基准 = 请求.同阶实力 ?? (实力骰 < 0.3 ? '入门' : 实力骰 < 0.95 ? '普通' : '强大');
  const 增减 = Number(有('身经百战','生死搏杀')) + Number(有('根基深厚','久困瓶颈'))
    - Number(有('养尊处优','失去传承')) - Number(有('身负重伤'));
  const 档 = clamp(实力档位.indexOf(基准) + clamp(增减,-1,1), 0, 基准 === '致命' ? 3 : 2);
  const 财富倍率 = 有('家道中落','败家成性') ? 0.1 : 有('家境贫寒') ? 0.25 :
    有('家境富裕','富家子弟','商贾出身') ? 5 : 有('世家子弟') ? 2 : 1;
  const 横财 = 财富倍率 === 1 && 财富骰 > 0.97 ? 4 : 1;
  const 灵石 = Math.floor(B * (0.5 + 财富骰) * 财富倍率 * 横财);
  const 补齐 = (指定, 所有, 至少) => {
    const a = [...指定 ?? []];
    while (a.length < 至少) a.push(pick(所有.filter(k => !a.includes(k)), 随机));
    return a;
  };
  const 战斗 = 补齐(请求.战斗倾向, k ? 战斗技艺 : ['炼体'], k && 有('博采众长') ? 3 : 1);
  const 生产 = 补齐(请求.生产倾向, 生产技艺, 有('百艺傍身') ? 3 : 有('潜心钻研','匠人传承') ? 1 : 0);
  const 传承概率 = 有('家道中落') ? 0.35 : 有('奇遇连连') ? 0.15 : 有('世家子弟') ? 0.05 : 0;
  let 传承;
  if (k > 0 && k < 8 && 随机() < 传承概率) {
    传承 = { 类型: 随机() < 0.5 ? '武器' : '典籍', L: Math.min(8, k + (随机() < 0.2 ? 2 : 1)), Q: 2 + Math.floor(随机() * 3) };
  }
  const 资历={ 基准, 同阶实力:实力档位[档], 战斗, 生产, 灵石, 传承 };
  return { ...资历, ...分配实力(p,L,资历,0) };
}

// 同阶实力是整队目标。伙伴分走的档位只从主人战斗熟练度、配装和功法品质中扣除。
export function 分配实力(p,L,{同阶实力,战斗,生产},占档) {
  const 档=实力档位.indexOf(同阶实力)-占档;
  if (!实力档位[档]) throw new Error('伙伴超过整队实力预算');
  const 有=(...词)=>词.some(x=>p.生平.includes(x));
  const T0 = 技艺基数(L);
  const 分配 = (所有, 排序, 主值, 衰减) => Object.fromEntries(所有.map(t => {
    const i = 排序.indexOf(t);
    // 只在最终分配时取整，排在末尾的已学技艺至少保留一点。
    return [t, i < 0 ? 0 : Math.max(1, Math.round(T0 * 主值 * 衰减 ** i))];
  }));
  const 技艺 = {
    战斗类: 分配(战斗技艺, 战斗, 熟练度[档] * (有('专精一道') ? 1.25 : 有('博采众长') ? 0.85 : 1),
      有('专精一道') ? 0.25 : 有('博采众长') ? 0.75 : 0.5),
    生产类: 分配(生产技艺, 生产, 有('潜心钻研') ? 技艺参考.大师 : 有('匠人传承') ? 技艺参考.专精 : 技艺参考.兼修,
      有('百艺傍身') ? 0.75 : 0.5),
  };
  // 家道中落保留原来的传承来源，现有行装和现金按落魄程度生成。
  const 配装档 = clamp(档 + Number(有('世家子弟','养尊处优')) - Number(有('家道中落','常年逃亡')), 0,4);
  const 功法档 = clamp(档 + Number(有('名门弟子','世家子弟','苦修之士')) - Number(有('失去传承','散修出身')), 0,4);
  return { 主人档:实力档位[档], 技艺, 配装档, 功法档 };
}

// 只补充能从生成结果看出的特征。此时数值已经确定，不再按新标签重算。
export function 反推生平(p, L, 推断) {
  const B = 基数(L);
  const tags = new Set([...p.生平, ...推断]);
  if (p.持有.灵石 >= 4 * B && !['商贾出身','富家子弟'].some(k => tags.has(k))) tags.add('家境富裕');
  if (p.持有.灵石 <= 0.2 * B && tags.has('世家子弟') && !tags.has('败家成性')) tags.add('家道中落');
  const 基础门槛 = 技艺基数(L) * 技艺参考.基础;
  if (Object.values(p.技艺.战斗类).filter(x => x >= 基础门槛).length >= 3 &&
      !tags.has('专精一道')) tags.add('博采众长');
  if (Object.values(p.技艺.生产类).filter(x => x > 0).length >= 3) tags.add('百艺傍身');
  return [...tags];
}
