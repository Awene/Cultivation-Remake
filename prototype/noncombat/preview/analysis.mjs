import { 判定, 比分, 实践收益, 难度表, 技艺分组 } from '../check.mjs';
import { 技艺基数, 技艺参考 } from '../../growth/scales.mjs';

export function 试填(p,技艺,值){
  const 类=技艺分组(技艺);
  return {...p,技艺:{...p.技艺,[类]:{...p.技艺?.[类],[技艺]:值}}};
}

export function 参考档(L){
  const 档位={未学:0};
  for(const [名,比例] of Object.entries(技艺参考)) 档位[名]=Math.round(技艺基数(L)*比例);
  return 档位;
}

// 直接查实际判定的第一个过线整数，保留平分归主动方、小数修正和取整平台。
function 门槛(满足){
  let 低=0,高=Number.MAX_SAFE_INTEGER;
  if(!满足(高)) return null;
  while(低<高){
    const 中=低+Math.floor((高-低)/2);
    if(满足(中)) 高=中;
    else 低=中+1;
  }
  return 低;
}

function 单方(q,a,d,r,守){
  const 方=守?'防守方':'主动方';
  const {技艺,永久,L}=守?r.目标:r.主动方;
  const 专精=参考档(L).专精;
  const 算=n=>守?比分(q,a,试填(d,技艺,n)):比分(q,试填(a,技艺,n),d);
  const 胜出=门槛(n=>算(n).胜者===方);
  const 大胜=门槛(n=>算(n).结果===(守?'大失败':'大成功'));
  const 获胜=r.胜者===方;
  const 实得=获胜?r.成长.实得:0;
  // 每次重新计算递减和余量，过线后下一次才按大胜发放。
  const 来源L=守?r.主动方.L:r.目标.L;
  let 次数=0,n=永久,余=(守?d:a).技艺余量?.[技艺];
  if(!获胜 && n<专精) 次数=null;
  else while(n<专精 && 次数<=5000){
    const g=实践收益(L,来源L,d.难度,大胜!==null && n>=大胜,n,余);
    n=g.新值;
    余=g.余量;
    次数++;
  }
  return {方,技艺,难度:d.难度,永久,专精,胜出,大胜,实得,次数,获胜};
}

export function 对照(q,a,d){
  if(d.难度!==undefined){
    return Object.keys(难度表).map(难度=>{
      const 目标={...d,难度},r=判定(q,a,目标);
      return r.主动方.技艺?单方(q,a,目标,r,false):null;
    }).filter(Boolean);
  }
  const r=判定(q,a,d),行=[];
  if(r.主动方.技艺) 行.push(单方(q,a,d,r,false));
  if(r.目标.技艺) 行.push(单方(q,a,d,r,true));
  return 行;
}
