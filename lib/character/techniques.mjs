import { 主动类型, 功法代价项 } from '../combat/arts.mjs';
import { 功法词池, 匹配, 抽取, 功法预算不足 } from '../arts/effects.mjs';
import { 费用词 } from '../arts/generate.mjs';
import { 提取灵根 } from '../effects/catalog.mjs';
import { 分离代价 } from '../effects/drawbacks.mjs';

export const 招式类型 = k => k === '炼体' ? '近身' : k;
export const 所学分布 = {
  入门: { 运转:50, 招式:[2,2], 联动:10 },
  普通: { 运转:80, 招式:[2,3], 联动:30 },
  强大: { 运转:100, 招式:[3,4], 联动:60 },
  致命: { 运转:100, 招式:[4,6], 联动:90 },
};

export function 拟定所学({ 同阶实力, 生平, 战斗倾向 }, 随机) {
  const { 运转, 招式:[少,多] } = 所学分布[同阶实力];
  const 数量 = 少 + Math.floor(随机() * (多-少+1));
  const 招式 = 战斗倾向.map(招式类型);
  // 每项倾向至少保留一门。只维持一座阵，纯阵修其余位置可学辅助术。
  const 兼修 = 招式.filter(k=>k !== '阵法');
  while (招式.length < 数量) {
    招式.push(!兼修.length || 随机()<0.15 ? '辅助' : 抽取(兼修, (_,i)=>0.5**i, 随机));
  }
  const 常驻 = ['心法'];
  if (随机()*100 < 运转 || 生平.includes('常年逃亡')) 常驻.push('身法');
  if (随机()*100 < 运转 || 生平.includes('名门弟子')) 常驻.push('护体');
  return { 招式, 常驻 };
}

// 联动先生成来源，再生成响应。引爆须在施加灼烧的当次生效，交给运转功法。
const 联动组合 = [
  ['灼烧','引爆灼烧'],
  ['蓄力','蓄力落雷'],
  ['蓄力','蓄力增伤'],
  ['吸血','回血护盾'],
  ['恢复气血','回血回灵'],
  ['印记','印记增伤'],
];

export function 生成所学(p, { L, 五行, 关键词, 生成术, 随机, 抽品质 }) {
  const { 招式, 常驻 } = 拟定所学(p,随机);
  const 类型表 = [...招式,...常驻];
  const 品质 = 抽品质(类型表.length);
  const 计划 = 类型表.map((类型,i)=>({ L, 五行, 类型, Q:品质[i] }));
  const 成品 = new Map();
  // 只看本人的已定招式。联动试配撤销后同步释放效果，传承典籍也不占用。
  function 配招(术) {
    const 同类 = [...成品.values()].filter(r => r.功法.类型 === 术.类型);
    return 生成术(术, { 同类组合:同类.map(r => r.效果编号) });
  }
  const 未匹配 = [], 联动 = [];
  const 主动 = 计划.filter(x=>主动类型.includes(x.类型));
  const 运转 = 计划.slice(招式.length);
  const 主攻 = 计划[0];
  if (主动.includes(主攻) && p.生平.includes('生死搏杀') && !关键词.some(k=>费用词.includes(k)))
    主攻.关键词 = ['高消耗'];

  function 放入(可选, 词, 附加 = []) {
    const 条件 = 提取灵根(附加);
    const 空位 = 可选.filter(术=>!成品.has(术));
    const 备选 = 空位.map(术=>[术,术.类型]);
    // 优先保留所选技艺。额外招式可以改为辅助术，承担治疗或蓄力。
    if (词 && !条件 && !附加.includes('简朴') && !分离代价(附加).请求负面 &&
        功法词池('辅助').some(t=>匹配(t,词))) {
      for (const 术 of 空位) if (计划.indexOf(术)>=p.战斗倾向.length && 主动.includes(术) && 术.类型!=='辅助')
        备选.push([术,'辅助']);
    }
    for (const [术,类型] of 备选) {
      if (词==='蓄力' && !主动类型.includes(类型)) continue;
      if ((词 || 条件) && !(类型==='阵法' && 词==='攻击范围' && !条件) &&
          !功法词池(类型,条件).some(t=>(!词 || 匹配(t,词)) && (!条件 || 匹配(t,条件)))) continue;
      const 词组 = [...(术.关键词 ?? []), ...附加, ...(词 ? [词] : [])];
      try {
        const r = 配招({ ...术, 类型, 关键词:词组 });
        if (r.未匹配.length) continue;
        // 两个关键词命中同一招（如吸血与饮血），保留原招，空位留给随机搭配。
        for (const [原术, 已有] of 成品) {
          if (!附加.length && 已有.功法.类型 === 类型 && r.效果编号.every(id => 已有.效果编号.includes(id)))
            return 原术;
        }
        成品.set(术,r);
        return 术;
      } catch (e) {
        if (!(e instanceof 功法预算不足)) throw e;
      }
    }
  }

  if (关键词.length) {
    // 效果逐门分配。费用、条件和代价只修饰一门适用功法。
    const 修饰 = 关键词.filter(k=>费用词.includes(k) || k==='简朴');
    const { 正面, 指定代价, 请求负面 } = 分离代价(关键词.filter(k=>!修饰.includes(k)));
    const 根 = 提取灵根(正面);
    if (根) 修饰.push(根);
    if (请求负面) 修饰.push(指定代价?.名称 ?? '负面');
    const 效果 = 正面.filter(k=>k!==根);
    for (const 词 of 效果.length ? 效果 : [null]) {
      const 候选 = ['引爆','引爆灼烧','爆炎','灼烧翻倍'].includes(词) ? 运转 : 计划;
      const 可选 = !修饰.length ? 候选 : 候选.filter(({类型})=>
        (!修饰.some(k=>费用词.includes(k)) || 主动类型.includes(类型)) &&
        (!修饰.includes('简朴') || !['幻术','辅助'].includes(类型)) &&
        (!指定代价 || 功法代价项(类型).includes(指定代价.参数)));
      if (放入(可选,词,修饰)) {
        修饰.length=0;
        continue;
      }
      if (修饰.length && 词 && 放入(候选,词)) continue;
      if (词) 未匹配.push(词);
    }
    if (修饰.length) 未匹配.push(...修饰);
  } else if (随机()*100 < 所学分布[p.同阶实力].联动) {
    const 候选 = [...联动组合];
    while (候选.length) {
      const pair = 抽取(候选, ([k])=>五行==='火' && k==='灼烧' ? 5 : 1,随机);
      候选.splice(候选.indexOf(pair),1);
      const [来源,响应] = pair;
      const 发动 = 放入(主动,来源);
      if (!发动) continue;
      if (放入(['蓄力增伤','印记增伤'].includes(响应) ? 主动 : 运转,响应)) {
        联动.push(来源,响应);
        break;
      }
      成品.delete(发动);
    }
  }
  const 顺序 = [...运转,...计划.slice(0,招式.length)];
  for (const 术 of 顺序) if (!成品.has(术)) 成品.set(术,配招(术));
  return { 成品:顺序.map(术=>成品.get(术)), 未匹配, 联动 };
}
