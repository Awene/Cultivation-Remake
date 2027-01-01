import { 品质系数 } from '../balance/prices.mjs';

// 只描述成品已有的词条预算，不作为炉具授权。授权由生产入口按本局实物检查。
export const 灵炉加成=50;
export function 炉炼预算率(工艺=0,炉加成=0){
  if(炉加成!==0&&炉加成!==灵炉加成) throw Error('无效的灵炉加成');
  return 工艺+(100+工艺)*炉加成/100;
}

const 品质表=Object.keys(品质系数);
export function 炉炼升品(品质){
  const Q=品质表.indexOf(品质);
  if(Q<0) throw Error('无效的炉炼品质');
  return 品质表[Math.min(Q+1,品质表.length-1)];
}
