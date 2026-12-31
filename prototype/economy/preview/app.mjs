import { 估值, 合价, 价格系数, 品质表 } from '../value.mjs';
import { 大境界 } from '../../balance/prices.mjs';
import { 筑基丹 } from '../../consumables/foundation.mjs';

const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('zh-CN');
const 消耗品类别=['丹药','符箓','灵酒','毒物','蛊虫'];
const 丹效={'普通':'','修为丹':'增加修为','降谴丹':'降低天谴','突破加成丹':'突破强度','突破辅助丹':'突破辅助'};
for(const [id,表] of Object.entries({category:Object.keys(价格系数),realm:大境界,quality:品质表,purpose:Object.keys(丹效)}))
  $(id).replaceChildren(...表.map(x=>new Option(x,x)));

function 单件(k,q,加成=0,完整度=100,用途='',价值){
  const x={大境界:$('realm').value,品质:q,类型:k,制造加成:加成};
  if(价值!==undefined) x.价值=价值;
  if(消耗品类别.includes(k)) Object.assign(x,{类型:'消耗品',形式:k,效果:用途?{[用途]:1}:{}});
  if(k==='防具') x.类型='上装';
  if(k==='配方典籍') Object.assign(x,{类型:'典籍',内容:{配方ID:'试算'}});
  if(k==='火焰'||k==='生产工具') Object.assign(x,{类型:'工具',子类:k==='火焰'?k:'器具'});
  if(k==='傀儡') x.成长={技能:[{制造加成:加成}]};
  return 估值(x,{来源:k,完整度});
}
function render(){
  const k=$('category').value,q=$('quality').value,用途=k==='丹药'?丹效[$('purpose').value]:'';
  const n=+$('count').value,w=+$('wear').value,p=+$('parts').value,b=+$('bonus').value;
  $('cost').hidden=['配方典籍','灵兽','功法','素材'].includes(k);
  $('purposeField').hidden=k!=='丹药';
  $('bonusField').hidden=!['武器','防具','饰品',...消耗品类别,'傀儡'].includes(k)||用途.startsWith('突破');
  $('wearField').hidden=!['武器','防具','饰品'].includes(k);
  $('percent').textContent=b+'%';$('integrity').textContent=w+'%';$('slots').textContent=p+' 种';
  $('head').textContent=$('realm').value+' · 基础价格表';
  for(const btn of $('rows').querySelectorAll('button')){
    const {category,quality}=btn.dataset;
    btn.textContent=fmt(单件(category,quality).单价);
    btn.setAttribute('aria-pressed',String(category===k&&quality===q));
    btn.closest('tr').classList.toggle('active',category===k);
  }
  try{
    const r=单件(k,q,b,w,用途,$('override').value===''?undefined:+$('override').value);
    const total=合价(r.单价,n);
    $('kind').textContent=r.定价+' · 单价';
    $('price').textContent=fmt(r.单价)+' 灵石';
    $('calc').textContent=r.定价==='公式'?[fmt(r.基数)+' 基数',r.系数+' 类别品质',...(r.制造加成?[(1+r.制造加成/100)+' 工艺']:[]),...(r.用途倍率!==1?[r.用途倍率+' 用途']:[]),...(r.残值倍率!=null?[r.残值倍率+' 残值']:[])].join(' × '):'直接采用作者指定单价，忽略其他修正。';
    $('total').textContent=fmt(n)+' 件合计 '+fmt(total)+' 灵石';
    const cost=p*单件('素材',q).单价;
    $('margin').textContent='每件材料共 '+fmt(cost)+' 灵石，差额 '+fmt(r.单价-cost)+' 灵石。';
  }catch(e){
    for(const id of ['kind','price','total','margin']) $(id).textContent='';
    $('calc').textContent=e.message;
  }
}
for(const category of Object.keys(价格系数)){
  const row=$('rows').insertRow(),th=document.createElement('th');th.textContent=category;row.append(th);
  for(const quality of 品质表){
    const btn=document.createElement('button');Object.assign(btn.dataset,{category,quality});
    btn.onclick=()=>sample(category,quality,$('realm').value);row.insertCell().append(btn);
  }
}
function sample(category,quality='玄',realm='筑基',purpose='普通',bonus=0,wear=100,override=''){
  for(const [id,v] of Object.entries({category,quality,realm,purpose,bonus,wear,override,count:1,parts:3})) $(id).value=v;
  render();
}
const cases={'玄品丹药':['丹药'],'修为丹':['丹药','玄','筑基','修为丹',20],'受损武器':['武器','玄','筑基','普通',20,50],
  '筑基丹':['丹药',筑基丹.品质,筑基丹.大境界,'普通',0,100,筑基丹.价值],'筑基丹方':['配方典籍','凡'],'炼气素材':['素材','凡','炼气']};
for(const [label,params] of Object.entries(cases)){
  const btn=document.createElement('button');btn.textContent=label;btn.onclick=()=>sample(...params);$('examples').append(btn);
}
document.addEventListener('input',render);
sample('丹药');
