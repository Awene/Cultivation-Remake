import { 层级 } from '../combat/rules.mjs';
import { 五维, 技艺换算, 属性修正, 境界分 } from '../growth/scales.mjs';
import { 技艺成长 } from '../growth/proficiency.mjs';
import { 技艺偏向 } from '../growth/attributes.mjs';
import { 生产技艺 } from '../character/biography.mjs';
import { 场景表 } from './scenes.mjs';
export { 场景表 };

export const 技艺表=Object.keys(技艺偏向);
export const 技艺分组=k=>生产技艺.includes(k)?'生产类':'战斗类';
export const 来源表=['功法','装备','状态'];
export const 难度表={简单:[-2,.5],寻常:[0,1],困难:[2,1.5],极难:[4,2]};

export function 规则({scene,attribute,skill}){
  if(scene==='属性判定' && 五维.includes(attribute) && skill===undefined)
    return {属性:[attribute],对抗:scene};
  if(scene==='技艺判定' && 技艺表.includes(skill) && attribute===undefined)
    return {属性:技艺偏向[skill],技艺:skill,对抗:scene};
  if(Object.hasOwn(场景表,scene) && attribute===undefined && skill===undefined) return 场景表[scene];
  throw Error('场景或兜底参数无效，固定场景不允许改选属性或技艺');
}
function 整数(n){
  if(!Number.isSafeInteger(n)||n<0) throw Error('属性和熟练度须为非负整数');
  return n;
}
const 精度=n=>Math.round(n*100)/100;
const 读层级=p=>层级(p.修炼进度.大境界,p.修炼进度.小境界);
function 评分(p,q){
  const {属性,技艺}=规则(q), L=读层级(p);
  const [a,b]=属性.map(k=>整数(p.属性[k]));
  const 修正=精度(属性修正(b===undefined?a:(7*a+3*b)/10));
  const 永久=技艺?整数(p.技艺.战斗类?.[技艺]??p.技艺.生产类?.[技艺]??0):0;
  const 基础=技艺?技艺换算(L,永久).判定分:境界分(L);
  const 辅助={},生效词条=[];
  // 调用方仅提供运转中、穿戴中或仍有效的条目。状态剩余时间以秒计。
  for(const 源 of 来源表){
    let 正,负;
    for(const x of p.辅助?.[源]??[]){
      if(x.场景!==q.scene || x.生效===false || (源==='状态' && x.剩余秒数<=0)) continue;
      if(!Number.isSafeInteger(x.分值)) throw Error('辅助分值须为整数');
      if(x.分值>(正?.分值??0)) 正=x;
      if(x.分值<(负?.分值??0)) 负=x;
    }
    辅助[源]=(正?.分值??0)+(负?.分值??0);
    for(const x of [正,负]) if(x) 生效词条.push({来源:源,名称:x.名称,分值:x.分值});
  }
  const 合计=精度(基础+修正+辅助.功法+辅助.装备+辅助.状态);
  return {场景:q.scene,L,属性,技艺,永久,基础,修正,辅助,生效词条,合计};
}

// 门槛查询只比较得分，不给用于搜索边界的极大熟练度发奖。
export function 比分(q,主动,目标){
  const a=评分(主动,q);
  let d;
  if(目标.难度!==undefined){
    if(目标.属性 || !Object.hasOwn(难度表,目标.难度)) throw Error('静态挑战参数无效');
    const L=读层级(目标),[修正]=难度表[目标.难度];
    d={场景:目标.难度,L,基础:境界分(L),修正,合计:境界分(L)+修正};
  }else{
    const scene=规则(q).对抗;
    if(!scene) throw Error('此场景仅支持静态挑战');
    d=评分(目标,{...q,scene});
  }
  // 由实际消耗品或待解除的状态定标，在胜负、档位和实践收益之前统一计算。
  if(目标.额外难度) d={...d,额外难度:目标.额外难度,合计:精度(d.合计+目标.额外难度)};
  const 差值=精度(a.合计-d.合计);
  const 结果=差值>=5?'大成功':差值>=0?'成功':差值<=-5?'大失败':'失败';
  const 胜者=差值>=0?'主动方':目标.难度?'无':'防守方';
  return {主动方:a,目标:d,差值,结果,胜者};
}

export function 实践收益(人物L,来源L,难度,大胜,原值,余量=0){
  const 倍率=(难度===undefined?1:难度表[难度][1])*(大胜?2:1);
  return 技艺成长({途径:'非战斗实践',人物L,来源L,原值,余量,倍率});
}

// 纯试算，返回成长明细，调用方决定是否提交。
export function 判定(q,主动,目标){
  return 结算判定(比分(q,主动,目标),主动,目标);
}
// 只按终判结算胜者及倍率；原始分差保留供复核。
export function 结算判定(r,主动,目标){
  const 攻胜=r.胜者==='主动方';
  const w=攻胜?r.主动方:r.胜者==='防守方'?r.目标:null;
  let 成长=null;
  if(w?.技艺){
    const 来源L=攻胜?r.目标.L:r.主动方.L;
    const 余量=(攻胜?主动:目标).技艺余量?.[w.技艺];
    成长={技艺:w.技艺,...实践收益(w.L,来源L,目标.难度,r.结果==='大成功'||r.结果==='大失败',w.永久,余量)};
  }
  return {...r,成长};
}
