import { 层级 } from '../combat/rules.mjs';
import { 五维, 技艺换算, 属性修正, 基数, 境界分 } from '../growth/scales.mjs';
import { 技艺偏向 } from '../growth/attributes.mjs';

export const 技艺表=Object.keys(技艺偏向);
export const 来源表=['功法','装备','状态'];
export const 难度表={简单:[-2,.5],寻常:[0,1],困难:[2,1.5],极难:[4,2]};
export const 场景表=Object.create(null);
function 组(分类,行){
  for(const [名,属性,对抗,技艺] of 行)
    场景表[名]={分类,属性:属性.split(' '),对抗,技艺};
}
组('行动与探索',[
  ['隐匿','机敏','察觉'],['察觉','神魂','隐匿'],['潜行','机敏','察觉'],
  ['敛息','气感','灵识探查'],['灵识探查','神魂','敛息','神识'],
  ['追踪','气感 机敏','反追踪'],['反追踪','机敏 悟性','追踪'],
  ['盗取','机敏','察觉'],['闪避机关','机敏'],['搜索','悟性 神魂']
]);
组('身体与环境',[
  ['蛮力','根骨','蛮力','炼体'],['耐力','根骨'],['攀爬','根骨 机敏'],['游泳','根骨 机敏'],
  ['抗寒','根骨'],['抗热','根骨'],['抗毒','根骨'],['抵抗威压','根骨 神魂','威慑'],
  ['忍耐痛苦','神魂 根骨'],['意志抵抗','神魂','精神震慑']
]);
组('社交与精神',[
  ['伪装','机敏 悟性','识破'],['识破','悟性 神魂','伪装'],['欺骗','悟性 机敏','洞察'],
  ['洞察','悟性 神魂','欺骗'],['威慑','神魂','意志抵抗'],
  ['精神震慑','神魂','意志抵抗','神识'],['幻术迷惑','神魂','看破幻术','幻术'],
  ['看破幻术','神魂','幻术迷惑','神识'],['搜魂','神魂','意志抵抗','神识']
]);
组('专业技艺',[
  ['破解阵法','悟性',null,'阵法'],['识别阵法','气感',null,'阵法'],
  ...['破解机关','鉴定装备'].map(x=>[x,'悟性',null,'炼器']),
  ['鉴定丹药','悟性',null,'炼丹'],['鉴定符箓','悟性',null,'制符'],
  ['辨识灵植','悟性',null,'培育'],['诊断伤势','悟性',null,'医术'],
  ['救治','悟性',null,'医术'],['下毒','机敏','察觉','医术'],
  ['驯服妖兽','神魂','意志抵抗','驯兽'],['辨识妖兽','悟性',null,'驯兽'],
  ['采集灵植','气感',null,'培育'],['拆解机关','机敏',null,'炼器']
]);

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
  const 辅助={};
  // 调用方仅提供运转中、穿戴中或仍有效的条目。状态剩余时间以秒计。
  for(const 源 of 来源表){
    let 正=0,负=0;
    for(const x of p.辅助?.[源]??[]){
      if(x.场景!==q.scene || x.生效===false || (源==='状态' && x.剩余秒数<=0)) continue;
      if(!Number.isSafeInteger(x.分值)) throw Error('辅助分值须为整数');
      正=Math.max(正,x.分值);负=Math.min(负,x.分值);
    }
    辅助[源]=正+负;
  }
  const 合计=精度(基础+修正+辅助.功法+辅助.装备+辅助.状态);
  return {场景:q.scene,L,属性,技艺,永久,基础,修正,辅助,合计};
}

// 纯试算，返回成长明细，调用方决定是否提交。
export function 判定(q,主动,目标){
  const a=评分(主动,q);
  let d,倍率=1;
  if(目标.难度!==undefined){
    if(目标.属性 || !Object.hasOwn(难度表,目标.难度)) throw Error('静态挑战参数无效');
    const L=读层级(目标),[修正,m]=难度表[目标.难度];
    倍率=m;
    d={场景:目标.难度,L,基础:境界分(L),修正,合计:境界分(L)+修正};
  }else{
    const scene=规则(q).对抗;
    if(!scene) throw Error('此场景仅支持静态挑战');
    d=评分(目标,{...q,scene});
  }
  const 差值=精度(a.合计-d.合计);
  const 结果=差值>=5?'大成功':差值>=0?'成功':差值<=-5?'大失败':'失败';
  const 胜者=差值>=0?'主动方':目标.难度?'无':'防守方';
  const w=胜者==='主动方'?a:胜者==='防守方'?d:null;
  let 成长=null;
  if(w?.技艺){
    const 上限=20*基数(w.L);
    const 理论=Math.max(1,Math.floor(基数(Math.min(a.L,d.L))*倍率*(Math.abs(差值)>=5?2:1)/10));
    const 实得=Math.min(理论,Math.max(0,上限-w.永久));
    成长={技艺:w.技艺,上限,理论,实得,原值:w.永久,新值:w.永久+实得};
  }
  return {主动方:a,目标:d,差值,结果,胜者,成长};
}
