import { 大境界 } from '../balance/prices.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 校验功法 } from '../combat/arts.mjs';
import { 估值 } from '../economy/value.mjs';
import { 推进时间, 时长文本 } from './clock.mjs';
import { 整册时辰 } from './study.mjs';

const 查=(表,k)=>Object.hasOwn(表??{},k)?表[k]:undefined;

function 书稿(save,p,{bookId,artId,recipeId},现场){
  if([bookId,artId,recipeId].filter(Boolean).length!==1) throw Error('只指定一项已持有的书、已学功法或配方');
  if(bookId){
    const 书=物品定义(save.物品库,bookId);
    const 册=查(p.持有.物品,bookId);
    if(书.类型!=='典籍'||(!现场&&(!Number.isSafeInteger(册)||册<1))) throw Error('只能抄录持有的典籍');
    return {bookId,书,方式:现场?'拓印':'抄录'};
  }
  const 类=artId?'功法':'配方',id=artId??recipeId;
  const 源=查(save[类+'库'],id);
  if(!源||!p.持有[类]?.includes(id)) throw Error('尚未掌握该'+类);
  const 内容键=类+'ID';
  const 既有=Object.entries(save.物品库).find(([,x])=>x.类型==='典籍'&&x.内容?.[内容键]===id&&
    (artId||(x.完整度??100)===100));
  if(既有) return {bookId:既有[0],书:物品定义(save.物品库,既有[0]),方式:'默写'};
  const 目标=artId?校验功法(源,save.状态库):源.傀儡?.单位??物品定义(save.物品库,源.产物ID);
  const 书={类型:'典籍',名称:源.名称,大境界:目标.大境界,品质:目标.品质,描述:'据已掌握的'+类+'默写而成。',内容:{[内容键]:id}};
  const key='典籍/默写/'+类+'/'+id;
  if(查(save.物品库,key)) throw Error('默写书目编号冲突');
  return {bookId:key,书:物品定义({[key]:书},key),方式:'默写'};
}

export function 抄录报价(书,方式='抄录'){
  const 时辰=整册时辰(大境界.indexOf(书.大境界),书.品质);
  return {每册时辰:方式==='默写'?时辰:Math.ceil(时辰/2),每册灵石:Math.max(1,Math.ceil(估值(书).单价/50))};
}

export function 抄录结算(input,who,args,现场){
  if(input.战况||input.在途) throw Error('战斗或赶路中无法抄录');
  const p=input.人物[who],{bookId,书,方式}=书稿(input,p,args,现场);
  const {每册时辰,每册灵石}=抄录报价(书,方式);
  const 计划册数=args.quantity??1,每册秒=每册时辰*7200;
  if(!Number.isSafeInteger(计划册数)||计划册数<1||计划册数>9999) throw Error('典籍数量无效');
  const 原数=查(p.持有.物品,bookId)??0,余额=p.持有.灵石??0;
  if(!Number.isSafeInteger(原数)||原数<0||!Number.isSafeInteger(原数+计划册数)) throw Error('典籍数量无效');
  if(!Number.isSafeInteger(余额)||!Number.isSafeInteger(每册灵石*计划册数)||余额<每册灵石*计划册数)
    throw Error('灵石不足，每册需 '+每册灵石+' 灵石');
  const out=推进时间(input,who,计划册数*每册秒);
  // 死亡发生在完成当秒时与整册研读相同，该册不交付。
  const 完成册数=Math.floor((out.elapsedSeconds-(out.reason?1:0))/每册秒);
  const 支出=完成册数*每册灵石;
  if(完成册数){
    const h=out.save.人物[who].持有;
    out.save.物品库[bookId]??=structuredClone(书);
    h.物品[bookId]=原数+完成册数;
    h.灵石=余额-支出;
  }
  const 名称=书.名称.replace(/^《|》$/g,'');
  const 摘要=who+(现场?'从「'+现场+'」':'')+方式+'《'+名称+'》耗时'+时长文本(out.elapsedSeconds)+'，完成 '+完成册数+' 册，花费 '+支出+' 灵石'+
    (out.reason?'，因'+out.reason+'中断':'')+'。';
  return {...out,抄录:{方式,bookId,名称,...(现场&&{现场}),完整度:书.完整度??100,计划册数,完成册数,每册时辰,每册灵石,支出,余额:余额-支出,现有:原数+完成册数,摘要}};
}
