// 试选只封存各门投入的点数。不继承通用人物生成器自动补齐的倾向和熟练度。
import { 字段 } from '../../lib/character/profile/model.mjs';
import { 技艺基数, 技艺参考, 技艺换算 } from '../../lib/growth/scales.mjs';
import { maxPoints } from './opening-prices.mjs';
import { icon } from './icons.mjs';

const groups={战斗类:字段.战斗倾向.items.enum,生产类:字段.生产倾向.items.enum};
const allowed=(s,name)=>groups.生产类.includes(name)||(s.L?groups.战斗类.includes(name):name==='炼体');
const unit=L=>Math.round(技艺基数(L)*技艺参考.基础);
const num=n=>n.toLocaleString('zh-CN');
const compact=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumSignificantDigits:3});
export const trainingCost=s=>Object.values(s.training).reduce((n,v)=>n+v,0);

export function validateTraining(s){
  const t=s.training;
  if(!t||typeof t!=='object'||Array.isArray(t)||Object.getPrototypeOf(t)!==Object.prototype||
    Object.entries(t).some(([name,n])=>!allowed(s,name)||!Number.isSafeInteger(n)||n<1||n>maxPoints)||
    trainingCost(s)>maxPoints)throw Error('开局技艺点数或门类有误');
}

export function changeTraining(s,name,delta,left){
  if(!allowed(s,name)||![1,-1].includes(delta))throw Error('无法修习此门技艺');
  const n=(s.training[name]||0)+delta;
  if(n<0)throw Error('此门技艺尚未投入点数');
  if(delta>0&&!(left>=1))throw Error('开局点数不足');
  if(n)s.training[name]=n;
  else delete s.training[name];
}

export function trainedSkills(s){
  const gain=unit(s.L);
  return Object.fromEntries(Object.entries(groups).map(([group,names])=>[group,
    Object.fromEntries(names.map(name=>[name,(s.training[name]||0)*gain]))
  ]));
}

export function trainingLabel(s,skills){
  return Object.keys(s.training).map(name=>name+' '+num(skills.战斗类[name]??skills.生产类[name])).join('、');
}

// 沿用人物志的四圈同阶刻度。超过大师只限制图形半径，真实熟练度参与判定。
function measure(value,marks){
  let from=0;
  for(const [i,[,to]] of marks.entries()){
    if(value<to)return {ratio:(i+(value-from)/(to-from))/marks.length,tier:i?marks[i-1][0]:value?'初学':'未习'};
    from=to;
  }
  return {ratio:1,tier:'大师',above:value>from};
}

const skillMarks=L=>Object.entries(技艺参考).map(([name,ratio])=>[name,Math.round(技艺基数(L)*ratio)]);
export function trainingRows(s){
  const marks=skillMarks(s.L);
  return Object.entries(s.training).map(([name,cost])=>{
    const value=cost*unit(s.L);
    const {tier,above}=measure(value,marks);
    return {name,cost,detail:tier+(above?'✦':'')+' · '+num(value)};
  });
}
const selected=new WeakMap();
const activeSkill=s=>selected.get(s.training)??Object.keys(s.training)[0]??'炼体';
const point=(i,r)=>[Math.round(120+Math.sin(i*Math.PI/3)*r),Math.round(120-Math.cos(i*Math.PI/3)*r)];
function wheel(s,group,values,marks,active){
  const names=groups[group],data=names.map(name=>measure(values[name],marks));
  const outline=f=>names.map((_,i)=>point(i,74*f(i)).join(',')).join(' ');
  const rings=marks.map((_,i)=>'<polygon points="'+outline(()=>(i+1)/marks.length)+'"/>').join('');
  const axes=names.map((name,i)=>'<path d="M120 120L'+point(i,74)+'"'+(active===name?' class="chosen"':'')+'/>').join('');
  const dots=names.map((name,i)=>{
    const d=data[i];
    if(!values[name])return '';
    return '<g transform="translate('+point(i,74*d.ratio)+')">'+
      (name===active?'<circle r="8" class="trainHalo"/>':'')+
      (d.above?'<path class="trainStar" d="M0-9 Q1-1 9 0 Q1 1 0 9 Q-1 1-9 0 Q-1-1 0-9Z"/>':'<circle r="4"/>')+'</g>';
  }).join('');
  const tip=name=>allowed(s,name)?name+' · 熟练度 '+num(values[name])+' · 已投 '+(s.training[name]||0)+' 点':'凡人只可修习炼体和生产技艺';
  const hits=names.map((name,i)=>allowed(s,name)?'<path class="trainHit" data-a="train-select" data-v="'+name+
    '" d="M120 120L'+point(i-.5,92)+'L'+point(i+.5,92)+'Z"><title>'+tip(name)+'</title></path>':'').join('');
  const labels=names.map(name=>'<button type="button" data-a="train-select" data-v="'+name+'" aria-pressed="'+(name===active)+
    '" aria-label="'+tip(name)+'" title="'+tip(name)+'"'+(allowed(s,name)?'':' disabled')+'><span>'+name+'</span><b>'+
    compact.format(values[name])+'</b></button>').join('');
  return '<div class="trainWheel" role="group" aria-label="'+group+'技艺"><span class="trainGroup">'+group.slice(0,2)+'</span>'+
    '<svg viewBox="0 0 240 240" aria-hidden="true"><g class="trainGrid"><circle cx="120" cy="120" r="79"/>'+rings+axes+'</g>'+
    '<polygon class="trainFill" points="'+outline(i=>data[i].ratio)+'"/><g class="trainDots">'+dots+'</g>'+hits+'</svg>'+labels+'</div>';
}

export function renderTraining(s,skills,left){
  if(!skills)return '';
  const active=activeSkill(s);
  const value=skills.战斗类[active]??skills.生产类[active];
  const marks=skillMarks(s.L);
  const {tier,above,ratio}=measure(value,marks);
  const scale=marks.map(([name,n])=>'<li class="'+(value>=n?'reached':'')+'" title="'+name+' '+num(n)+'">'+name+' <b>'+compact.format(n)+'</b></li>').join('');
  const used=s.training[active]||0,cost=trainingCost(s),gain=unit(s.L);
  const control=(action,sign,desc,disabled)=>'<button type="button" data-a="train-'+action+'" data-v="'+active+
    '" aria-label="'+desc+'" title="'+desc+'"'+(disabled?' disabled':'')+'>'+icon(sign)+'</button>';
  return '<section class="training" aria-label="技艺修习"><div class="kitHeading"><h2>技艺修习</h2>'+
    (cost?'<button type="button" data-a="train-reset" class="trainReset" title="退回全部技艺点数">退回 '+cost+' 点</button>':'<small>点选技艺加点</small>')+
    (s.L?'':'<small>剩余 '+left+' 点</small>')+'</div>'+
    '<div class="trainWheels">'+Object.keys(groups).map(group=>wheel(s,group,skills[group],marks,active)).join('')+'</div>'+
    '<div class="trainDetail"><div class="trainReadout" aria-live="polite"><strong>'+active+'</strong><em>'+tier+(above?'✦':'')+'</em>'+
    '<span>熟练度 <b>'+num(value)+'</b></span><span>判定分 <b>'+技艺换算(s.L,value).判定分+'</b></span></div>'+
    '<div class="trainSpend"><span title="每投 1 点，增加 '+num(gain)+' 熟练度">每点 +'+compact.format(gain)+'</span>'+
    control('minus','minus','退回'+active+' 1 点',!used)+'<b>'+used+' 点</b>'+
    control('plus','plus',left<1?'开局点数不足':'修习'+active+' 1 点，熟练度升至 '+num(value+gain),left<1)+'</div></div>'+
    '<ol class="trainScale" aria-label="同阶熟练度参照" style="--trained:'+ratio*100+'%">'+scale+'</ol></section>';
}

export function handleTraining(s,action,name,{button,sample,left,refresh,toast}){
  if(!sample)return;
  const fromList=button.closest('.learnedList');
  const area=fromList?document.querySelector('.studyOwned .training'):button.closest('.training');
  if(!area)return;
  if(action==='train-select'){
    if(!allowed(s,name))return;
    selected.set(s.training,name);
  }else{
    if(action==='train-refund'){
      if(!allowed(s,name)||!Object.hasOwn(s.training,name))return;
      delete s.training[name];
      selected.set(s.training,name);
    }else if(action==='train-reset'){
      name=activeSkill(s);
      s.training={};
      selected.set(s.training,name);
    }else{
      try{changeTraining(s,name,{'train-plus':1,'train-minus':-1}[action],left)}
      catch(e){return toast(e.message)}
    }
    left=refresh();
  }
  area.outerHTML=renderTraining(s,trainedSkills(s),left);
  const focus=document.querySelector('.training button[data-a="'+action+'"][data-v="'+name+'"]:enabled')??
    document.querySelector('.training button[aria-pressed="true"]');
  focus?.focus({preventScroll:true});
  if(fromList&&action==='train-select')document.querySelector('.trainDetail').scrollIntoView({block:'nearest'});
}
