import { 攻击技艺, 层级 } from './rules.mjs';
import { 战斗份额, 技艺成长, 写入技艺 } from '../growth/proficiency.mjs';

const 战斗类=new Set(Object.values(攻击技艺));

// 判定时记录实际用到的技艺。范围、追击和同轮攻守共用一次，取真正交手的最高层级。
export function 本轮实践(常驻){
  const 记录=new Map();
  function 使用(人,技艺,L){
    if(!常驻.has(人)) return;
    if(!记录.has(人)) 记录.set(人,{});
    const 表=记录.get(人);
    表[技艺]=Math.max(表[技艺]??0,L);
  }

  function 汇总(战况){
    for(const [人,各项] of 记录){
      const 表=战况.技艺实践??={};
      if(!Object.hasOwn(表,人)) Object.defineProperty(表,人,{value:{},enumerable:true,configurable:true,writable:true});
      for(const [技艺,L] of Object.entries(各项)){
        const 次数=表[人][技艺]??={};
        次数[L]=(次数[L]??0)+1;
      }
    }
    if(!战况.结束) return;
    const 结果=[];
    for(const [人,各项] of Object.entries(战况.技艺实践??{})){
      if(!常驻.has(人)||['死亡','寿尽'].includes(战况.参战[人].离场)) continue;
      const p=战况.人物[人];
      if(p.类别==='灵兽'||p.类别==='傀儡') continue;
      const {大境界,小境界}=p.修炼进度;
      const 人物L=层级(大境界,小境界);
      const 项目=Object.entries(各项).map(([技艺,次数])=>{
        const 来源=Object.entries(次数);
        if(!战斗类.has(技艺)||!来源.length||来源.some(([l,n])=>String(Number(l))!==l||!Number.isSafeInteger(n)||n<=0))
          throw Error('战斗技艺实践记录无效');
        const 有效次数=来源.reduce((a,[,n])=>a+n,0);
        if(有效次数>战况.已过轮数) throw Error('同门技艺实践次数超出轮数');
        return {技艺,来源,有效次数};
      });
      const 总次数=项目.reduce((s,x)=>s+x.有效次数,0);
      for(const {技艺,来源,有效次数} of 项目){
        // 按使用次数分配同一个上限。各来源都以战前永久值计算递减，只结转小数。
        const 原值=p.技艺.战斗类[技艺]??0;
        let 余量=p.技艺余量?.[技艺]??0,实得=0;
        for(const [l,n] of 来源){
          const g=技艺成长({途径:'战斗实践',人物L,来源L:Number(l),原值,余量,...战斗份额(总次数,n)});
          实得+=g.实得;
          余量=g.余量;
        }
        const 新值=原值+实得;
        写入技艺(p,'战斗类',技艺,新值,余量);
        结果.push({人物:人,技艺,有效次数,原值,实得,新值,余量});
      }
    }
    return 结果;
  }
  return {使用,汇总};
}

// 正文和工具只公开本人的收益，NPC 的技艺与余量留在候选存档。
export function 个人战后收获(结果,玩家名){
  const 所得=(结果.技艺成长??[]).filter(x=>x.人物===玩家名);
  const 行=所得.map(x=>x.技艺+' '+x.有效次数+' 次，'+x.原值+' → '+x.新值+'（+'+x.实得+'）'+(x.余量?'，余量已保留':''));
  return {所得,文本:行.length?'【战后技艺成长】\n'+行.join('\n'):''};
}
