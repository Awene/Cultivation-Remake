import { 战斗词池 } from '../consumables/catalog.mjs';
import { 校验叙述, 延时表 } from '../consumables/story.mjs';
import { 校验修炼丹药 } from '../consumables/pills.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 技艺基数, 技艺换算, 境界分 } from '../growth/scales.mjs';

// 实战与托管共用符箓的命中基数。物品本身提供境界，施用者最多补两点。
export function 符箓攻方(v, L, item) {
  const 熟练 = 技艺换算(v.L, v.技艺.咒法).判定分 - 境界分(v.L);
  return { ...v, L, 技艺:{ 咒法:技艺基数(L) }, 常驻:[],
    修正源:战斗单效(item) ? [{ 效果:{ 命中:Math.min(2,Math.max(0,Math.floor(熟练 / 4))) } }] : [] };
}

// 单效物品由效果本身区分。早期样例用字符串修正和附加状态，仍沿用旧结算。
const 正数 = n => Number.isSafeInteger(n) && n > 0;
const 模式 = 战斗词池.map(t => t.生成(1));
const 状态名 = new Set(模式.map(e => e.施加状态?.名称).filter(Boolean));
const 参数名 = new Map(模式.flatMap(e => e.施加状态?.参数 ? [[e.施加状态.参数,e.施加状态.数值[0]]] : []));
const 立即 = ['直接伤害','恢复气血','恢复灵气','获得护盾','获得蓄力','修复结构'];

// 突破丹药也走共享库存。专用主效只在突破时读取，战斗不能将其当成普通药品用掉。
const 突破主效 = e => e && ['突破强度','突破门槛','突破辅助'].some(k => Object.hasOwn(e,k));
export function 是突破丹药(item) {
  return item?.类型 === '消耗品' && item.形式 === '丹药' && !!突破主效(item.效果);
}

export function 战斗单效(item) {
  if (item?.类型 !== '消耗品' || !item.效果) return;
  const e = item.效果;
  if (e.施加状态?.名称==='叙述') return;
  if (e.施加状态 || e.直接伤害 != null || e.获得护盾 != null || e.获得蓄力 != null
      || 立即.some(k => typeof e[k] === 'number') || item.副作用
      || (e.驱散 && Object.keys(e).length === 1 && item.大境界)) return e;
}

export function 校验单效(item) {
  const ref=item.效果?.施加状态;
  if (ref?.名称==='叙述') return 校验叙述(item);
  if (item.形式==='蛊虫'&&!['中毒','蚀灵','禁疗'].includes(ref?.名称)) throw Error('蛊虫主效无效');
  if (item.效果 && ['增加修为','降低天谴','洗髓'].some(k=>Object.hasOwn(item.效果,k))) return 校验修炼丹药(item);
  if (item.效果 && ['减少丹毒','降低丹毒','排毒','丹毒','排毒效率'].some(k=>Object.hasOwn(item.效果,k))) throw Error('丹药不能直接排除丹毒');
  if (突破主效(item.效果)) {
    const { 突破强度, 突破门槛, 突破辅助 } = item.效果;
    const 目标 = item.大境界;
    if (!是突破丹药(item) || Object.keys(item.效果).length !== 1 || item.副作用 != null || item.消耗 != null
        || 大境界.indexOf(目标)<1 || !(
          正数(突破强度) || (目标==='筑基' && 突破门槛===目标)
          || (正数(突破辅助) && (['筑基','金丹'].includes(目标)
            || 目标==='元婴' && 突破辅助<=5 || 目标==='化神' && 突破辅助<=40))))
      throw new Error('突破丹药须匹配目标境界且只有一种主效，限门槛、强度加成或突破辅助');
    return;
  }
  const e = 战斗单效(item);
  if (!e) {
    if (item.副作用) throw new Error('副作用必须配合一个战斗主效');
    if (item.形式==='丹药' && Object.values(item.效果 ?? {}).some(v=>typeof v==='number')) throw Error('未知的丹药主效');
    return;
  }
  const [key] = Object.keys(e);
  if (Object.keys(e).length !== 1) throw new Error('战斗消耗品只允许一个主效');
  const v = e[key];
  if (立即.includes(key)) {
    if (!正数(v)) throw new Error('消耗品效果应为正整数');
  } else if (key === '施加状态') {
    if (!正数(v?.层数)) throw new Error('状态层数应为正整数');
    if (v.类型 === '强化') {
      if (Object.keys(v).length !== 4 || !参数名.has(v.参数) || typeof v.数值 !== 'string'
        || !/^[+-]\d+(?:\.\d+)?%$/.test(v.数值) || v.数值[0] !== 参数名.get(v.参数) || v.层数 !== 1)
        throw new Error('无效的物品强化');
    } else if (!状态名.has(v.名称) || Object.keys(v).length !== 2 &&
        !(v.名称==='中毒' && Object.keys(v).length===3 && Object.values(延时表).includes(v.延时)))
      throw new Error('未收录的物品状态或无效延时');
  } else if (key === '驱散') {
    if (!模式.some(x => x.驱散 && x.驱散.等级 === v?.等级 && x.驱散.状态 === v.状态
        && (x.驱散.层数 === '全部' ? v.层数 === '全部' : 正数(v.层数)))) throw new Error('无效的物品驱散');
  } else throw new Error('未知的物品主效');
  const side = item.副作用;
  if (side !== undefined && (!['中毒','流血','灼烧','蚀灵'].includes(side?.名称) || !正数(side.层数)
      || Object.keys(side).length !== 2)) throw new Error('无效的使用者副作用');
}

export function 对敌效果(e) {
  return !!(e.直接伤害 || (e.施加状态?.名称 && e.施加状态.名称 !== '霸体'));
}
