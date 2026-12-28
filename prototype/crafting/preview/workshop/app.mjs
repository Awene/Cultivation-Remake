import { 生成功法 } from '../../../arts/generate.mjs';
import { 切换心法 } from '../../../growth/practice.mjs';
import { 生成装备 } from '../../../equipment/generate.mjs';
import { 主五行 } from '../../../combat/rules.mjs';
import { 生产成长说明 } from '../../production.mjs';
import { 改铸工序 } from '../../evolve.mjs';
import { 生成人物 } from '../../../character/generate.mjs';
import { 时刻文本 } from '../../../growth/clock.mjs';
import { 执行典籍 } from '../../../growth/books.mjs';
import { 取样 } from '../../names.mjs';
import { 执行生产, 查询生产 } from '../../tools.mjs';
const $=id=>document.getElementById(id),who='沈青舟';
const {人物,物品库,功法库}=生成人物({姓名:who,L:4,生平:['匠人传承'],生产倾向:['炼丹','炼器','制符']},{随机:取样('百工坊')});
let save={人物:{[who]:人物},物品库,功法库,时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}};
const 库存=()=>save.人物[who].持有;
const 列表=['青芝叶','赤心莲','黄精根','霜纹铁','寒露珠'];
for(const [i,id] of 列表.entries()){
  物品库[id]={名称:id,类型:'素材',描述:'试用素材',大境界:'筑基',品质:i===1?'天':'玄',
    五行精华:Object.fromEntries([...'木火土金水'].map((k,j)=>[k,i===j?100:0]))};
  库存().物品[id]=100;
}
物品库.旧剑=生成装备({L:2,Q:2,名称:'赤饮剑',五行:'火',子类:'刀剑',关键词:['吸血']},{描述分类:'长剑',随机:()=>0.4}).装备;
库存().装备.旧剑={物品ID:'旧剑',完整度:67};
物品库.玄冰晶={...物品库.寒露珠,名称:'玄冰晶',大境界:'金丹',品质:'地'};
库存().物品.玄冰晶=20;
列表.push('玄冰晶');
let ops=['修复'];
for(const specialty of ['炼丹','制符','炼器','医术']){
  const r=执行生产(save,who,'generate_production_tool',{step:1,realm:'筑基',quality:'天',specialty,form:'器具',keywords:['增产','精工']});
  save=r.save;
  库存().物品[r.生产.物品ID]=1;
}
const 原心法=save.人物[who].运转功法.心法;
$('heart').add(new Option('原有心法',原心法));
for(const [技艺,心,阵] of [['炼丹','抱朴丹经','凝丹阵'],['制符','云篆经','定墨阵'],['炼器','百炼经','聚火阵'],['医术','青囊经','合药阵']]){
  for(const [类型,名称,栏] of [['心法',心,'heart'],['阵法',阵,'formation']]){
    save.功法库[名称]=生成功法({L:3,Q:4,类型,名称,关键词:[技艺+'辅助']},{随机:取样(名称)}).功法;
    库存().功法.push(名称);
    $(栏).add(new Option(技艺+' · '+名称,名称));
  }
}
$('heart').onchange=()=>{
  const r=切换心法(save,who,{step,artId:$('heart').value});
  save=r.save;step++;
  $('status').textContent='运转《'+r.心法.当前心法+'》';
  draw();
};
const 样品=[
 ['回春丹','丹药','回血'],['破军符','符箓','伤害'],['吸血剑','装备','吸血',{subtype:'刀剑',shape:'长剑'}],
 ['丹炉','器具','精工',{specialty:'炼丹'}],['灵火','火焰','调和',{specialty:'炼器'}],
 ['炼丹傀儡','傀儡','灼烧',{specialty:'炼丹',trait:'精工'}],['根骨洗髓丹','丹药','根骨洗髓丹'],
 ['回春酒','灵酒','回血'],['破军散','毒物','伤害']
];
let 固定材料;
let step=1,index=0,bookId,order=列表.slice(0,3);
function buttons(id,labels,selected,choose){
  $(id).replaceChildren(...labels.map((text,i)=>{
    const btn=document.createElement('button');btn.textContent=text;
    if(selected(i)) btn.className='active';
    btn.onclick=()=>{choose(i);draw()};return btn;
  }));
}
function draw(prefer){
  const h=库存(),known=$('known'),old=prefer??known.value;
  buttons('forms',样品.map(x=>x[0]),i=>i===index,i=>{index=i;$('keys').value=样品[i][2]});
  buttons('stock',列表.map((k,i)=>k+' · '+'木火土金水水'[i]+' ×'+(h.物品[k]??0)),i=>order.includes(列表[i]),i=>{
    const k=列表[i];if(!order.includes(k)&&order.length===5)return;order=order.includes(k)?order.filter(x=>x!==k):[...order,k];
  });
  $('order').textContent=order.length?'主材 '+order.join(' → '):'请选择主材';
  const gear=$('gear'),id=gear.value||'旧剑';
  gear.replaceChildren(...Object.entries(h.装备).filter(([,v])=>(v.来源??'正式')==='正式').map(([k,v])=>new Option(save.物品库[v.物品ID].名称+' · '+k,k)));
  gear.value=id;
  const item=h.装备[id],x=save.物品库[item.物品ID];
  $('before').textContent=[x.大境界+x.品质+'品',主五行(x.五行精华),'完整度 '+item.完整度,'预算修正 '+(x.制造加成??0)+'%',...[x.效果,x.触发效果,x.代价].filter(Boolean).map(y=>JSON.stringify(y))].join(' · ');
  buttons('ops',改铸工序,i=>ops.includes(改铸工序[i]),i=>{
    const k=改铸工序[i];ops=ops.includes(k)?ops.filter(v=>v!==k):[...ops,k];
  });
  $('traits').disabled=!ops.includes('重铸');
  $('rename').disabled=!ops.includes('改形');
  known.replaceChildren(...(h.配方??[]).map(id=>new Option(save.配方库[id].名称,id)));
  if(h.配方?.includes(old)) known.value=old;
  $('batch').disabled=!known.value;
  $('learn').disabled=!bookId;
  $('clock').textContent=时刻文本(save.时间);
  $('inventory').textContent=JSON.stringify(查询生产(save,who),null,2);
  $('bag').textContent=(h.配方??[]).map(id=>{
    const r=save.配方库[id],k=r.产物ID;
    if(r.傀儡) return r.傀儡.名称+' ×'+Object.entries(h.傀儡).filter(([n])=>n.startsWith(r.傀儡.名称)).reduce((s,[,u])=>s+u.数量,0);
    return save.物品库[k].名称+' ×'+(h.物品[k]??Object.values(h.装备).filter(x=>x.物品ID===k).length);
  }).join('　');
}
function run(name,fields){
  const 布阵=['craft_item','craft_batch','evolve_equipment'].includes(name)&&$('formation').value;
  const args={step,...fields,...(布阵&&{formationId:布阵})};
  const trace={name,args};
  $('growth').textContent=$('values').textContent='';
  try{
    const 执行=name==='study_book'?执行典籍:执行生产;
    const out=执行(save,who,name,args);
    save=out.save;step++;
    const r=out.生产??out.研读.配方;
    if(out.生产?.bookId) bookId=r.bookId;
    if(out.生产?.来源==='特殊'&&r.bookId){固定材料=r.材料;$('supply').disabled=false;}
    if(out.研读?.已读) bookId=null;
    if(布阵) $('formation').value='';
    $('status').textContent=[(out.研读??out.生产).摘要,...(r?.术法辅助??[]).map(x=>x.名称+' +'+Number(x.分数.toFixed(4))+' 分')].join(' · ');
    if(out.研读?.实得) $('growth').textContent=out.研读.技艺+' +'+out.研读.实得;
    if(r?.成长) $('growth').textContent=生产成长说明(r.成长)+
      (r.首次登记&&!r.首次研发?'。已有同类用料的配方，本次只计生产实践。':'');
    $('status').className='';
    const x=r?.产物??r?.工具;
    $('desc').textContent=x?[x.名称,x.大境界+x.品质+'品',x.描述,x.生产词条?.toString(),x.效果&&JSON.stringify(x.效果)].filter(Boolean).join(' · '):'';
    if(r?.估值) $('values').textContent=Object.entries(r.估值).map(([k,n])=>k+' '+(typeof n==='number'?n.toLocaleString('zh-CN')+' 灵石':n)).join('　');
    trace.result=out.研读??out.生产;draw(r?.配方ID);
  }catch(e){
    $('status').className='bad';$('status').textContent=trace.error=e.message;$('desc').textContent='';
  }
  $('trace').textContent=JSON.stringify(trace,null,2);
}
function target(){
  const [,form,,more]=样品[index],keywords=$('keys').value.split(/[、,， ]+/).filter(Boolean);
  return {form,...more,materialIds:order,...(keywords.length&&{keywords})};
}
$('gear').onchange=()=>draw();
$('demo').onclick=()=>{
  $('gear').value='旧剑';order=['玄冰晶'];ops=['升阶','升品','重塑','重铸','改形','修复'];
  $('traits').value='冻结';$('rename').value='凝霜剑';draw();
};
$('evolve').onclick=()=>run('evolve_equipment',{equipmentId:$('gear').value,operations:ops,materialIds:order,
  ...(ops.includes('重铸')&&{keywords:$('traits').value.split(/[、,， ]+/).filter(Boolean)}),
  ...(ops.includes('改形')&&{name:$('rename').value})});
$('craft').onclick=()=>run('craft_item',{...target(),quantity:+$('count').value});
$('batch').onclick=()=>run('craft_batch',{recipeId:$('known').value,quantity:+$('copies').value});
$('book').onclick=()=>run('generate_recipe',target());
$('foundation').onclick=()=>run('generate_recipe',{form:'丹药',keywords:['筑基丹方']});
$('supply').onclick=()=>{
  for(const k of 固定材料) 库存().物品[k]=(库存().物品[k]??0)+10;
  $('growth').textContent=$('values').textContent=$('desc').textContent='';
  $('status').textContent='试用库存已添加凝基草、寒露珠、金线蕊各十份。';draw();
};
$('learn').onclick=()=>{库存().物品[bookId]??=1;run('study_book',{bookId})};
for(const [k,form] of [['tool','器具'],['fire','火焰']]) $(k).onclick=()=>run('generate_production_tool',{realm:'筑基',quality:'地',form,specialty:'炼丹'});
draw();
