import { 炉炼预算率 } from '../crafting/furnace.mjs';
import { 大境界, 品质系数, 预算, 报价, 生成代价 } from '../balance/prices.mjs';
import { 主动类型, 高消耗档位, 功法定价, 功法标尺, 校验功法 } from '../combat/arts.mjs';
import { 读取消耗 } from '../combat/rules.mjs';
import { 生成功法, 费用词, 校验功法关键词 } from '../arts/generate.mjs';
import { 功法词池, 生成特效, 匹配, 功法预算不足 } from '../arts/effects.mjs';
import { 分离代价, 负面表 } from '../effects/drawbacks.mjs';

export const 品质表 = Object.keys(品质系数);
export const 槽数 = Q => Q >= 3 ? 2 : 1;
const 广域 = ['范围','攻击范围','群体'];
const 攻击 = ['近身','咒法','神识','御物'];
const 被动 = ['心法','身法','护体'];
const 单一 = [...被动,'阵法'];
const 总和 = a => a.reduce((s,x)=>s+x,0);
const 词池 = new Map();
function 候选词(类型) {
  if (!词池.has(类型)) 词池.set(类型,功法词池(类型));
  return 词池.get(类型);
}

// 比对组件生成的两个样本，只有随强度变化的字段允许不同。区分同编号的不同触发与目标。
function 同组件(a,b,x) {
  if (a === b) return a === x;
  // 增伤与蓄力增伤都修正“伤害”，还要保留正负号、百分比和 ×n。
  if (typeof a === 'string') {
    const 形式 = s=>s.replace(/\d+(?:\.\d+)?/g,'#');
    return typeof x==='string' && 形式(a)===形式(x);
  }
  if (typeof a !== 'object' || !a) return typeof a === typeof x;
  return x && typeof x === 'object' && Object.keys(a).length === Object.keys(x).length
    && Object.keys(a).every(k => 同组件(a[k],b[k],x[k]));
}

function 费用档(术) {
  if (!主动类型.includes(术.类型)) return { 倍率:1 };
  const cost = 读取消耗(术);
  if (!cost?.数量) return { 倍率:0.7, 费用:'无消耗' };
  if (cost.资源 === '寿命') return { 倍率:2, 费用:'燃寿' };
  const 费用 = '消耗' + cost.资源;
  const 普通 = 读取消耗(功法定价(术.类型,术.大境界,[费用])).数量;
  const 倍率 = 高消耗档位.find(n => Math.ceil(普通 * n ** 2) === cost.数量) ?? 1;
  return { 倍率, 费用 };
}

// 初次学习时只提取一种结构。以后始终按同一份分配重算，避免反复取整改变配比。
export function 记录技能(术, 占比) {
  const { 类型, 基础数值 = {} } = 术;
  const pool = 候选词(类型);
  const 组件 = (术.特殊效果 ?? []).map(e => {
    if (e.条件?.灵根) throw new Error(术.名称+'需要'+e.条件.灵根+'灵根，灵兽无法满足');
    const 样本 = e.触发==='命中后' && typeof e.施加状态==='string' && e.层数===undefined
      ? {...e,层数:1} : e;
    const t = pool.find(t=>同组件(t.生成(1).效果,t.生成(2).效果,样本));
    if (!t) throw new Error(术.名称 + '包含无法用于随行单位的效果或条件');
    return t.名称;
  });
  const { 倍率, 费用 } = 费用档(术);
  const max = 功法标尺(术,倍率);
  const keys = Object.keys(max).filter(k=>基础数值[k]>0);
  const used = 总和(keys.map(k=>基础数值[k]/max[k]));
  // 旧生成器按 50% 或 75% 均分给一到两项。手写分配从已有数值反推。
  const 均分 = 占比 ?? (组件.length ? [0.5,0.75].find(r =>
    keys.every(k=>Math.floor(max[k]*r/keys.length)===基础数值[k])) : undefined);
  const 分配 = Object.fromEntries(keys.map(k=>[k, 均分!==undefined
    ? 均分/keys.length : (组件.length ? Math.min(used,0.75) : 1)*(基础数值[k]/max[k])/used]));
  const 模板 = { 类型, 分配, 组件, 倍率, ...(费用 && {费用}) };
  if (术.代价) {
    const b=预算({境界:术.大境界,品质:术.品质,额外百分比:(倍率-1)*100});
    const id=负面表.find(x=>x.参数===术.代价.参数).编号;
    模板.代价占比=报价(b,id,术.代价.数值)/(b.总额*(1-总和(Object.values(分配))));
  }
  return 模板;
}

export function 重算技能(原术, 模板, L, Q) {
  const { 类型, 分配, 组件, 费用, 倍率 } = 模板;
  const 术 = { 名称:原术.名称, 描述:原术.描述, 类型, 五行:原术.五行, 大境界:大境界[L], 品质:品质表[Q] };
  if (费用) {
    const 高档 = 高消耗档位.indexOf(倍率);
    const 高耗 = 高档 >= 0 && 费用!=='燃寿';
    const price = 功法定价(类型,术.大境界,高耗 ? [费用,'高消耗'] : [费用],()=>高档/高消耗档位.length);
    if (price.消耗) 术.消耗 = price.消耗;
  }
  const 标尺 = 功法标尺(术,倍率);
  if (Object.keys(标尺).length) {
    术.基础数值 = Object.fromEntries(Object.entries(标尺).map(([k,n]) =>
      [k, Math.floor(n*(分配[k] ?? 0)+1e-9)]));
    if (!术.基础数值.攻击范围) delete 术.基础数值.攻击范围;
    if (类型==='阵法') 术.基础数值.作用范围 = 原术.基础数值.作用范围 ?? 1;
  }
  if (组件.length) {
    const b = 预算({境界:术.大境界,品质:术.品质,额外百分比:(倍率-1)*100+倍率*炉炼预算率(模板.制造加成,模板.灵炉加成)});
    b.总额 *= Math.max(0,1-总和(Object.values(分配)));
    const pool = 候选词(类型);
    let 代价 = 原术.代价;
    if (代价 && 模板.代价占比) {
      const id=负面表.find(x=>x.参数===代价.参数).编号;
      const debt=生成代价(b,id,b.总额*模板.代价占比);
      if (!debt) throw new 功法预算不足('技能代价不足以计入预算');
      代价={参数:代价.参数,数值:debt.代价值};
    }
    const 固定 = {
      组件:组件.map(name=>{
        const t = pool.find(x=>x.名称===name);
        if (!t) throw new Error('缺少效果组件 '+name);
        return t;
      }),
      代价, 范围:术.基础数值?.作用范围,
    };
    const {字段} = 生成特效(术,b,{正面:[]},undefined,undefined,undefined,[],{固定});
    Object.assign(术,字段);
    if (原术.消耗蓄力 !== undefined) 术.消耗蓄力 = 原术.消耗蓄力;
  }
  return 校验功法(术,undefined,{随行技能:true});
}

export function 学习技能(原术,L,Q,其他) {
  if (!原术) throw new Error('没有找到要学习的功法');
  校验功法(原术,undefined,{随行技能:true});
  if (大境界.indexOf(原术.大境界)>L) throw new Error('无法学习越阶功法');
  if (单一.includes(原术.类型) && 其他.some(x=>x.类型===原术.类型))
    throw new Error('已有同类运转功法或阵法，请替换对应槽位');
  const 模板 = 记录技能(原术);
  return { 模板, 功法:重算技能(原术,模板,L,Q) };
}

const 技能类型 = k => k === '炼体' ? '近身' : k === '御物' ? '咒法' : k;
function 计划(t, 关键词, 其他) {
  const {正面} = 分离代价(关键词.filter(k=>!费用词.includes(k) && k!=='简朴'));
  const 种类 = [...new Set([...t.技艺.map(技能类型),'近身','咒法','辅助','神识','幻术','阵法',...被动])];
  const keys = 正面.filter(x=>!广域.includes(x));
  const 候选 = 种类.filter(x => !单一.includes(x) || !其他.some(o=>o.类型===x))
    .filter(x => !广域.some(k=>正面.includes(k)) || 攻击.includes(x) || x==='阵法')
    .filter(x => !关键词.some(k=>费用词.includes(k)) || 主动类型.includes(x))
    .filter(x => !关键词.includes('简朴') || !['幻术','辅助'].includes(x));
  const score = kind => {
    const pool = 候选词(kind);
    const 匹配数 = keys.filter(k=>pool.some(t=>匹配(t,k))).length;
    return 匹配数*100 + (t.技艺.map(技能类型).includes(kind)?5:0)
      - (其他.some(x=>x.类型===kind)?8:0) - (kind==='阵法' && t.技艺[0]!=='阵法'?2:0);
  };
  return 候选.sort((a,b)=>score(b)-score(a));
}

// 生成和改装只接受语义关键词。用本体攻击时不生成依赖外置武器的御物招式。
export function 新技能(t, L, Q, 序号, 输入, 其他, 随机) {
  const keys = 校验功法关键词(输入);
  if (keys.some(k=>k.endsWith('灵根'))) throw new Error('灵兽和傀儡没有灵根条件');
  if (t.类别==='傀儡' && keys.some(x=>['燃寿','消耗气血'].includes(x))) throw new Error('傀儡技能只能耗灵气或无消耗');
  const 期望 = keys.length ? keys : 序号===1 && t.关键词 ? [t.关键词] : [];
  const 同类组合 = 其他.map(术=>记录技能(术).组件.map(n=>候选词(术.类型).find(x=>x.名称===n).编号));
  let error;
  for (const list of keys.length || !期望.length ? [期望] : [期望,[]]) {
    const wide = list.some(k=>广域.includes(k));
    for (const 类型 of 计划(t,list,其他)) {
      const 关键词 = list.filter(k=>!广域.includes(k));
      if (wide && 类型==='阵法') 关键词.push('攻击范围');
      let r;
      try {
        r = 生成功法({L,Q,类型,五行:t.五行,关键词},
          { 随机,无灵根:true,同类组合 });
      } catch (e) {
        if (!(e instanceof 功法预算不足) && !/没有匹配|不兼容|不适用/.test(e.message)) throw e;
        error ??= e;
        continue;
      }
      const 功法 = r.功法;
      const 占比 = ['幻术','辅助'].includes(类型)?0:关键词.includes('简朴')?0.75:0.5;
      const 模板 = 记录技能(功法,占比);
      if (wide && 攻击.includes(类型)) {
        const cap = 功法标尺(功法,r.预算.倍率);
        模板.分配 = cap.伤害*占比/2 >= 1 ? {伤害:占比/2,攻击范围:占比/2} : {攻击范围:占比};
        if (cap.攻击范围*模板.分配.攻击范围<1) continue;
        return { 模板, 功法:重算技能(功法,模板,L,Q), 未匹配:r.未匹配 };
      }
      return { 模板, 功法, 未匹配:r.未匹配 };
    }
  }
  throw error ?? new Error('没有符合条件的可用技能');
}
