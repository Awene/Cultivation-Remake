import { 阵法维持费 } from './arts.mjs';
import { 注灵上限 } from './formations.mjs';
import { 基数, 状态, 阵法伤害, 参数 } from './rules.mjs';
import { 行动限制 } from './status.mjs';
import { 可驱散 } from './effect-tools.mjs';
import { 命中预估, 受伤预估 } from './preparation.mjs';
import { 招式参数 } from './tactics.mjs';

const 层 = (u,name) => 状态(u.p).find(x=>x.名称===name)?.层数 ?? 0;
const 占比 = (n,max) => 100 * Math.min(1,n/Math.max(1,max));

// 一轮对一个目标的价值。直接伤害沿用实战的部位、五行和防御公式，控制按限制行动估值。
function 单体(e,u,术) {
  const v = u.v;
  if (e.恢复气血) return u.p.类别==='傀儡' || 层(u,'禁疗') ? 0
    : 占比(Math.min(e.恢复气血,v.气血上限-v.气血),v.气血上限) * (v.气血 < v.气血上限/2 ? 2 : 1);
  if (e.恢复灵气) return 占比(Math.min(e.恢复灵气,v.灵气上限-v.灵气),v.灵气上限)*0.6;
  if (e.获得护盾) return 占比(e.获得护盾,v.气血上限);
  if (e.获得蓄力) return 6;
  if (e.驱散) return 状态(u.p).some(x=>e.驱散.状态==='控制' ? 行动限制.includes(x.名称) : 可驱散(x,e.驱散)) ? 24 : 0;
  if (e.施加状态) return 行动限制.includes(e.施加状态) ? (层(u,'霸体') ? 0 : 24) : 9;
  if (e.削减灵气) return 占比(Math.min(e.削减灵气,v.灵气),v.灵气上限)*0.6;
  if (e.伤害 || e.引爆灼烧) {
    const burn = 层(u,'灼烧');
    if (e.引爆灼烧 && burn < Math.ceil(0.3 * 基数(v.L))) return 0;
    const 招式 = {五行:e.伤害 ? 术.五行 : '火',伤害:e.伤害 ?? e.引爆灼烧 * burn};
    const parts = 受伤预估({方式:'追加',攻:{常驻:[]},守:v,招式},false,0);
    return 占比(parts.reduce((n,t)=>n+t.普通,0)/parts.length,v.气血上限);
  }
  if (e.修正) {
    const n = Math.abs(parseFloat(e.数值));
    return Math.min(30, 4 + (String(e.数值).includes('%') ? n/2 : 占比(n,v.气血上限)));
  }
  return 0;
}

function 收益(术,友方,敌方) {
  const range = 术.基础数值.作用范围 ?? 1;
  let total = 0;
  for (const e of 术.特殊效果 ?? []) {
    if (e.触发==='阵法自身') continue;
    const pool = e.目标==='敌方' ? 敌方 : e.触发==='运转时' ? 友方.slice(0,1) : 友方;
    const values = pool.map(u=>单体(e,u,术));
    if (!values.length) continue;
    if (e.恢复气血 || e.恢复灵气) total += values.sort((a,b)=>b-a).slice(0,range).reduce((a,b)=>a+b,0);
    else total += values.reduce((a,b)=>a+b,0) * Math.min(1,range/values.length);
  }
  return total;
}

// 先算维持者倒下可一并消去的威胁，再把打阵的收益与打人放进同一候选池。
export function 攻阵选择(ctx,敌人,招式,选) {
  const bonus = new Map();
  if (!ctx.fields || ctx.嘲讽者 || ['击杀','俘获'].includes(ctx.目标?.类型) || 层(ctx,'迷惑')) return bonus;
  const 可选 = 招式.filter(t=>t.动作.方式!=='幻术' && !t.动作.燃血 && !t.寿命 && !t.气血 && !t.消耗层数);
  可选.push({动作:{类型:'攻击',方式:'破阵'},灵气:0});
  for (const [id,f] of ctx.fields.entries()) {
    if (f.阵营===ctx.阵营) continue;
    const 术 = ctx.fields.art(f), active = ctx.fields.active(id);
    const upkeep = active ? 阵法维持费(术) : 0;
    const aura = 术.特殊效果?.some(e=>['阵法光环','运转时'].includes(e.触发));
    if (f.灵气<=upkeep && !aura) continue;
    const same = 敌人.filter(u=>u.阵营===f.阵营);
    // 无主阵同样影响敌人。只拆对我方更不利的阵。
    const benefit = f.阵营==='无主'
      ? 收益(术,敌人,ctx.队伍()) - 收益(术,ctx.队伍(),敌人)
      : 收益(术,same,ctx.队伍());
    if (benefit<=0) continue;
    const readiness = f.已结阵 ? 1 : f.灵气/术.基础数值.灵气容量;
    const value = Math.min(175,benefit*4) * readiness;
    const owner = f.维持者.length===1 && same.find(u=>u.id===f.维持者[0]);
    if (owner && !owner.受保护 && !owner.保留 && owner.数量===1) bonus.set(owner.id,value);
    const guard = ctx.fields.guard(id);
    for (const t of 可选) {
      const args = 招式参数(ctx.v,t,{v:guard,阵法:true},0);
      const hit = 命中预估({...args,阵法:guard});
      const score = 暴击 => {
        const loss = Math.min(f.灵气,阵法伤害({...args,暴击},guard.坚韧度).结算伤害);
        const reflect = Math.max(0,Math.floor(loss*guard.反伤/100)-层(ctx,'护盾'));
        if (reflect>=ctx.v.气血) return -200;
        const broken = loss>=f.灵气 || (f.灵气>upkeep && loss+upkeep>=f.灵气);
        const fraction = broken ? 1 : 0.5 * loss/f.灵气;
        return value*fraction - 占比(reflect,ctx.v.气血);
      };
      const result = score(false)*hit.平击 + score(true)*hit.暴击;
      if (result>0) 选(result,{...t.动作,目标:id,目标类型:'阵法'},t.灵气,
        术.名称+' · 预计命中 '+Math.round(hit.命中*100)+'% · 坚韧 '+guard.坚韧度);
    }
  }
  return bonus;
}

export function 结阵选择(ctx,估计轮数) {
  const {fields,已学,v,阵营,id,可用灵气=v.灵气} = ctx;
  if (!fields || !可用灵气 || 层(ctx,'封灵')) return;
  const slot = fields.slot(id);
  let best, rounds;
  for (const [功法,术] of 已学) {
    if (术.类型!=='阵法') continue;
    const fid = fields.find(阵营,功法);
    if (slot && slot!==fid) continue;
    const f = fields.get(fid), cap = 术.基础数值.灵气容量, fee = 阵法维持费(术);
    const missing = cap - (f?.灵气 ?? 0);
    if (!missing || (f?.已结阵 && f.灵气 > 3*fee)) continue;
    const cost = ctx.试算([术]);
    const limit = 注灵上限(v);
    const now = Math.min(limit,missing,可用灵气-cost.灵气);
    if (cost.寿命 || cost.气血 || !(now>0)) continue;
    const enemies = ctx.敌队();
    if (enemies.some(u=>u.保留 || u.同群保留) && 术.特殊效果?.some(e=>e.目标==='敌方' && e.触发==='阵法轮初')) continue;
    const power = 收益(术,ctx.队伍(),enemies);
    if (!power) continue;
    rounds ??= Math.min(8,估计轮数());
    const spare = 可用灵气 - cost.灵气 - now;
    const gather = Math.max(1,Math.floor(v.灵气上限 * 参数.聚气比例));
    const delay = Math.ceil((missing-now)/limit);
    const wait = Math.ceil(Math.max(0,missing-now+delay*cost.灵气-spare)/gather);
    // 本轮主要行动已结束。新阵最早下轮生效，已成阵只计算补灵多换来的轮数。
    const left = f?.已结阵 ? Math.max(0,Math.ceil(f.灵气/fee)-1) : 0;
    const turns = f?.已结阵 ? Math.min(rounds-left,Math.ceil((f.灵气+now)/fee)-1-left)
      : rounds-delay-wait;
    if (turns<=0 || (f?.已结阵 && !fields.active(fid))) continue;
    const scarce = spare < v.灵气上限*0.15;
    const score = power*Math.min(3,turns) - 2*delay - (scarce ? 9 : 0) - 4*(now+cost.灵气)/Math.max(1,v.灵气上限);
    if (!(score>0)) continue;
    const role = f?.已结阵 ? '补灵' : f && !slot ? '合阵' : '结阵';
    const option = {动作:{类型:'结阵',功法},评分:score,灵气:now+cost.灵气,
      理由:role+' · 注灵 '+now+' · 预计受益 '+Math.ceil(turns)+' 轮'};
    ctx.候选?.push(option);
    if (!best || score>best.评分) best=option;
  }
  return best;
}
