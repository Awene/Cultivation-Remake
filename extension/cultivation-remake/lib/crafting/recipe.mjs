import { 物品定义 } from '../combat/items.mjs';
import { 生产估值 } from '../economy/value.mjs';

// 研读、查方和复刻均从同一份已登记的配方读取，不重新生成产物。
export function 配方详情(save,id){
  const x=Object.hasOwn(save.配方库??{},id)&&save.配方库[id];
  if(!x) throw Error('找不到配方');
  const 产物=x.傀儡?{名称:x.傀儡.名称,...x.傀儡.单位}:物品定义(save.物品库,x.产物ID);
  return {配方ID:id,来源:x.来源,名称:x.名称,技艺:x.技艺,形式:x.形式,材料:x.材料,产物,
    ...(x.定制&&{定制:x.定制}),
    用料:x.材料.map(k=>save.物品库[k]?.名称??k),
    ...(x.傀儡?{战斗技能:Object.values(x.傀儡.功法库).map(t=>({名称:t.名称,效果:t.特殊效果}))}:{产物ID:x.产物ID})};
}

export function 生产参考价(save,详情){
  try {return 生产估值(save.物品库,详情)}
  catch(e){return {未估价:e.message}}
}
