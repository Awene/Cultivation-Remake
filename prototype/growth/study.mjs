import { 大境界 } from '../balance/prices.mjs';
import { 校验功法 } from '../combat/arts.mjs';
import { 物品定义, 工具技艺 } from '../combat/items.mjs';
import { 层级, 连续修正, 特效修正 } from '../combat/rules.mjs';
import { 技艺分组, 技艺表 } from '../noncombat/check.mjs';
import { 推进时间, 时长文本 } from './clock.mjs';
import { 修炼配装, 读取心法, 境界标尺 } from './cultivation.mjs';
import { 参悟试算 } from './curves.mjs';
import { 技艺成长, 写入技艺 } from './proficiency.mjs';
import { 技艺换算, 境界分 } from './scales.mjs';

// 基础时辰乘境界篇幅即整册耗时。倍率依次对应凡人至大乘，沿用旧版读完总耗时。
const 篇幅=[1,1,1,2,2,3,3,4,4];
export const 研读参数={凡:[-4,2],黄:[-2,2],玄:[0,3],地:[2,3],天:[4,4]};
export const 整册时辰=(来源L,品质)=>篇幅[来源L]*研读参数[品质][1];
const 功法技艺={近身:'炼体',御物:'御物',咒法:'咒法',神识:'神识',幻术:'幻术',阵法:'阵法',
  心法:'神识',身法:'御物',护体:'炼体',辅助:'咒法'};
const 自有=(o,k)=>Object.hasOwn(o??{},k)?o[k]:undefined;

function 读本(save,p,bookId,现场){
  const n=自有(p.持有.物品,bookId);
  if(!现场&&(!Number.isSafeInteger(n)||n<1)) throw Error('尚未持有这本典籍');
  const b=物品定义(save.物品库,bookId);
  if(b.类型!=='典籍') throw Error('请选择持有的典籍');
  const {大境界:境,品质,名称,内容}=b;
  const 完整度=b.完整度??100;
  const 基本={bookId,名称,境界:境,品质,数量:n??0,完整度,...(现场&&{现场})};
  if(!内容) return {...基本,类别:'文献',说明:b.描述,可读:false,限制:'纯文字文献无需参悟'};
  const {功法ID,配方ID}=内容;
  let 技艺=内容.技艺,类别='技艺',已知=false;
  if(功法ID){
    const x=校验功法(自有(save.功法库,功法ID),save.状态库);
    if(x.大境界!==境||x.品质!==品质) throw Error('传本与功法品阶不符');
    技艺=功法技艺[x.类型];
    类别='功法';
    已知=p.持有.功法.includes(功法ID);
  }else if(配方ID){
    const x=自有(save.配方库,配方ID);
    if(!x||!工具技艺.includes(x.技艺)||!Array.isArray(x.材料)||!x.材料.length) throw Error('配方缺失或无效');
    const 产品=x.傀儡?.单位??物品定义(save.物品库,x.产物ID);
    if(产品.大境界!==境||产品.品质!==品质) throw Error('典籍与配方品阶不符');
    技艺=x.技艺;
    类别='配方';
    已知=p.持有.配方?.includes(配方ID)??false;
  }
  const 人物L=层级(p.修炼进度.大境界,p.修炼进度.小境界),来源L=大境界.indexOf(境);
  if(来源L<0||!Object.hasOwn(研读参数,品质)||!技艺表.includes(技艺)) throw Error('无效的典籍品阶或技艺');
  const [加值,基础时辰]=研读参数[品质];
  const {已读,抵扣时辰}=读取记录(p,bookId,篇幅[来源L],基础时辰);
  const 需时辰=整册时辰(来源L,品质)-抵扣时辰;
  const 书目={...基本,类别,技艺,已读,需时辰,...(类别==='配方'&&完整度<100&&{仅感悟:true}),...(抵扣时辰?{抵扣时辰}:{})};
  const 限制=已读?'已经读完':已知?'已掌握该'+类别:save.战况||save.在途?'战斗或赶路中无法研读':
    人物L<来源L?'境界不足，需达到'+境+'才能研读':null;
  if(限制) return {...书目,可读:false,限制};
  const 原值=p.技艺[技艺分组(技艺)][技艺],悟性=p.属性.悟性;
  const 综合分=技艺换算(人物L,原值).判定分;
  const 来源=修炼配装(save,p),id=p.运转功法?.心法;
  if(id!=null){
    读取心法(p,save.功法库,境界标尺(p.修炼进度));
    来源.push(...特效修正(save.功法库[id],'运转时'));
  }
  const 参悟减难=连续修正(0,'参悟减难',来源),倍率=连续修正(1,'参悟所得',来源);
  const 原门槛=境界分(来源L)+加值;
  const 判定=参悟试算(悟性,综合分,原门槛-参悟减难);
  const 详情={...书目,原值,综合分,悟性,原门槛,参悟减难,所得倍率:倍率,...判定,可读:判定.达标};
  if(!判定.达标) return {...详情,预计所得:0,
    限制:'研读分 '+判定.研读分+'，门槛 '+判定.门槛+'，还差 '+判定.还差+' 分'};
  const {效率,实得}=技艺成长({人物L,来源L,途径:'典籍参悟',品质,悟性,原值,倍率,完整度});
  return {...详情,效率,预计所得:实得};
}

// 新档只写 true。兼容旧档的完成计数，部分读过的时间从本次整册时长中扣除。
function 读取记录(p,id,旧总段,时辰){
  const 表=p.研读进度;
  if(表!==undefined&&(!表||typeof 表!=='object'||Array.isArray(表))) throw Error('研读进度表无效');
  const 值=Object.hasOwn(表??{},id)?表[id]:0;
  if(值===true||值===旧总段) return {已读:true,抵扣时辰:0};
  if(!Number.isSafeInteger(值)||值<0||值>=旧总段) throw Error('研读进度无效');
  return {已读:false,抵扣时辰:值*时辰};
}

export function 查阅典籍(save,who,bookId,现场){
  const p=save.人物[who];
  if(bookId!==undefined) return 读本(save,p,bookId,现场);
  return Object.keys(p.持有.物品).filter(id=>save.物品库[id]?.类型==='典籍').map(id=>读本(save,p,id));
}

// 查阅与实际结算共用同一次资格与收益计算，整册只推进一次时钟。
export function 研读(input,who,{bookId},现场){
  if(typeof bookId!=='string'||!bookId.trim()) throw Error('请选择一本典籍');
  const x=查阅典籍(input,who,bookId,现场);
  if(!x.可读) throw Error(x.限制);
  const out=推进时间(input,who,x.需时辰*7200);
  const {save,elapsedSeconds,reason}=out,p=save.人物[who],{技艺}=x;
  const 结果=reason?'中断':'读完',实得=reason?0:x.预计所得;
  let 解锁;
  if(!reason){
    p.研读进度={...p.研读进度,[bookId]:true};
    写入技艺(p,技艺分组(技艺),技艺,x.原值+实得);
    const {功法ID,配方ID}=save.物品库[bookId].内容;
    if(功法ID){p.持有.功法.push(功法ID);解锁=save.功法库[功法ID].名称;}
    if(配方ID&&!x.仅感悟){(p.持有.配方??=[]).push(配方ID);解锁=save.配方库[配方ID].名称;}
  }
  const 动作=现场?'现场参悟「'+现场+'」':'研读《'+x.名称.replace(/^《|》$/g,'')+'》';
  const 摘要=who+动作+'耗时'+时长文本(elapsedSeconds)+'，'+(现场&&!reason?'参悟完成':结果)+
    (reason?'（'+reason+'）':x.仅感悟?'，残方仅供感悟，未学会配方':'')+(解锁?'，掌握'+x.类别+'「'+解锁+'」':'')+'。';
  return {...out,研读:{...x,已读:!reason,可读:false,结果,解锁,实得,摘要}};
}
