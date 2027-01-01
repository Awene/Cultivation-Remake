import { 写入技艺 } from './proficiency.mjs';
import { 层级 } from '../combat/rules.mjs';
import { 技艺分组, 技艺表 } from '../noncombat/check.mjs';
import { 境界标尺, 每年秒数, 研习倍率 } from './cultivation.mjs';
import { 技艺基数, 技艺参考 } from './scales.mjs';
import { 计算时长, 同步推进时间, 时长文本 } from './clock.mjs';
import { 专精年数, 专精占比, 工作量, 自练增量, 自练后 } from './self-training.mjs';

export { 专精占比, 工作量, 自练后 };
const 专精=技艺参考.专精;
export const 指导效率=(差额,K)=>1+Math.min(1,Math.max(0,差额/(专精*K)));

// 领先至少 0.4K 时两倍，追赶区间随差距连续放缓，追平后按普通速度。
// 追赶区间积分 (1+x)/(1+(r-x)/0.4)，r 为师父的熟练度 / K。
function 研习增量(原值,师值,K,w){
  const x=原值/K,r=师值/K;
  let 已练=0;
  if(r-x>专精){
    const d=r-x-专精,耗=d*(1+x+d/2)/2;
    if(w<=耗) return K*自练增量(x,2*w);
    已练=d;
    w-=耗;
  }
  const y=x+已练;
  if(r>y){
    const 需=d=>专精*((1+r+专精)*(-Math.log1p(-d/(r+专精-y)))-d);
    let lo=0,hi=r-y;
    const 耗=需(hi);
    if(w<耗){
      for(let i=0;i<60;i++){
        const mid=(lo+hi)/2;
        if(需(mid)<w) lo=mid; else hi=mid;
      }
      return K*(已练+(lo+hi)/2);
    }
    已练+=hi;
    w-=耗;
  }
  return K*(已练+自练增量(x+已练,w));
}

function 功底(p,k){
  const t=p.技艺?.[技艺分组(k)]?.[k],余=p.技艺余量?.[k]??0;
  if(!Number.isSafeInteger(t)||t<0||!Number.isFinite(余)||余<0||余>=1)
    throw Error('缺少有效的'+k+'熟练度或余量');
  return {t,余};
}

export function 研习结算(input,who,args,在场=[]){
  if(input.战况||input.在途) throw Error('战斗或赶路中无法研习');
  const {skill:技艺,npcName,mode='learn'}=args;
  if(!技艺表.includes(技艺)||!['learn','teach'].includes(mode)) throw Error('研习请求无效');
  if(npcName!==undefined){
    const p=Object.hasOwn(input.人物,npcName)&&input.人物[npcName];
    if(who===npcName||!p?.npc信息||!在场.includes(p.人物ID)) throw Error('师徒研习只能指定在场的另一位人物');
  }else if(mode==='teach') throw Error('传授须指定学习者');
  const 学员=mode==='teach'?npcName:who,指导者=mode==='teach'?who:npcName;
  const p=input.人物[学员],{t:原值,余}=功底(p,技艺);
  const 师值=指导者?功底(input.人物[指导者],技艺).t:0;
  const 阶段=境界标尺(p.修炼进度);
  const K=技艺基数(层级(阶段.大境界,阶段.小境界));
  // 凡人没有打坐年数，练习按炼气前期的时间标尺，基数仍为凡人。
  const 计划秒数=计算时长(input.时间,args);
  const out=同步推进时间(input,npcName?[who,npcName]:[who],计划秒数);
  const 倍率=研习倍率(input,p);
  const 工作=工作量(专精)*out.elapsedSeconds/每年秒数/专精年数(阶段)*倍率;
  const 增量=研习增量(原值+余,师值,K,工作);
  let 点数=余+增量;
  if(Math.abs(点数-Math.round(点数))<1e-9) 点数=Math.round(点数);
  const 实得=Math.floor(点数),新值=原值+实得,余量=点数-实得;
  if(!Number.isSafeInteger(新值)) throw Error('熟练度超出整数精度');
  写入技艺(out.save.人物[学员],技艺分组(技艺),技艺,新值,余量);
  const 摘要=学员+(指导者?'在'+指导者+'指导下研习':'自行磨炼')+技艺+时长文本(out.elapsedSeconds)+
    (out.reason?'，因'+out.reason+'中断':'')+(实得?'，熟练度增加 '+实得:'，不足一点的进益已累计')+'。';
  return {...out,变化:out.各人变化[who],研习:{技艺,学员,指导者,研习倍率:倍率,计划秒数,原值,实得,新值,余量,摘要,
    初始效率:指导效率(师值-原值-余,K),最终效率:指导效率(师值-新值-余量,K)}};
}
