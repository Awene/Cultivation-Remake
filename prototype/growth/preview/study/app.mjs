import { 大境界, 品质系数 } from '../../../balance/prices.mjs';
import { 生成装备 } from '../../../equipment/generate.mjs';
import { 生成人物 } from '../../../character/generate.mjs';
import { 功法类型 } from '../../../combat/arts.mjs';
import { 取样 } from '../../../crafting/names.mjs';
import { 执行生产 } from '../../../crafting/tools.mjs';
import { 技艺表, 技艺分组 } from '../../../noncombat/check.mjs';
import { 执行典籍 } from '../../books.mjs';
import { 时刻文本 } from '../../clock.mjs';

const $=id=>document.getElementById(id),who='沈青舟';
const fmt=n=>n.toLocaleString('zh-CN');
const 文=(id,v)=>$(id).textContent=v;
function 选项(id,表){
  $(id).replaceChildren(...表.map(k=>new Option(k)));
}
const 阶段=大境界.flatMap((境,i)=>i?['前期','中期','后期'].map(期=>[境,期]):[[境,'']]);
选项('level',阶段.map(x=>x.join('')));
选项('realm',大境界);
选项('quality',Object.keys(品质系数));
$('kind').onchange=()=>选项('subject',$('kind').value==='技艺'?技艺表:功法类型);
$('kind').onchange();
// 假设此刻水雾已显出阵纹。只把书目放入候选，尚无拓本。
const site='潮汐残阵碑',节点='loc_fj_17_037';
const 碑={site,rubbing:true,book:{name:'潮汐残阵图',realm:'筑基',quality:'玄',skill:'阵法',completeness:70}};
const 节点表={[节点]:{gm:{studies:[碑]}}};
let save,id,step;
const 典籍操作=(name,args)=>执行典籍(save,who,name,args,['同门'],节点表);
const 选中书目=()=>id===site?{site}:{bookId:id};
const 人=()=>save.人物[who];
function 操作(fn){
  文('error','');
  try{fn();}catch(e){文('error',e.message);}
}
function 入包(q){
  const r=执行典籍(save,who,'generate_book',{step,...q});
  // 试读本不能覆盖当前碑文，先在候选上核对同名书。
  if(q.name===碑.book.name) 执行典籍(r.save,who,'inspect_books',{site},[],节点表);
  save=r.save;
  id=r.书目.bookId;
  人().持有.物品[id]=1;
  step++;
}
function init(){
  const {人物,物品库,功法库}=生成人物({姓名:who,L:2,生平:[]},{随机:取样('藏经阁')});
  save={人物:{[who]:人物},物品库,功法库,地点:{节点,具体地点:'断片残碑崖'},时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}};
  for(const k of 技艺表) 人物.技艺[技艺分组(k)][k]=0;
  // 试用页允许任意切换境界，摘下初始心法与饰品，确保对照只受试戴玉佩影响。
  人物.运转功法={};
  人物.战斗配装.装备栏={};
  人物.持有.灵石=10000;
  const 同门=save.人物.同门=structuredClone(人物);
  同门.人物ID='同门';
  同门.npc信息={};
  同门.技艺.战斗类.阵法=6500;
  同门.技艺.生产类.炼丹=4000;
  const 玉佩=生成装备({L:1,Q:3,位置:'饰品',子类:'佩饰',名称:'明心佩',关键词:['参悟减难','参悟所得']},{随机:()=>.22}).装备;
  物品库.明心佩=玉佩;
  人物.持有.装备.明心佩={物品ID:'明心佩',完整度:100};
  $('wear').checked=false;
  物品库.知微佩=生成装备({L:1,Q:3,子类:'佩饰',名称:'知微佩',关键词:['研习效率']},{随机:()=>.22}).装备;
  人物.持有.装备.知微佩={物品ID:'知微佩',完整度:100};
  $('trainWear').checked=false;
  文('trainCharm','试戴知微佩 · 研习效率 '+物品库.知微佩.效果.研习效率);
  文('charm','试戴明心佩 · 门槛 −'+Number(玉佩.效果.参悟减难)+'，所得 '+玉佩.效果.参悟所得);
  step=1;
  入包({name:'云篆阵解',realm:'筑基',quality:'凡',skill:'阵法'});
  const first=id;
  入包({name:'霁月照川',realm:'金丹',quality:'玄',artType:'神识',element:'水'});
  const r=执行生产(save,who,'generate_recipe',{step:step++,form:'丹药',keywords:['筑基丹方']});
  save=r.save;
  人().持有.物品[r.生产.bookId]=1;
  入包({name:'云篆阵解',realm:'筑基',quality:'凡',skill:'阵法',completeness:70});
  for(const completeness of [70,100]){
    const q=执行生产(save,who,'generate_recipe',{step:step++,form:'丹药',realm:'筑基',quality:'凡',completeness});
    save=q.save;
    人().持有.物品[q.生产.bookId]=1;
  }
  id=first;
  选项('skill',技艺表);
  $('skill').value='阵法';
  $('duration').value=30;
  $('mode').value='solo';
  $('unit').value='日';
  $('copies').value=1;
  $('source').replaceChildren();
  $('integrity').value=100;
  $('level').value='筑基前期';
  $('wisdom').value=10;
  $('realm').value='筑基';
  $('name').value='';
  文('receipt','尚未研读');
  文('log','选择一本典籍开始研读。');
  draw();
}
function draw(){
  const [境,期]=阶段[$('level').selectedIndex];
  const 悟性=$('wisdom').valueAsNumber;
  if(!Number.isSafeInteger(悟性)||悟性<0||悟性>100) throw Error('悟性试算范围为 0 ～ 100 的整数');
  人().属性.悟性=悟性;
  Object.assign(人().修炼进度,{大境界:境,小境界:期||'凡人'});
  $('wear').disabled=$('trainWear').disabled=境==='凡人';
  if($('trainWear').checked&&!$('trainWear').disabled) 人().战斗配装.装备栏.饰品二='知微佩';
  else delete 人().战斗配装.装备栏.饰品二;
  if($('wear').checked&&!$('wear').disabled) 人().战斗配装.装备栏.饰品一='明心佩';
  else delete 人().战斗配装.装备栏.饰品一;
  文('clock',时刻文本(save.时间));
  const books=[典籍操作('inspect_books',{site}),...典籍操作('inspect_books',{})];
  $('shelf').replaceChildren();
  for(const b of books){
    const button=document.createElement('button');
    const key=b.现场??b.bookId;
    button.setAttribute('aria-pressed',String(id===key));
    button.innerHTML='<i></i><b></b><small></small>';
    button.children[0].textContent=b.现场?'现场':b.类别;
    button.children[1].textContent=b.现场??b.名称;
    const 状态=b.现场?(b.可读?'可悟':b.已读?'已悟':'受限'):(b.可读?'可读':b.已读?'读完':'受限');
    button.children[2].textContent=b.境界+' · '+b.品质+'品　·　'+(b.现场?'可拓印':b.数量+' 册')+'　·　'+状态;
    button.onclick=()=>操作(()=>{id=key;$('source').value='copy';draw();});
    $('shelf').append(button);
  }
  const x=books.find(b=>(b.现场??b.bookId)===id);
  文('title',x.现场??x.名称);
  文('desc',x.现场?'断片残碑崖上，水雾映出残缺的银色阵纹。可就地参悟，或拓成《'+x.名称+'》带走。':save.物品库[id].描述);
  文('tag',x.境界+' · '+x.品质+'品　/　'+x.类别+'　·　完整度 '+x.完整度+'%');
  文('stage',x.现场?(x.已读?'已参悟':x.可读?'可参悟':'暂不可悟'):(x.已读?'已读':x.可读?'可研读':'暂不可读'));
  $('stats').innerHTML=[[x.技艺+'熟练度',fmt(人().技艺[技艺分组(x.技艺)][x.技艺])],
    ['研读分 / 门槛',x.门槛===undefined?'—':x.研读分+' / '+x.门槛],[x.现场?'参悟耗时':'整册耗时',x.需时辰+' 时辰']]
    .map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
  文('detail',x.现场&&x.已读?'已参悟这幅阵图':x.限制??((x.现场?'参悟':'读完')+'可得 '+x.技艺+' +'+fmt(x.预计所得)));
  const 分数='技艺分 '+x.综合分+'，悟性修正 '+x.悟性修正+'。'+(x.参悟减难?'明心佩将门槛从 '+x.原门槛+' 降至 '+x.门槛+'。':'');
  文('rule',x.已读?(x.bookId===books[0].bookId?'原碑与拓本共用已读记录，无法再次领悟。':'书本仍在，重复持有不会再次授艺。'):
    x.达标===false?分数+'当前不能研读，不耗时。':
    x.限制?'请先满足研读条件，当前不耗时。':
    分数+收益说明(x)+(x.仅感悟?'残方只增加技艺，不能按方生产。':x.类别==='技艺'?'':'读完同时掌握'+x.类别+'。'));
  $('read').disabled=!x.可读;
  文('read',x.现场?'现场参悟':'研读整册');
  文('wallet',fmt(人().持有.灵石)+' 灵石');
  const src=$('source'),prev=src.value;
  src.replaceChildren(new Option(x.现场?'拓印潮汐残阵碑':'抄录当前书册','copy'));
  for(const [类,键] of [['功法','术'],['配方','方']]){
    for(const k of 人().持有[类]??[]) src.add(new Option('默写'+类+' · '+(save[类+'库'][k]?.名称??k),键+k));
  }
  if(prev) src.value=prev;
  showPrice();
  forecast();
}
function 收益说明(x){
  return (x.完整度<100?'残本收益为全本的 '+fmt(x.完整度**2/100)+'%。':'')+'熟练度递减后保留 '+fmt(100*x.效率)+'%。'+(x.所得倍率>1?'参悟所得另加 '+fmt(100*(x.所得倍率-1))+'%。':'');
}
function 写书参数(){
  const src=$('source').value;
  const 稿=src==='copy'?选中书目():{[src[0]==='术'?'artId':'recipeId']:src.slice(1)};
  return {step,...稿,quantity:$('copies').valueAsNumber};
}
function 研习参数(){
  const mode=$('mode').value;
  return {step,skill:$('skill').value,...(mode==='solo'?{}:{mode,npcName:'同门'}),
    duration:{value:$('duration').valueAsNumber,unit:$('unit').value}};
}
function 预览(k,btn,calc){
  try{
    文(k,calc());
    $(k).removeAttribute('data-error');
    $(btn).disabled=false;
  }catch(e){
    文(k,e.message);
    $(k).setAttribute('data-error','');
    $(btn).disabled=true;
  }
}
function showPrice(){
  文('scribe',id===site&&$('source').value==='copy'?'拓印成册':'动笔写书');
  预览('price','scribe',()=>{
    const {抄录:x}=典籍操作('scribe_book',写书参数());
    return x.方式+'《'+x.名称+'》每册 '+x.每册时辰+' 时辰、'+fmt(x.每册灵石)+' 灵石。预计完成 '+x.完成册数+' 册，共需 '+fmt(x.支出)+' 灵石。';
  });
}
function forecast(){
  const k=$('skill').value,t=p=>fmt(p.技艺[技艺分组(k)][k]);
  文('levels',k+'　你 '+t(人())+'　·　同门 '+t(save.人物.同门)+'（筑基前期）');
  预览('forecast','train',()=>{
    const out=执行典籍(save,who,'practice_skill',研习参数(),['同门']);
    const x=out.研习;
    return x.学员+'预计 +'+fmt(x.实得)+'，练至 '+fmt(x.新值)+'。研习 ×'+fmt(x.研习倍率)+'，指导 ×'+fmt(x.初始效率)+' → ×'+fmt(x.最终效率)+'。'+(out.reason??'');
  });
}
function 行动(name,args){
  const out=典籍操作(name,args);
  save=out.save;
  const x=out.研读??out.抄录??out.研习;
  if(out.抄录?.完成册数) id=x.bookId;
  if($('log').childElementCount===0) $('log').replaceChildren();
  const div=document.createElement('div');
  const title=document.createElement('b');
  title.textContent=x.摘要+(out.研读&&x.实得?x.技艺+' +'+fmt(x.实得):'');
  div.append(title);
  if(out.研读){
    const p=document.createElement('p');
    p.textContent='研读分 '+x.研读分+' ≥ 门槛 '+x.门槛+'。'+收益说明(x);
    div.append(p);
  }
  $('log').prepend(div);
  文('receipt',JSON.stringify({name,args,elapsedSeconds:out.elapsedSeconds,研读:out.研读,抄录:out.抄录,研习:out.研习},null,2));
  step++;
  draw();
}
$('read').onclick=()=>操作(()=>行动('study_book',{step,...选中书目()}));
$('scribe').onclick=()=>操作(()=>行动('scribe_book',写书参数()));
$('train').onclick=()=>操作(()=>行动('practice_skill',研习参数()));
for(const k of ['source','copies']) $(k).oninput=showPrice;
for(const k of ['skill','duration','unit','mode']) $(k).oninput=forecast;
$('add').onclick=()=>操作(()=>{
  入包({name:$('name').value.trim(),realm:$('realm').value,quality:$('quality').value,completeness:$('integrity').valueAsNumber,
    [$('kind').value==='技艺'?'skill':'artType']:$('subject').value});
  $('name').value='';
  $('source').value='copy';
  draw();
});
$('reset').onclick=()=>操作(init);
for(const k of ['level','wisdom','wear','trainWear']) $(k).oninput=()=>操作(draw);
操作(init);
