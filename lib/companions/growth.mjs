import { 境界历程, 境界标尺, 每年秒数, 修炼来源 } from '../growth/cultivation.mjs';
import { 辅助折算, 器具喂养加成 } from '../crafting/production.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 技艺基数, 越阶 } from '../growth/scales.mjs';
import { 层级, 连续修正 } from '../combat/rules.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import { 元素, 兽尸, 存素材 } from '../inventory/materials.mjs';
import { 进化伙伴 } from './generate.mjs';

const L=s=>层级(s.大境界,s.小境界);
const 满级=境界历程.at(-1);
const 阶段秒=s=>(s.标准年数??10)*3*每年秒数;
const 阶段食量=s=>25*精华总量(Math.floor(L(s)),0);

// 时间和喂食共用一个百分比。跨阶时先扣完当前阶段所需的秒数或精华，再按新阶段折算余量。
function 进境(save,主人,目标,供给,按时){
  const h=save.人物[主人].持有;
  let u=h.灵兽[目标];
  const 突破=[];
  let 剩余=供给;
  for(;;){
    const r=u.修炼进度,s=境界标尺(r),life=u.寿元;
    const 余寿=(life.寿命-life.年龄)*每年秒数-(life.年内已过秒??0);
    if(!Number.isSafeInteger(余寿)||!Number.isFinite(r.修炼进度)||r.修炼进度<0||r.修炼进度>100)
      throw Error('灵兽寿元或修炼进度无效');
    const 上限=按时?阶段秒(s):阶段食量(s);
    const 尚需=上限*(1-r.修炼进度/100);
    // 按秒扣除，可从当前百分比反推剩余秒。消除整秒边界的浮点误差。
    const 门槛=按时?Math.ceil(尚需-0.001):尚需;
    const 用量=Math.min(剩余,s===满级&&按时?Infinity:门槛,按时?Math.max(0,余寿):Infinity);
    const 达标=用量>=门槛-1e-10;
    if(按时){
      const total=(life.年内已过秒??0)+用量;
      life.年龄+=Math.floor(total/每年秒数);
      life.年内已过秒=total%每年秒数;
    }
    剩余-=用量;
    if(life.年龄>=life.寿命){
      if(!按时) throw Error('寿尽的灵兽无法喂养');
      const 物品ID=存素材(save,h,兽尸(目标,u),u.数量);
      delete h.灵兽[目标];
      const cfg=save.人物[主人].出战配置;
      if(cfg?.类别==='灵兽'&&cfg.名称===目标) delete save.人物[主人].出战配置;
      return {突破,寿尽:true,物品ID,数量:u.数量};
    }
    r.修炼进度=达标?100:Math.min(100,r.修炼进度+用量*100/上限);
    if(!达标||s===满级) break;
    const next=境界历程[境界历程.indexOf(s)+1];
    // 成长重新定价，不重抽技能、品质或初始精华。兼容没有成长模板的早期单位。
    if(u.成长?.技能 && u.品质){
      u=进化伙伴({主人,目标,L:L(next)},{存档:save,随机:()=>0,自动突破:true}).单位;
    }else{
      life.寿命+=next.寿命-s.寿命;
      Object.assign(r,{大境界:next.大境界,小境界:next.小境界,修炼进度:0});
    }
    突破.push(next.大境界+next.小境界);
    if(剩余<=0) break;
  }
  return {突破,剩余,进度:{...u.修炼进度}};
}

export function 推进灵兽时间(save,秒,上轮出战){
  if(!秒 && !上轮出战) return [];
  const 记录=(表,主人,目标)=>Object.entries(表??{}).find(([id,x])=>
    x.类别==='灵兽'&&x.主人===主人&&(x.原名??id)===目标)?.[1];
  const 事件=[];
  for(const [主人,p] of Object.entries(save.人物)){
    for(const [目标,u] of Object.entries(p.持有?.灵兽??{})){
      if(!u.寿元||u.修炼进度?.修炼进度==null) continue;
      // 在战时不重定价、不换招。累计到回写后再结算，零秒停战也须清账。
      const active=记录(save.战况?.出战记录,主人,目标);
      if(active){
        active.待结秒=(active.待结秒??0)+秒;
        continue;
      }
      const span=秒+(记录(上轮出战,主人,目标)?.待结秒??0);
      if(!span) continue;
      const r=进境(save,主人,目标,span,true);
      if(r.突破.length||r.寿尽) 事件.push({主人,目标,...r});
    }
  }
  return 事件;
}

// 以本批素材定跨境折减，灵兽中途升阶不会改变下一份的成长量。
function 喂养增益(save,p,素材){
  const 个人=连续修正(100,'喂养效率',修炼来源(save,p))-100;
  let 最大=个人,器具;
  for(const [id,n] of Object.entries(p.持有.物品??{})){
    if(!Number.isSafeInteger(n)||n<1) continue;
    const x=save.物品库?.[id],加成=器具喂养加成(x);
    if(!加成||越阶(p.修炼进度.大境界,x.大境界)) continue;
    const 值=加成*辅助折算(大境界.indexOf(素材.大境界),大境界.indexOf(x.大境界));
    if(值>最大+1e-9){最大=值;器具=x.名称;}
  }
  return {喂养倍率:1+Number(最大.toFixed(6))/100,...(器具&&{驯兽器具:器具})};
}

export function 喂养(save,主人,目标,x,数量){
  const p=save.人物[主人],u=p.持有.灵兽[目标];
  if(u.数量!==1) throw Error('只可喂养独立个体');
  const T=p.技艺.生产类.驯兽;
  if(!Number.isSafeInteger(T)||T<0) throw Error('驯兽熟练度无效');
  const 总量=元素.reduce((s,k)=>s+x.五行精华[k],0);
  const 行=u.成长?.五行;
  const 契合=元素.includes(行)?x.五行精华[行]/总量:0.2;
  const 水平=T/技艺基数(L(p.修炼进度));
  const 增益=喂养增益(save,p,x);
  const 每份=总量*(1+0.5*契合)*(1+0.5*水平/(0.4+水平))*增益.喂养倍率;
  const 供给=每份*数量;
  if(!Number.isFinite(供给)||供给>Number.MAX_SAFE_INTEGER) throw Error('喂养量超出范围');
  const {剩余,突破,进度}=进境(save,主人,目标,供给,false);
  const 消耗=数量-Math.floor(剩余/每份+1e-10);
  if(!消耗) throw Error('灵兽已至最高境界满修为');
  return {突破,进度,消耗,每份,...增益};
}
