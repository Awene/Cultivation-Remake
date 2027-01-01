import { 物品定义 } from '../combat/items.mjs';
import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 精华总量, 五行表 } from '../equipment/essence.mjs';
import { 登记物品 } from './generate.mjs';

export const 元素=五行表.slice(0,5);

export function 取素材(save,h,id,n){
  const x=物品定义(save.物品库,id);
  if(x.类型!=='素材') throw Error('只接受素材，不能使用丹药或其他物品');
  const 库存=h.物品?.[id];
  const 占用=Object.values(h.装备??{}).filter(v=>v.来源==='素材'&&v.素材ID===id).length;
  if(!Number.isSafeInteger(库存)||库存-占用<n) throw Error(x.名称+'可用素材不足，需要 '+n+' 份（不含装备占用）');
  const 总量=元素.reduce((s,k)=>s+x.五行精华[k],0);
  if(!Number.isSafeInteger(总量)||总量<=0||元素.some(k=>!Number.isSafeInteger(x.五行精华[k])))
    throw Error('素材五行精华须为非负整数且总量大于零');
  return {...x,物品ID:id};
}
export function 扣素材(h,id,n){
  if((h.物品[id]-=n)===0) delete h.物品[id];
}
export function 存素材(save,h,x,数量=1){
  save.物品库??={};
  const id=登记物品(save,x);
  const bag=h.物品??={};
  const 合计=(bag[id]??0)+数量;
  if(!Number.isSafeInteger(合计)) throw Error('素材数量超出范围');
  bag[id]=合计;
  return id;
}

// 战斗和自然寿尽共用同一份定义。天然攻防只提供分布，不将两套预算相加。
export function 兽尸(名称,u){
  const 境=u.修炼进度.大境界,品质=u.品质??'凡';
  const 总量=精华总量(大境界.indexOf(境),Object.keys(品质系数).indexOf(品质));
  const 权=元素.map(k=>(u.天然攻击?.五行精华[k]??0)+(u.天然防御?.五行精华[k]??0));
  const 和=权.reduce((a,b)=>a+b,0);
  let 前=0,累计=0;
  const 五行精华=Object.fromEntries(元素.map((k,i)=>{
    累计+=和?权[i]:1;
    const 后=Math.round(总量*累计/(和||5)),n=后-前;
    前=后;
    return [k,n];
  }));
  return {类型:'素材',名称:名称+'的尸体',描述:(u.种族??'灵兽')+'遗骸，可直接使用，或取皮、骨、血、妖丹之一。',大境界:境,品质,五行精华};
}
