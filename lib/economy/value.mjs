import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 装备类型 } from '../combat/items.mjs';

export const 品质表=Object.keys(品质系数);
const 丹价=[0.1,0.5,2.5,20,200];
export const 价格系数={
  素材:[0.02,0.1,0.5,5,50],
  丹药:丹价,灵酒:丹价,毒物:丹价,蛊虫:丹价,配方典籍:丹价,
  符箓:[0.15,0.75,4,30,300],
  生产工具:[1,4,15,100,1000],火焰:[3,10,50,300,3000],
  防具:[2,6,18,120,1200],饰品:[2,6,18,120,1200],
  武器:[4,10,30,200,2000],傀儡:[4,12,40,250,2500],
  灵兽:[5,15,50,300,3000],功法:[10,30,100,600,6000],
};
export const 用途倍率={增加修为:3,降低天谴:10,突破强度:5,突破辅助:8,突破门槛:20};

function 分类(x){
  if(装备类型.includes(x.类型)) return ['武器','饰品'].includes(x.类型)?x.类型:'防具';
  switch(x.类型){
    case '消耗品': return ['符箓','爆珠'].includes(x.形式)?'符箓':['灵酒','毒物','蛊虫'].includes(x.形式)?x.形式:'丹药';
    case '素材': return '素材';
    case '典籍': return x.内容?.配方ID?'配方典籍':'功法';
    case '工具': return x.子类==='火焰'?'火焰':'生产工具';
    default: return '未分类';
  }
}

// 仅对单件标准价值取整。类别由持有槽位或物品类型推断，外部工具不能传入系数。
export function 估值(x,{来源,完整度=100}={}){
  const 类别=['灵兽','傀儡','功法'].includes(来源)?来源:分类(x);
  if(Object.hasOwn(x,'价值')){
    if(!Number.isSafeInteger(x.价值)||x.价值<1) throw Error('作者价值应为正整数灵石');
    return {类别,单价:x.价值,定价:'作者指定'};
  }
  if(!Object.hasOwn(价格系数,类别)) throw Error('缺少估值类别，请作者指定价值');
  const 境界=x.大境界??x.修炼进度?.大境界,L=大境界.indexOf(境界),Q=品质表.indexOf(x.品质);
  if(L<0||Q<0) throw Error('估值需要有效境界与品质');
  const 系数=价格系数[类别][Q],基数=10**L;
  const 药效=x.形式==='丹药'?Object.keys(用途倍率).find(k=>Object.hasOwn(x.效果??{},k)):undefined;
  const 用途=药效?用途倍率[药效]:1;
  const 是装备=装备类型.includes(x.类型);
  const 加成=类别==='傀儡'?x.成长?.技能?.[0]?.制造加成??0:
    是装备||x.类型==='消耗品'&&!药效?.startsWith('突破')?x.制造加成??0:0;
  if(!Number.isInteger(加成)||Math.abs(加成)>50||加成%10) throw Error('制造加成应为 ±50% 内的十点档位');
  if(!Number.isInteger(完整度)||完整度<0||完整度>100) throw Error('完整度应为 0 至 100 的整数');
  // 所有乘数转为整数后相乘，避免半灵石边界的浮点误差。
  const 残值=是装备?100+4*完整度:500;
  const 分子=BigInt(基数)*BigInt(Math.round(系数*100))*BigInt(用途*(100+加成)*残值);
  const 单价=Math.max(1,Number((分子+2500000n)/5000000n));
  return {类别,单价,定价:'公式',境界,品质:x.品质,基数,系数,制造加成:加成,用途倍率:用途,
    ...(是装备&&{完整度,残值倍率:残值/500})};
}

export function 合价(单价,数量){
  if(!Number.isSafeInteger(数量)||数量<1||!Number.isSafeInteger(单价)||单价<1||!Number.isSafeInteger(单价*数量))
    throw Error('数量或总价超出安全整数范围');
  return 单价*数量;
}

// 回执只比较每件标准价。固定配方的预算已写在产物中，不按复刻者属性再次修正。
export function 生产估值(库,r){
  const x=r.产物??r.工具;
  if(!x) return;
  const 单价=估值(x,{来源:r.形式,完整度:r.完整度}).单价;
  const out={单价};
  if(r.bookId) out.典籍单价=估值(库[r.bookId]).单价;
  if(r.材料){
    const 每份用料=r.材料.reduce((sum,id)=>sum+估值(库[id]).单价,0);
    if(!Number.isSafeInteger(每份用料)) throw Error('用料价值超出安全整数范围');
    out.每份用料=每份用料;
    if(!r.原件) out.单件差额=单价-每份用料;
  }
  return out;
}
