import { 报价, 兑换, 词条容量, 价目, 代价返还 } from '../balance/prices.mjs';
import { 模板, 附条件, 提取灵根 } from '../effects/catalog.mjs';
import { 代价方案, 负面表 } from '../effects/drawbacks.mjs';
import { 词条描述, 代价描述 } from '../effects/wording.mjs';
import { 抽取权重 } from '../effects/profile.mjs';
import { 主动类型, 功法代价项 } from '../combat/arts.mjs';
import { 构造阵法词池 } from './formation.mjs';
import { 修炼词条, 生产辅助项 } from '../effects/practice.mjs';

const 小数项 = new Set(价目.filter(x => ['比例','递减'].includes(x.曲线)).map(x => x.编号));
const 招式 = ['P01','P02','P03','P08','P17','P18','P26','P38','A02吸','A08爆','A06倍'];
const 运转 = ['P01','P02','P03','P04','P05','P07','P08','P09','P10','P11','P12','P13','P14','P15',
  'P16','P17','P18','P19','P20','P21','P22','P23','P24','P25','P29','P30','P31','P35','P36','P37','P38','P41'];
const 运转事件 = ['A02吸','A12','A11','A08爆','A09免','A09控','A07普','A07全','P34防','A06倍','A05化'];
const 偏好 = {
  近身: ['P01','P02','A03血','A05晕','A02吸'], 御物: ['P08','P17','P26','A05缴'],
  咒法: ['A03火','A03霜','A05冻','P03'], 神识: ['A03蚀','A05封','A05惑','P03'],
  幻术: ['A05惑','A05惧','A05狂','A05默'], 辅助: ['A02血','A14','A07普','A02灵'],
  心法: ['P29','P30','P31','P41','A05蓄'], 护体: ['P04','P05','P19','P35','A12','A14'],
  身法: ['P07','P09','P23','P24'], 阵法: ['A11','A03火','A02血','P19','A14'],
};
const 五行偏好 = { 金: 'A03血', 木: 'A03毒', 水: 'A03霜', 火: 'A03火', 土: 'A03压' };

export function 抽取(候选, 权重, 随机) {
  const weights = 候选.map(权重);
  let r = 随机() * weights.reduce((a, b) => a + b, 0);
  return 候选.find((_, i) => (r -= weights[i]) < 0) ?? 候选.at(-1);
}

// 共用装备模板的报价与联动。常驻修正只在本招或运转期间有效。
function 转换(t, 主动) {
  return { ...t, 生成(n) {
    const obj = {};
    t.写入(obj, n);
    let 效果 = obj.触发效果?.[0];
    if (t.触发 === '常驻') {
      const [[修正, 数值]] = Object.entries(obj.效果);
      效果 = { 触发: 主动 ? '出招时' : '运转时', 修正, 数值 };
    } else if (t.触发 === '命中后') 效果 = { 触发: '命中后', 施加状态: t.名称, 层数: n };
    return { 效果, 描述: 词条描述(t, n, '饰品') };
  } };
}

function 特效(编号, 名称, 倾向, 效果, 描述, extra = {}) {
  return { 编号, 名称, 倾向, ...extra, 生成: n => ({ 效果: 效果(n), 描述: 描述(n) }) };
}
const 辅助 = [
  ...[['A02血','恢复气血','续航','气血'], ['A02灵','恢复灵气','续航','灵气'],
    ['A14','获得护盾','防御','护盾'], ['A05蓄','获得蓄力','辅助','蓄力']].map(([id, name, dir, key]) =>
    特效(id, name, dir, n => ({ 触发: '施术时', [name]: n }),
      n => '使目标' + name.slice(0,2) + ' ' + n + (key === '蓄力' ? ' 层' : ' 点') + key + '。',
      { 别名: [key], 提供: key === '蓄力' ? key : name })),
  特效('A07普','弱驱散','辅助', n => ({ 触发: '施术时', 驱散: { 等级: '弱', 状态: '全部', 层数: n } }),
    n => '解除目标每种普通负面状态各 ' + n + ' 层。', { 别名: ['驱散'] }),
  特效('A07强','解除控制','辅助', n => ({ 触发: '施术时', 驱散: { 等级: '强', 状态: '控制', 层数: n } }),
    n => '解除目标最先受到的一种控制，最多 ' + n + ' 层。', { 别名: ['解控'] }),
  特效('A07全','强驱散','辅助', () => ({ 触发: '施术时', 驱散: { 等级: '强', 状态: '全部', 层数: '全部' } }),
    () => '清除目标全部可驱散的负面状态，包括控制。'),
  ...[['P01','增伤','伤害','+'],['P19','减伤','受伤倍率','-'],['P07','加速','遁速','+']].map(([id, name, key, sign]) =>
    特效(id, name, id === 'P01' ? '进攻' : '防御', n => ({ 触发: '施术时',
      施加状态: { 类型: '强化', 参数: key, 数值: sign + n + '%', 层数: 1 } }),
      n => '强化目标一次行动，' + key + sign + n + '%。', { 强弱层数: 1 })),
];
const 蓄力 = 特效('A05蓄','获得蓄力','辅助', n => ({ 触发: '动作后', 施加状态: '蓄力', 层数: n }),
  n => '出招后获得 ' + n + ' 层蓄力。', { 别名: ['蓄力'], 提供: '蓄力' });
const 释放 = 特效('A08蓄','蓄力增伤','进攻', n => ({ 触发: '出招时', 修正: '伤害', 数值: '+' + n + '%×n' }),
  n => '消耗全部蓄力，每层使本招伤害提高 ' + n + '%。', { 需要: '蓄力' });
const 破印 = 特效('A08印','印记增伤','进攻', n => ({ 触发:'命中后', 消耗印记:'全部', 每层增伤:n }),
  n => '命中时消耗目标已有的全部印记，每层使本击伤害提高 ' + n + '%。', { 需要:'印记', 别名:['破印','消耗印记'] });
const 破蓄 = 特效('A07清','清空蓄力','控制', () => ({ 触发:'命中后', 清空状态:'蓄力' }),
  () => '命中后清空目标的蓄力。', { 别名:['破蓄','打断蓄力'] });
const 迷乱 = 特效('P01','削弱伤害','控制', n => ({ 触发: '命中后',
  施加状态: { 类型: '弱化', 参数: '伤害', 数值: '-' + n + '%', 层数: 1 } }),
  n => '命中后，目标下次行动的伤害降低 ' + n + '%。', { 强弱层数: 1 });

const 阵法 = 构造阵法词池(辅助);
const 修炼特效 = [
  ...生产辅助项.map(名称=>特效('P54',名称,'辅助',
    n=>({触发:'运转时',修正:名称,数值:'+'+n+'%'}),
    n=>'运转时'+名称+'强度为 '+n+'%。',{专用:true})),
  ...修炼词条.map(({编号,名称,别名})=>特效(编号,名称,'辅助',
    n=>({触发:'运转时',修正:名称,数值:'+'+n+(编号==='P49'?'':'%')}),
    n=>编号==='P49'?'参悟门槛降低 '+n+' 点。':({P50:'参悟所得熟练度提高 ',P42:'打坐时排毒效率提高 ',P43:'打坐时修炼速度提高 ',P45:'双修时自身修为贡献提高 ',
      P46:'自身双修分配比例修正 +'}[编号]??名称+'提高 ')+n+'%。',{别名,专用:true})),
  特效('P46','双修让利','辅助',n=>({触发:'运转时',修正:'双修分配比例',数值:'-'+n+'%'}),
    n=>'自身双修分配比例修正 −'+n+'%。',{别名:['让利','减少双修分配比例','利他双修'],专用:true}),
];
export function 功法词池(类型, 条件词, 点名=[]) {
  if (类型 === '阵法') return 阵法;
  if (类型 === '辅助') return 辅助;
  const 主动 = 主动类型.includes(类型);
  const list = 模板.filter(t => {
    if (t.编号==='P51') return 类型==='心法' && 点名.includes(t.名称);
    if (t.触发 === '放出后') return false;
    if (!主动) return 运转.includes(t.编号) || 运转事件.includes(t.编号)
      || ['格挡成功后','闪避后','恢复气血后','获得蓄力后'].includes(t.触发);
    if (t.触发 === '命中后') return true;
    if (类型 === '幻术') return false;
    if (类型 === '神识' && ['P02','P26'].includes(t.编号)) return false;
    return 招式.includes(t.编号);
  }).flatMap(t => {
    const base = 转换(t, 主动);
    if (!条件词 || !t.可附条件 || (!主动 && t.触发 === '常驻')) return [base];
    const variant = 附条件(t, 条件词);
    variant.别名 = [条件词, t.名称, ...t.别名 ?? []];
    return [base, 转换(variant, 主动)];
  });
  if (类型 === '心法') list.push(...修炼特效);
  if (主动) list.push(破蓄);
  if (类型 === '幻术') list.push(迷乱);
  else if (主动) list.push(蓄力, 释放, 破印);
  return list;
}

export function 匹配(t, key) {
  return t.名称 === key || t.别名?.includes(key) || t.关键词?.includes(key)
    || (key === '引爆' && t.编号 === 'A08爆');
}

// 人物配招可换另一门承担该效果，生成单门功法时仍直接报告原因。
export class 功法预算不足 extends Error {}

export function 生成特效(术, b, { 正面, 指定代价, 请求负面 }, 倾向, 关联, 随机, 同类组合 = [], { 固定, 无灵根 } = {}) {
  const { 类型, 五行 } = 术;
  const 已用编号 = new Set(同类组合.flat());
  const 主动 = 主动类型.includes(类型);
  // 阵法沿用攻击范围关键词。预算先满足点名效果的最低强度，再决定覆盖人数。
  const wide = 类型 === '阵法' && 正面.includes('攻击范围');
  if (wide) 正面 = 正面.filter(k => k !== '攻击范围');
  const 起价 = t => 报价(b, t.编号, 小数项.has(t.编号) ? 0.01 : 1, t);
  const 根 = 提取灵根(正面);
  const 条件词 = 根 ?? (!无灵根 && !正面.length && 五行 !== '混沌' ? 五行 + '灵根' : undefined);
  // 须点名排毒、打坐等需求。普通心法不随机获得这两种修炼词条。
  const pool = (固定?.组件 ?? 功法词池(类型, 条件词, 正面).filter(t=>!t.专用 || 正面.some(k=>匹配(t,k))))
    .map(t => ({ ...t, 底价: 起价(t) }));
  const 范围 = 类型 === '阵法' ? (固定?.范围 ?? (wide ? 5 : 1 + Math.floor(随机() * 3))) : 1;
  function 换算(t, amount) {
    const x = 兑换(b, t.编号, amount / t.倍率, t);
    return { 数值: x.数值, 实价: x.实价 * t.倍率 };
  }
  const 权重 = t => 抽取权重(t, 倾向, 关联) * (偏好[类型].includes(t.编号) ? 4 : 1)
    * (五行偏好[五行] === t.编号 ? 3 : 1) * (t.附加条件 && !根 ? 0.1 : 1);
  function 组合(debt) {
    let best;
    for (let r = 范围; r >= (固定 ? 范围 : 1); r--) {
      const options = pool.map(t => {
        const 倍率 = t.触发 === '阵法自身' ? 1 : Math.sqrt(r);
        return { ...t, 倍率, 最低: t.底价 * 倍率 };
      });
      const result = 分配(debt, options);
      if (result && (!best || result.未匹配.length < best.未匹配.length)) {
        best = result;
        if (类型 === '阵法') best.字段.基础数值 = { ...术.基础数值, 作用范围:r };
        if (!best.未匹配.length) break;
      }
    }
    return best;
  }
  function 分配(debt, options) {
    const 数量 = 词条容量(b, !!debt).正面;
    const 可用 = b.总额 + (debt?.返还 ?? 0);
    let left = 可用;
    // 成长沿用全部已选组件，重新报价和分配余量，不再抽取词条。
    const list = 固定 ? options : [];
    if (固定) {
      left -= list.reduce((n,t) => n + t.最低, 0);
      if (left < -1e-8 || list.length > 数量) return;
    }
    const 未选 = t => t.编号 !== debt?.编号 && !list.some(x => x.编号 === t.编号 || (t.附加条件 && x.附加条件));
    for (let i = 0; !固定 && i < 数量; i++) {
      const 剩余 = options.filter(未选);
      const keys = 正面.filter(k => !list.some(t => 匹配(t, k)));
      // 尽量留足后续词条的起价。负面功法必须填满额外的正面位置。
      const fits = 剩余.filter(t => {
        const slots = 类型 === '阵法' && !debt && keys.length && !倾向 && keys.every(k=>匹配(t,k)) ? 0 : 数量 - i - 1;
        const others = new Map(剩余.filter(x => x.编号 !== t.编号).map(x => [x.编号, x.最低]));
        const reserve = [...others.values()].sort((a,b) => a-b).slice(0, slots);
        return reserve.length === slots && t.最低 + reserve.reduce((a,b) => a+b,0) <= left + 1e-9;
      });
      const choices = fits.length || debt ? fits : 剩余.filter(t => t.最低 <= left + 1e-9);
      if (!choices.length) return;
      const score = t => keys.filter(k => 匹配(t,k)).length + (根 && t.附加条件 ? 1 : 0);
      const best = Math.max(...choices.map(score));
      // 先保留关键词命中与起价要求，再按同类招式的正面效果去重。层数、代价和灵根条件不算新招。
      let 可选 = choices.filter(t => score(t) === best);
      // 单独点名「闪避」取常驻加值。与「回血」等线索并列时仍可匹配闪避后的联动。
      if (正面.length===1 && keys.length) {
        const 点名=可选.filter(t=>t.名称===keys[0]);
        if (点名.length) 可选=点名;
      }
      if (已用编号.size) {
        const 新效果 = 可选.filter(t => !已用编号.has(t.编号));
        if (新效果.length) 可选 = 新效果;
        else {
          const 新组合 = 可选.filter(t => !同类组合.some(ids =>
            ids.length === list.length + 1 && ids.includes(t.编号) && list.every(x => ids.includes(x.编号))));
          if (新组合.length) 可选 = 新组合;
        }
      }
      const selected = 抽取(可选, 权重, 随机);
      list.push(selected);
      left -= selected.最低;
      if (!debt && 正面.length && !倾向 && 正面.every(k => list.some(t => 匹配(t,k)))) break;
      if (!debt && left < 1e-8) break;
    }
    const 未匹配 = 正面.filter(k => !list.some(t => 匹配(t, k)));
    if (未匹配.includes(根) || 正面.length && 未匹配.length === 正面.length) return;
    // 先保留每个效果的起价，再用余量补足可连续增强的词条。
    const result = list.map(t => 换算(t, t.最低 + Math.max(0, left) / list.length));
    let balance = 可用 - result.reduce((sum, x) => sum + x.实价, 0);
    for (const [i,t] of list.entries()) {
      const x = 换算(t, result[i].实价 + Math.max(0, balance));
      if (x.数值 > result[i].数值) {
        balance -= x.实价 - result[i].实价;
        result[i] = x;
      }
    }
    const 词条 = [], 特殊效果 = [];
    for (const [i,t] of list.entries()) {
      const { 效果, 描述 } = t.生成(result[i].数值);
      特殊效果.push(效果);
      词条.push({ 名称: t.名称, 描述 });
    }
    if (类型 === '阵法' && 特殊效果.some(e=>e.引爆灼烧)) {
      const i = 特殊效果.findIndex(e=>e.引爆灼烧);
      特殊效果.push(...特殊效果.splice(i,1));
      词条.push(...词条.splice(i,1));
    }
    if (debt) {
      const when = 类型 === '阵法' ? '阵法运转期间，所有维持者' : !主动 ? '运转期间，' : debt.编号 === 'P19' ? '施术后至下次行动结束，' : '本招';
      词条.push({ 名称: debt.名称, 类别: '负面', 描述: 代价描述(debt).replace('佩戴期间，', when) });
    }
    return {
      字段: { 特殊效果, ...(list.some(t => t.编号 === 'A08蓄') ? { 消耗蓄力: '全部' } : {}),
        ...(debt && { 代价: { 参数: debt.参数, 数值: debt.代价值 } }) },
      词条, 效果编号: list.map(t => t.编号), 未匹配, 返还: debt?.返还 ?? 0, 已用: 可用 - Math.max(0,balance),
      需外部提供: [...new Set(list.filter(t => t.需要 && !list.some(x => x.提供 === t.需要)).map(t => t.需要))],
    };
  }
  if (固定) {
    const raw = 固定.代价;
    const entry = raw && 负面表.find(t => t.参数 === raw.参数);
    const result = 组合(raw && { ...entry, ...代价返还(b, entry.编号, raw.数值) });
    if (!result) throw new 功法预算不足('当前境界或品质不足以保留全部技能效果');
    return result;
  }
  if (请求负面 || (!正面.length && !wide && 随机() >= 0.9)) {
    const 合法 = 功法代价项(类型);
    if (指定代价 && !合法.includes(指定代价.参数)) throw new Error('此功法不适用该负面');
    for (const x of 代价方案(b, '饰品', 指定代价, [], 随机)) {
      if (!合法.includes(x.参数)) continue;
      const plan = 组合(x);
      if (plan) return plan;
    }
    if (请求负面) throw new 功法预算不足('负面代价与功法冲突，或不足以生成额外词条');
  }
  const plan = 组合();
  if (!plan) throw new 功法预算不足('功法类型不支持该效果或效果预算不足');
  return plan;
}
