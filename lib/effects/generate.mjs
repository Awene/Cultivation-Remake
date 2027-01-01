import { 炉炼预算率 } from '../crafting/furnace.mjs';
import { 代价返还, 预算, 报价, 兑换, 分配, 价目, 词条容量 } from '../balance/prices.mjs';
import { 负面表, 分离代价, 代价方案, 可搭配, 出招收益 } from './drawbacks.mjs';
import { 灵根词, 校验触发效果 } from '../combat/triggers.mjs';
import { 模板, 方向, 类型表, 查询效果, 附条件, 提取灵根, 规范词, 适用装备 } from './catalog.mjs';
import { 读取联动, 抽取权重 } from './profile.mjs';
import { 词条描述, 代价描述 } from './wording.mjs';

const 比例项 = new Set(价目.filter(x => ['比例', '递减'].includes(x.曲线)).map(x => x.编号));
const 起价 = (b, x) => 报价(b, x.编号, 比例项.has(x.编号) ? 0.01 : 1, x);
const 够用 = (总额, 最低) => 总额 >= 最低 * (1 - 1e-13);

function 限定字段(obj, allowed) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('请传入关键词数组');
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) throw new Error('不接受字段「' + k + '」，效果强度由程序计算');
  }
}

const 词表 = new Set(模板.flatMap(t => t.关键词 ?? []));
const 点名 = key => 模板.find(t => t.名称 === key || t.别名?.includes(key));

function 解析(input) {
  if (!Array.isArray(input) || !input.length || !input.every(k => typeof k === 'string' && k.trim()))
    throw new Error('请只提交非空的文字关键词，数值由程序计算');
  const { 请求负面, 指定代价, 正面: keys } = 分离代价(input.map(规范词));
  const 根 = 提取灵根(keys);
  if (根 && keys.includes('低血')) throw new Error('低血与灵根条件请选择一个');
  const 条件词 = 根 ?? (keys.includes('低血') ? '低血' : undefined);
  const 指定 = [], 线索 = new Set();
  for (const key of keys) {
    const t = 点名(key);
    if (key === 条件词 || 词表.has(key) && (!t || key === '闪避' && keys.length > 1)) 线索.add(key);
    else if (t) {
      if (指定.includes(t)) throw new Error('同类效果不能重复购买');
      指定.push(t);
    } else throw new Error('未识别关键词「' + key + '」，请查询效果，省略所有数值');
  }
  return { 指定, 线索, 请求负面, 指定代价, 条件词 };
}

// 省略部位时先排除与点名词条冲突的类型，避免随机抽到无法承载该效果的部位。
export function 可用装备类型(关键词, 能进攻) {
  if (关键词 === undefined) return 类型表;
  const { 指定, 指定代价, 线索, 条件词 } = 解析(关键词);
  return 类型表.filter(类型 => {
    if (指定代价?.使用时 && (类型 !== '武器' || 能进攻 === false)) return false;
    if (指定.some(t => !适用装备(t, 类型, 能进攻))) return false;
    if (指定.length || !线索.size) return true;
    return 模板.some(t => 适用装备(t, 类型, 能进攻) && (!条件词 || t.可附条件)
      && (t.关键词?.some(k => 线索.has(k)) || 线索.size === 1 && 条件词));
  });
}

// 先满足各自起价，按剩余条数均分，再将阶梯取整余量交给能使用它的词条。
function 试算(b, list, debt) {
  const entries = list.map(t => ({ 编号: t.编号, 限制: t.限制, 强弱层数: t.强弱层数, 投入: 起价(b, t) }));
  const ordered = [...entries].sort((a, d) => d.投入 - a.投入);
  let left = b.总额;
  for (const [i, x] of ordered.entries()) {
    x.投入 = Math.max(x.投入, left / (entries.length - i));
    left -= x.投入;
  }
  for (const x of entries) x.投入 = 兑换(b, x.编号, x.投入, x).实价;
  for (const x of entries) {
    const available = b.总额 - entries.reduce((sum, y) => sum + (y === x ? 0 : y.投入), 0);
    if (available > x.投入) x.投入 = 兑换(b, x.编号, available, x).实价;
  }
  if (debt) entries.push({ 编号: debt.编号, 代价值: debt.代价值 });
  return 分配(b, entries);
}

function 随机数(random) {
  const r = random();
  if (!(r >= 0 && r < 1)) throw new Error('随机源应返回 [0, 1) 之间的数');
  return r;
}

function 抽取(pool, weight, random) {
  if (pool.length === 1) return pool[0];
  const weights = pool.map(weight);
  let roll = 随机数(random) * weights.reduce((a, b) => a + b, 0);
  return pool.find((_, i) => (roll -= weights[i]) < 0) ?? pool.at(-1);
}

// 关键词描述同一件装备。一个词可匹配触发或操作，只有能增加覆盖的词条才占第二格。
function 组合候选({ 指定, 线索, 条件词 }, pool, b, 上限, 权重, random) {
  if (指定.length > 上限) throw new Error(b.品质 + '品最多容纳 ' + 上限 + ' 条效果');
  if (new Set(指定.map(t => t.编号)).size < 指定.length) throw new Error('同类效果不能重复购买');
  for (const t of 指定) if (!pool.includes(t)) throw new Error('当前部位不适用' + t.名称);
  const 相关 = t => (t.关键词 ?? []).filter(k => 线索.has(k));
  const 覆盖 = list => new Set(list.flatMap(相关));
  const choices = [];
  function add(list) {
    if (!list.length || list.length > 上限) return;
    const 条件项 = 条件词 && list.find(t => t.可附条件);
    if (条件词 && !条件项) return;
    const cost = list.reduce((v, t) => v + 起价(b, t === 条件项 ? 附条件(t, 条件词) : t), 0);
    if (!够用(b.总额, cost)) return;
    const hits = 覆盖(list);
    if (list.length > 1 && list.some(t => !指定.includes(t)
      && 覆盖(list.filter(x => x !== t)).size === hits.size)) return;
    choices.push({ list, hits, 条件项 });
  }
  add(指定);
  if (线索.size && 指定.length < 上限) {
    const optional = pool.filter(t => !指定.some(x => x.编号 === t.编号)
      && (相关(t).length || (条件词 && 线索.size === 1 && t.可附条件)));
    function extend(current, start) {
      for (let i = start; i < optional.length; i++) {
        if (current.some(t => t.编号 === optional[i].编号)) continue;
        const next = [...current, optional[i]];
        add(next);
        if (next.length < 上限 && next.length - 指定.length < 线索.size) extend(next, i + 1);
      }
    }
    extend(指定, 0);
  }
  if (!choices.length) return;
  const best = Math.max(...choices.map(c => c.hits.size));
  // 三个词允许命中其中两个。能覆盖更多词的组合更常见，避免无关操作挤占第二格。
  const viable = choices.filter(c => c.hits.size >= Math.min(best, Math.max(2, best - 1))
    && c.list.every(t => 指定.includes(t) || best < 2 || 相关(t).length >= 2));
  const picked = 抽取(viable.length ? viable : choices.filter(c => c.hits.size === best),
    c => 4 ** c.hits.size * c.list.reduce((w, t) => w * 权重(t), 1), random);
  return picked;
}

// 正面最多三条，先传播本件能自行启动的联动，再列出外部前提。
function 外部需求(list) {
  const 提供 = new Set();
  for (let i = 0; i < list.length; i++) for (const t of list)
    if (t.提供 && (!t.需要 || 提供.has(t.需要))) 提供.add(t.提供);
  const missing = list.filter(t => t.需要 && !提供.has(t.需要));
  const inputs = missing.filter(t => !missing.some(x => x.提供 === t.需要));
  const needs = ts => [...new Set(ts.map(t => t.需要))];
  if (!inputs.length && missing.length) return [needs(missing.filter(t => missing.some(x => x.提供 === t.需要))).join('或')];
  return needs(inputs);
}

// 装备生成器的内部步骤。旧调用方仍可单独试算词条。
export function 创建装备效果工具(环境) {
  const { 类型, 境界, 品质, 额外百分比 = 0, 随机 = Math.random } = 环境;
  if (!类型表.includes(类型)) throw new Error('未知装备类型');
  const b = { ...预算({ 境界, 品质, 额外百分比 }), 额外百分比 };
  // 仅点名场景时加入对应模板，保留普通装备的随机词池和权重。
  const pool = 模板.filter(x => !x.专用 && 适用装备(x, 类型, 环境.能进攻));
  // 同一规格的起价不随返还额变化，按模板缓存，避免每个空位重复反查。
  const prices = new Map(pool.map(t => [t, 起价(b, t)]));
  const sorted = [...pool].sort((a, d) => prices.get(a) - prices.get(d));

  function 生成装备效果(请求 = {}) {
    限定字段(请求, ['关键词', '效果', '核心效果', '倾向', '适配对象']);
    const { 关键词, 效果, 核心效果, 倾向, 适配对象 } = 请求;
    if (关键词 !== undefined && 效果 !== undefined) throw new Error('只需填写关键词');
    const 精确 = 关键词 !== undefined || 效果 !== undefined;
    if (精确 && (核心效果 !== undefined || 效果 !== undefined && 倾向 !== undefined))
      throw new Error('精确生成请使用关键词，可选倾向、适配对象');
    if (倾向 !== undefined && !方向.includes(倾向)) throw new Error('可选倾向为' + 方向.join('、'));
    const 关联 = 读取联动(适配对象, 环境);
    const 权重 = t => 抽取权重(t, 倾向, 关联) * (环境.词条偏好?.(t.编号, t) ?? 1);
    const 定向 = 核心效果 !== undefined || 倾向 !== undefined;
    const 意图 = 精确 ? 解析(关键词 !== undefined ? 关键词 : 效果)
      : 核心效果 !== undefined ? 解析([核心效果]) : undefined;
    const 允许随机代价 = !精确 && !意图?.请求负面 && 随机数(随机) >= 0.9;

    function 生成一件(debt) {
      const 上限 = 词条容量(b, !!debt).正面;
      const 资金 = { ...b, 总额: Number((b.总额 + (debt?.返还 ?? 0)).toPrecision(14)) };
      // 商店和掉落可自然出现修炼词条。人物初始配装保留原来的战斗取向。
      const 随机修炼=!环境.穿戴者 && !适配对象 && !意图 && (!倾向 || 倾向==='辅助');
      const 可选 = pool.filter(t => (!t.修炼 || 随机修炼 || 意图?.指定.includes(t)) && 可搭配(t, debt));
      for (const t of 意图?.指定 ?? []) {
        if (t.专用 && 适用装备(t, 类型, 环境.能进攻) && 可搭配(t, debt)) {
          可选.push(t);
          prices.set(t, 起价(b,t));
        }
      }
      const plan = 意图 && (意图.指定.length || 意图.线索.size)
        ? 组合候选(意图, 可选, 资金, 精确 ? 上限 : 1, 权重, 随机)
        : { list: [], hits: new Set() };
      if (!plan) return;
      const { hits, 条件项 } = plan;
      const list = [...plan.list]; // 补位和排序只影响当前方案，保留点名项供其他代价方案试算。
      const 限定起价 = 条件项 && 起价(b, 附条件(条件项, 意图.条件词));
      const 最低 = t => t === 条件项 ? 限定起价 : prices.get(t);
      // 代价装备必须兑现额外正面位。保留后续空位的最低预算，避免抽中昂贵效果后无法补足。
      while ((!精确 || 倾向 || debt) && list.length < 上限) {
        const required = list.reduce((sum, t) => sum + 最低(t), 0);
        const used = new Set(list.map(t => t.编号));
        const available = 可选.filter(t => !used.has(t.编号));
        const cheap = debt ? sorted.filter(t => !used.has(t.编号) && 可搭配(t, debt)) : [];
        const options = available.filter(t => {
          let cost = required + 最低(t);
          if (!够用(资金.总额, cost)) return false;
          if (!debt) return true;
          const needsAttack = debt.使用时 && !list.some(出招收益) && !出招收益(t);
          const slots = 上限 - list.length - 1;
          if (!slots) return !needsAttack;
          const seen = new Set([t.编号]);
          for (let i = 0; i < slots; i++) {
            const other = cheap.find(x => !seen.has(x.编号) && (i > 0 || !needsAttack || 出招收益(x)));
            if (!other) return false;
            cost += 最低(other);
            seen.add(other.编号);
          }
          return 够用(资金.总额, cost);
        });
        if (!options.length) break;
        list.push(抽取(options, 权重, 随机));
      }
      if (!list.length || (debt && list.length !== 上限) || (debt?.使用时 && !list.some(出招收益))) return;
      list.sort((a, d) => 模板.indexOf(a) - 模板.indexOf(d));
      const eligible = list.filter(t => t.可附条件 && (t.触发 !== '常驻' && t.编号 !== 'A02吸' || !精确 || debt));
      // 一件装备最多附加一次限制。低血保留原有区间，灵根取成品的主五行。
      let 条件词 = 意图?.条件词;
      if (!条件词 && eligible.length) {
        const roll = 随机数(随机);
        if (roll >= 0.9) 条件词 = '低血';
        else if (roll >= 0.8 && 环境.五行 && 环境.五行 !== '混沌') 条件词 = 环境.五行 + '灵根';
      }
      if (条件词) {
        const extra = 条件项 ?? 抽取(eligible, () => 1, 随机);
        list[list.indexOf(extra)] = 附条件(extra, 条件词);
      }
      const bill = 试算(资金, list, debt);
      if (bill.正面.some(x => !x.可用)) return;
      const 装备 = {};
      list.forEach((t, i) => t.写入(装备, bill.正面[i].数值));
      校验触发效果(装备.触发效果);
      const 词条 = list.map((t, i) => ({ 名称: t.名称, 触发: t.触发,
        ...(t.附加条件 && { 条件: t.附加条件 }), 效果: t.编号==='P51'?t.名称+装备.效果[t.名称]:bill.正面[i].文本,
        描述: 词条描述(t, bill.正面[i].数值, 类型) }));
      if (debt) {
        装备.代价 = { 参数: debt.参数, 数值: debt.代价值 };
        词条.push({ 名称: debt.名称, 类别: '负面', 触发: debt.使用时 ? '本件出招' : '佩戴',
          效果: debt.文本, 描述: 代价描述(debt) });
      }
      return {
        模式: 精确 ? '精确' : 定向 ? '定向' : '随机',
        ...(精确 && 意图.线索.size ? { 未匹配: [...意图.线索].filter(k => k !== 意图.条件词 && !hits.has(k)) } : {}),
        词条, 需外部提供: 外部需求(list), 装备,
        预算: { 基础: b.总额, 返还: debt?.返还 ?? 0, 总额: bill.可用预算, 已用: bill.已用, 剩余: bill.剩余 },
      };
    }

    if (意图?.请求负面 || 允许随机代价) {
      for (const debt of 代价方案(b, 类型, 意图?.指定代价, 意图?.指定 ?? [], () => 随机数(随机))) {
        if (debt.使用时 && 环境.能进攻 === false) continue;
        const result = 生成一件(debt);
        if (result) return result;
      }
      if (意图?.请求负面) throw new Error('预算不足或代价与用途不匹配，无法生成指定的负面装备');
    }
    const result = 生成一件();
    if (!result) throw new Error('当前预算不足或没有兼容的效果，请调整关键词');
    return result;
  }
  return { 查询效果, 生成装备效果 };
}

// 旧存档只有已写入的效果。两次样本中随强度变化的值才是可重算字段，条件和触发必须完全一致。
function 同模板(x,a,b) {
  // 附条件的两份样本会共用同一个条件对象。读档后的对象必须逐字段比较。
  if (a===b && (a===null || typeof a!=='object')) return x===a;
  if (typeof a==='number') return Number.isFinite(x);
  if (typeof a==='string') return typeof x==='string' && x.replace(/\d+(?:\.\d+)?/g,'#')===a.replace(/\d+/g,'#');
  return x && typeof x==='object' && Array.isArray(x)===Array.isArray(a) && Object.keys(x).length===Object.keys(a).length
    && Object.keys(a).every(k=>同模板(x[k],a[k],b[k]));
}
const 样本=模板.flatMap(t=>t.可附条件?[t,...['低血',...灵根词].map(k=>附条件(t,k))]:[t]).map(t=>{
  const a={},b={};
  t.写入(a,1);
  t.写入(b,2);
  return {t,a,b};
});
export function 原装词条(物){
  const {附加状态=[],...修正}=物.效果??{};
  const 项=[
    ...Object.entries(修正).map(([k,v])=>({效果:{[k]:v}})),
    ...附加状态.map(x=>({效果:{附加状态:[x]}})),
    ...(物.触发效果??[]).map(x=>({触发效果:[x]})),
  ];
  return 项.map(x=>{
    const t=样本.find(s=>同模板(x,s.a,s.b))?.t;
    if(!t) throw Error('含无法重算的特殊词条，请保留原有效果');
    return t;
  });
}

export function 重算原装效果(物,list){
  const 额外百分比=炉炼预算率(物.制造加成,物.灵炉加成);
  const b={...预算({境界:物.大境界,品质:物.品质,额外百分比}),额外百分比};
  const debt=物.代价 && 代价返还(b,负面表.find(t=>t.参数===物.代价.参数)?.编号,物.代价.数值);
  const bill=试算({...b,总额:b.总额+(debt?.返还??0)},list,debt);
  if(bill.正面.some(x=>!x.可用)) throw Error('预算不足以保留原有词条');
  delete 物.效果;
  delete 物.触发效果;
  list.forEach((t,i)=>t.写入(物,bill.正面[i].数值));
}
