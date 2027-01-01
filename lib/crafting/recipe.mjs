import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 进化伙伴 } from '../companions/generate.mjs';
import { 重算技能 } from '../companions/skills.mjs';
import { 重算原装效果, 原装词条 } from '../effects/generate.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import { 重算消耗品 } from '../consumables/generate.mjs';
import { 成品精华, 生成生产工具 } from './production.mjs';
import { 灵炉加成, 炉炼升品 } from './furnace.mjs';
import { 取样 } from './names.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 生产估值 } from '../economy/value.mjs';

// 研读、查方和复刻均从同一份已登记的配方读取，不重新生成产物。
export function 配方详情(save,id){
  const x=Object.hasOwn(save.配方库??{},id)&&save.配方库[id];
  if(!x) throw Error('找不到配方');
  const 产物=x.傀儡?{名称:x.傀儡.名称,...x.傀儡.单位}:物品定义(save.物品库,x.产物ID);
  return {配方ID:id,来源:x.来源,名称:x.名称,技艺:x.技艺,形式:x.形式,材料:x.材料,产物,
    ...(x.定制&&{定制:x.定制}),...(x.灵炉原品&&{灵炉原品:x.灵炉原品}),
    用料:x.材料.map(k=>save.物品库[k]?.名称??k),
    ...(x.傀儡?{战斗技能:Object.values(x.傀儡.功法库).map(t=>({名称:t.名称,效果:t.特殊效果}))}:{产物ID:x.产物ID})};
}

export function 生产参考价(save,详情){
  try {return 生产估值(save.物品库,详情)}
  catch(e){return {未估价:e.message}}
}

// 同一普通配方可以用不同炉具。派生物只用于本次入库，不回写原方、原库存或原功法。
export function 炉炼成品(原方){
  const {物品,傀儡}=structuredClone(原方);
  const 物=物品??傀儡.单位;
  const 品质=炉炼升品(物.品质),L=大境界.indexOf(物.大境界),Q=Object.keys(品质系数).indexOf(品质);
  if(傀儡){
    // 沿用伙伴升品流程补齐地品第二槽。临时库只含此方，随机源不依赖现有库存。
    const {名称,功法库}=傀儡;
    const 存档={功法库,无主傀儡:{[名称]:物}};
    const {单位}=进化伙伴({目标:名称,Q},{存档,随机:取样([名称,物.五行精华,品质]),目标类别:'傀儡'});
    const 工艺=物.成长.技能[0]?.制造加成;
    单位.技能.forEach((id,i)=>{
      const 模板=单位.成长.技能[i];
      模板.灵炉加成=灵炉加成;
      if(工艺)模板.制造加成=工艺;
      功法库[id]=重算技能(功法库[id],模板,L,Q);
    });
    return {傀儡:{...傀儡,单位,功法库:Object.fromEntries(单位.技能.map(k=>[k,功法库[k]]))}};
  }
  Object.assign(物,{品质,灵炉加成});
  if(物.类型==='工具')return {物品:生成生产工具(物)};
  const 比例=[...'木火土金水'].map(k=>物.五行精华?.[k]??0);
  if(比例.some(Boolean))物.五行精华=成品精华([{比例,权重:1}],精华总量(L,Q));
  if(物.类型==='消耗品')重算消耗品(物);
  else 重算原装效果(物,原装词条(物));
  return {物品:物};
}
