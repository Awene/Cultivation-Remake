import { 生产辅助项 } from '../../effects/practice.mjs';
import { escape, fmt, icon, tone, effectText, effectRows, toggleWord } from '../../preview/ui.mjs';
import { 场景词条 } from '../../noncombat/scenes.mjs';
import { 创建功法生成器, 功法工具定义, 功法回执, 规范功法词 } from '../generate.mjs';
import { 功法词池, 匹配 } from '../effects.mjs';
import { 大境界, 品质系数 } from '../../balance/prices.mjs';
import { 主动类型, 功法类型, 功法代价项, 阵法维持费 } from '../../combat/arts.mjs';
import { 负面表 } from '../../effects/drawbacks.mjs';
import { 灵根词 } from '../../combat/triggers.mjs';
import { landscape } from '../../equipment/preview/art.mjs';
import { manual } from './manual.mjs';

const $ = id => document.getElementById(id);
const el = $('form').elements;
const labels = 功法工具定义.function.parameters.properties;
const demoSave = {
  人物:{
    玩家:{持有:{功法:['藏锋']},技艺:{战斗类:{炼体:800,御物:200}}},
    林月:{持有:{功法:['灼华']},技艺:{战斗类:{咒法:800,幻术:300}}},
    顾青:{技艺:{战斗类:{御物:800,阵法:200}}},
  },
  功法库:{藏锋:{特殊效果:[{施加状态:'蓄力'}]},灼华:{特殊效果:[{施加状态:'灼烧'}]}},
};
const demoSpecs = [
  {L:3,Q:3,类型:'咒法',五行:'火',关键词:['灼烧','引爆']},
  {L:2,Q:3,类型:'辅助',五行:'木',关键词:['治疗','护盾','高消耗']},
  {L:3,Q:4,类型:'御物',五行:'金',关键词:['蓄力增伤','穿透','燃寿']},
  {L:2,Q:2,类型:'身法',五行:'水',关键词:['闪避','简朴']},
  {L:2,Q:3,类型:'阵法',五行:'土',关键词:['减伤','护盾','攻击范围']},
  {L:1,Q:3,类型:'近身',五行:'金',关键词:['消耗气血','负面','流血']},
  {L:2,Q:3,类型:'幻术',五行:'混沌',关键词:['迷惑','沉默']},
  {L:3,Q:4,类型:'护体',五行:'土',关键词:['灵防','减伤']},
  {L:2,Q:2,类型:'神识',五行:'水',关键词:['蚀灵','无消耗']},
  {L:3,Q:3,类型:'心法',五行:'混沌',关键词:['控制抵抗','聚气']},
  {L:2,Q:3,类型:'阵法',名称:'溪山聚灵阵',五行:'水',关键词:['聚灵']},
];
let uid=0, page=0, tab='all', view='request', current, selection=[], timer;
const record = (spec,fn)=>({id:++uid,spec,result:fn(spec),star:false});
const samples = demoSpecs.map((spec,i)=>record(spec,创建功法生成器({存档:demoSave,随机:()=>[.64,.34,.55,.72,.47,.38,.41,.18,.62,.51,.22][i]})));
const make = 创建功法生成器({存档:demoSave,近期文案:samples.map(x=>x.result.功法)});
const history = [...samples];
const perPage = () => innerWidth<=560?4:innerWidth<=980?3:5;
const list = () => tab==='samples'?samples:tab==='stars'?history.filter(x=>x.star):history;
const fillSelect=(node,options)=>options.forEach(([value,label])=>node.add(new Option(label,value)));
fillSelect(el.L,大境界.map((n,i)=>[i,n+'  ·  L'+i]));
fillSelect(el.Q,Object.keys(品质系数).map((n,i)=>[i,n+'品  ·  Q'+i]));
for(const k of ['类型','倾向'])fillSelect(el[k],[['',k==='倾向'?'不指定':'自动'],...labels[k].enum.map(v=>[v,v])]);
$('elements').innerHTML=['',...labels.五行.enum].map(v=>'<button type="button" data-el="'+v+'" style="'+(v?tone(v):'')+'">'+(v||'自动')+'</button>').join('');
function press(parent,key,value){
  for(const b of $(parent).querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset[key]===value));
}
function chooseElement(v=''){press('elements','el',v)}
$('elements').onclick=e=>{const b=e.target.closest('button');if(b)chooseElement(b.dataset.el)};
const words=()=>[...new Set($('words').value.split(/[\s,，、；;]+/u).filter(Boolean))];
const switches = {high:'高消耗',simple:'简朴',negative:'负面'};
const costs = [...$('cost').options].map(x=>x.value).filter(Boolean);
const flags = new Set([...Object.values(switches), ...costs]);
function validateOptions(){
  const k=el.类型.value;
  const passive=k&&!主动类型.includes(k);
  const zero=el.L.value==='0';
  $('cost').disabled=!!passive;
  $('cost').options[0].textContent=passive?(k==='阵法'?'结阵注灵':'免费运转'):'默认';
  $('cost').options[2].disabled=zero;
  if(passive||zero&&$('cost').value==='消耗气血')$('cost').value='';
  $('high').disabled=!!(passive||zero||['无消耗','燃寿'].includes($('cost').value));
  $('simple').disabled=['幻术','辅助'].includes(k);
  for(const id of ['high','simple'])if($(id).disabled)$(id).checked=false;
  suggestions();
}
const recommend = {
  心法:['研习效率','喂养效率',...生产辅助项,'察觉判定','隐匿判定','参悟减难','参悟所得','排毒效率','修炼速度','双修速度','双修分配比例','双修让利','传功效率','夺灵效率','减耗','控制抵抗','聚气','命中'],身法:['闪避','遁速','逃跑速度','追击速度'],
  护体:['减伤','灵防','反伤','减免'],阵法:['聚灵',...生产辅助项,'伤害','灼烧','减伤','护盾','治疗','攻击范围'],
  神识:['蚀灵','灵穿','沉默','吸血'],近身:['增伤','吸血','流血','蓄力','蓄力增伤','破蓄'],
  御物:['穿透','暴击门槛','缴械','命中','印记','印记增伤'],咒法:['灼烧','引爆','寒霜','灵穿','火灵根'],
  辅助:['治疗','护盾','解控','恢复灵气'],幻术:['迷惑','恐惧','沉默','削弱伤害']
};
function suggestions(){
  const set=words();
  const suggest=recommend[el.类型.value]??['吸血','护盾','蓄力','灼烧','闪避'];
  $('suggestions').innerHTML=suggest.map(k=>'<button type="button" aria-pressed="'+set.includes(k)+'">'+k+'</button>').join('');
}
const change=(names,k)=>toggleWord(names,k,灵根词);
function setWords(names){$('words').value=names.join('、');suggestions()}
$('suggestions').onclick=e=>{if(e.target.matches('button'))setWords(change(words(),e.target.textContent))};
$('words').oninput=suggestions;
for(const control of [el.L,el.类型,$('cost')])control.onchange=validateOptions;
el.类型.addEventListener('change',()=>{
  const type=el.类型.value;
  if(!type)return;
  const pool=功法词池(type,words().find(k=>灵根词.includes(k)),words());
  const costs=负面表.filter(x=>功法代价项(type).includes(x.参数));
  const removed=words().filter(k=>!flags.has(k)&&!(type==='阵法' && ['攻击范围','作用范围','范围','群体'].includes(k))
    && ![...pool,...costs].some(t=>匹配(t,规范功法词(k))));
  if(removed.length){
    setWords(words().filter(k=>!removed.includes(k)));
    notify('已移除不适用于'+type+'的词条　'+removed.join('、'));
  }
});
const optional=['类型','倾向','适配对象','名称','描述'];
function load(spec){
  el.L.value=spec.L; el.Q.value=spec.Q;
  for (const k of optional)el[k].value=spec[k]??'';
  const keys=spec.关键词??[];
  $('cost').value=keys.find(x=>costs.includes(x))??'';
  for (const [id,k] of Object.entries(switches)) $(id).checked=keys.includes(k);
  setWords(keys.filter(k=>!flags.has(k)));chooseElement(spec.五行);
  validateOptions();
  $('more').open=!!(spec.名称||spec.描述);
  $('error').hidden=true;
}
$('reset').onclick=()=>{load({L:2,Q:3});$('count').value='1';notify('已重置生成设置')};
$('form').oninput=()=>$('error').hidden=true;
function read(){
  const spec={L:+el.L.value,Q:+el.Q.value};
  for(const k of optional)if(el[k].value.trim())spec[k]=el[k].value.trim();
  const f=$('elements').querySelector('[aria-pressed=true]').dataset.el;
  if(f)spec.五行=f;
  const keys = new Set(words());
  if($('cost').value)keys.add($('cost').value);
  for(const [id,k] of Object.entries(switches))if($(id).checked)keys.add(k);
  if(keys.size)spec.关键词=[...keys];
  return spec;
}
function notify(text){
  $('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2200);
}
const panorama=landscape();
const tag = a => [a.大境界,a.类型,a.五行+(a.五行==='混沌'?'':'系')];
function costText(a) {
  if (a.消耗) {
    const [k,v]=a.消耗.split(': ');
    return k==='寿命'?'燃寿 '+v+' 年':k+' '+fmt(+v);
  }
  return 主动类型.includes(a.类型)?'无消耗':a.类型==='阵法'?'每轮 '+fmt(阵法维持费(a))+' 灵气':'免费运转';
}
function basics(a){
  return Object.entries(a.基础数值??{}).filter(([,v])=>v>0).map(([k,n])=>
    [k,fmt(n)+(k==='作用范围'?' 个目标':['灵穿','灵防'].includes(k)?'%':'')]);
}
const route=a=>a.类型==='辅助'?'自身或在场队友':a.类型==='幻术'?'敌方 · 幻术对抗':
  a.类型==='阵法'?'合阵注灵 · 充满后下轮生效':主动类型.includes(a.类型)?'主要动作 · 攻击':'持续运转';
function stats(a){
  const rows=basics(a);
  if(!rows.length)rows.push(['特效',a.特殊效果.length+' 条']);
  return '<dl class="values">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
}
const note=(items,title)=>items?.length?'<p class="note">'+title+'　'+escape(items.join('、'))+'</p>':'';
function render(){
  const {功法:a,词条:items,预算:b,未匹配,需外部提供}=current.result;
  const star=current.star?'取消收藏':'收藏功法';
  const locked=current.spec.名称&&current.spec.描述;
  $('hero').innerHTML=panorama+'<div class="plate">'+manual(a,'main')+'</div>'+
    '<div class="description"><div class="eyebrow"><b>'+a.品质+'品</b>'+tag(a).map(t=>'<span>'+t+'</span>').join('')+'</div>'+
    '<h2 class="title">'+escape(a.名称)+'</h2><p class="desc">'+escape(a.描述)+'</p><div class="motion">'+
    '<button id="rewrite" '+(locked?'disabled title="名称与描述均由你指定"':'title="只更换自动生成的名称和描述，保留原成品与全部数值"')+'>'+icon('feather')+'只换文案</button>'+
    '<button id="showProduct" aria-haspopup="dialog">'+icon('book')+'查看成品</button></div></div>'+
    '<button id="fav" title="'+star+'" aria-label="'+star+'" aria-pressed="'+current.star+'">'+icon('star')+'</button>';
  $('showProduct').onclick=openProduct;
  $('fav').onclick=()=>{current.star=!current.star;notify(current.star?'已收藏 '+a.名称:'已取消收藏');render();$('fav').focus({preventScroll:true})};
  $('rewrite').onclick=()=>{
    const result=make.更换文案(current.result,current.spec);
    current={...current,id:++uid,result,star:false};
    history.unshift(current);page=0;tab='all';render();
    $('rewrite').focus({preventScroll:true});notify('数值已保留，原版可在功法一览中查看');
  };
  const split=Math.round(b.基础数值/(b.总额-b.返还)*100);
  const mode=split===75?'简朴':split===50?'均衡':'纯特效';
  const high = b.倍率>1 && !a.消耗?.startsWith('寿命');
  $('basics').innerHTML='<div class="hline"><h2>'+icon('book')+'行功要诀</h2><span class="mode">'+mode+'</span></div>'+
    '<div class="price">'+icon(a.消耗?.startsWith('气血')?'blood':'spark')+'<strong>'+costText(a)+'</strong>'+
    (high?'<small>高消耗 ×'+b.倍率**2+'</small>':'')+'</div>'+
    '<p class="usage">'+route(a)+(a.消耗蓄力?' · 消耗全部蓄力':'')+'</p>'+stats(a);
  $('effects').innerHTML='<div class="hline"><h2>'+icon('layers')+'功法效果</h2><small>'+items.length+' 条</small></div>'+
    effectRows(items)+note(需外部提供,'联动需要')+note(未匹配,'未匹配');
  const fund=b.特效+b.返还;
  $('budget').innerHTML='<div class="hline"><strong>强度预算 <b>'+fmt(b.总额)+'</b></strong><span>预算倍率 ×'+b.倍率+'</span></div>'+
    '<div class="track"><i style="width:'+100*b.基础数值/b.总额+'%"></i><i style="width:'+100*b.特效/b.总额+'%"></i></div>'+
    '<div class="legend"><span>基础 '+fmt(b.基础数值)+' · '+split+'%</span><span>特效 '+fmt(b.特效)+' · '+(100-split)+'%</span>'+
    (b.返还?'<span>负面返还 +'+fmt(b.返还)+'</span>':'')+'<small>特效已用 '+fmt(b.特效已用)+' / '+fmt(fund)+'</small></div>';
  renderShelf();
}
function renderShelf(){
  const items=list(),size=perPage(),pages=Math.max(1,Math.ceil(items.length/size));
  page=Math.min(Math.max(0,page),pages-1);
  $('allCount').textContent=history.length;$('starsCount').textContent=history.filter(r=>r.star).length;
  $('compare').disabled=!items.length;
  $('download').title='导出当前功法的请求、回执和完整成品';
  press('tabs','tab',tab);
  $('prev').disabled=page===0;$('next').disabled=page===pages-1;$('page').textContent=(page+1)+' / '+pages;
  $('shelf').innerHTML=items.slice(page*size,page*size+size).map(({id,result:r,star})=>{
    const a=r.功法;
    return '<button class="tile" data-id="'+id+'" aria-current="'+(current.id===id)+'" title="'+escape(a.名称)+'"><span class="thumb" style="'+tone(a.五行)+'">'+manual(a,'item'+id,true)+'</span>'+
      '<span><strong>'+escape(a.名称)+'</strong><small>'+a.大境界+' · '+a.品质+'品 · '+a.类型+'</small></span>'+(star?'<i class="star">'+icon('star')+'</i>':'')+'</button>';
  }).join('')||'<div class="empty">点亮功法右上角的星标，即可在这里查看收藏。</div>';
}
function showResult(){
  if(innerWidth<=780||$('viewer').getBoundingClientRect().top<0) $('viewer').scrollIntoView({block:'start'});
}
$('form').onsubmit=e=>{
  e.preventDefault();
  try{
    const spec=read();
    const newItems=Array.from({length:+$('count').value},()=>record(spec,make));
    history.unshift(...newItems);
    current=newItems[0];page=0;tab='all';
    $('error').hidden=true;render();showResult();notify('已生成 '+newItems.length+' 门功法');
  }catch(err){$('error').textContent=err.message;$('error').hidden=false;$('error').scrollIntoView({block:'center'})}
};
$('random').onclick=()=>{load({L:el.L.value,Q:el.Q.value});$('form').requestSubmit()};
$('settings').onclick=()=>$('controls').scrollIntoView();
$('gallery').onclick=()=>$('collection').scrollIntoView();
$('reroll').onclick=()=>$('form').requestSubmit();
$('tabs').onclick=e=>{const btn=e.target.closest('button');if(btn){tab=btn.dataset.tab;page=0;renderShelf()}};
$('shelf').onclick=e=>{
  const tile=e.target.closest('button');
  if(!tile)return;
  current=history.find(r=>r.id===+tile.dataset.id);load(current.spec);render();showResult();
};
$('prev').onclick=()=>{page--;renderShelf()};
$('next').onclick=()=>{page++;renderShelf()};
let lastSize=perPage();
window.addEventListener('resize',()=>{if(lastSize!==perPage()){page=Math.floor(lastSize*page/perPage());lastSize=perPage();renderShelf()}});
function modal(picker){
  $('fromData').hidden=picker;
  $('modal').classList.remove('comparing');
  $('compareList').hidden=true;
  $('inspector').hidden=picker;$('picker').hidden=!picker;
  $('modalTitle').textContent=picker?'效果词条库':current.result.功法.名称+' · 工具数据';
  $('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{
  if(e.target!==$('modal'))return;
  const r=$('modal').getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('modal').close();
};
$('compare').onclick=()=>{
  const batch=list();
  $('fromData').hidden=true;
  $('modal').classList.add('comparing');
  $('modalTitle').textContent='批量对照 · '+batch.length+' 门';
  $('inspector').hidden=$('picker').hidden=true;
  $('compareList').hidden=false;
  $('compareList').innerHTML=batch.map(({result:r,id})=>{
    const a=r.功法;
    const essence=[costText(a),...basics(a).map(([k,n])=>k+' '+n)].join('　');
    return '<button data-id="'+id+'"><span><strong>'+escape(a.名称)+'</strong><small>'+[a.大境界,a.品质+'品',a.五行,a.类型].join(' · ')+'</small></span>'+
      '<span class="quote">'+escape(a.描述)+'<span class="smallRow">'+essence+'</span></span><span class="compareStats">'+
      r.词条.map(t=>'<span class="'+(t.类别==='负面'?'penalty':'')+'">'+(t.类别==='负面'?'代价 · ':'')+effectText(t)+'</span>').join('<br>')+'</span></button>';
  }).join('');
  $('modal').showModal();
  $('compareList').scrollTop=0;
};
$('compareList').onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  $('modal').close();
  current=history.find(x=>x.id===+b.dataset.id);
  page=Math.floor(list().indexOf(current)/perPage());
  load(current.spec);render();showResult();
};
function inspect(){
  press('views','view',view);
  $('json').textContent=JSON.stringify({request:current.spec,reply:功法回执(current.result),result:current.result}[view],null,2);
  $('json').scrollTop=0;
}
$('data').onclick=()=>{inspect();modal(false)};
$('views').onclick=e=>{const b=e.target.closest('button');if(b){view=b.dataset.view;inspect()}};
$('copy').onclick=async()=>{
  const s=$('json').textContent;
  let ok=true;
  try{await navigator.clipboard.writeText(s)}catch{
    const range=document.createRange();range.selectNodeContents($('json'));getSelection().removeAllRanges();getSelection().addRange(range);ok=document.execCommand('copy');
  }
  $('copy').textContent=ok?'已复制':'请手动复制';setTimeout(()=>$('copy').innerHTML=icon('copy')+'复制',1600);
};
$('download').onclick=()=>{
  const payload={请求:current.spec,回执:功法回执(current.result),成品:current.result};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  a.download=current.result.功法.名称.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
function choices(){
  const type=el.类型.value;
  const types=type?[type]:功法类型;
  const ts=[...new Map(types.flatMap(t=>功法词池(t)).map(x=>[x.名称,x])).values()];
  const categories=[...labels.倾向.enum.map(k=>[k,ts.filter(t=>t.倾向===k)]),
    ['负面代价',负面表.filter(x=>types.some(t=>功法代价项(t).includes(x.参数)))]];
  if(types.includes('心法'))categories.push(['非战斗判定 · 心法限选一项',场景词条.map(名称=>({名称}))]);
  if(ts.some(t=>t.可附条件))categories.unshift(['使用者灵根',灵根词.map(名称=>({名称}))]);
  $('modalTitle').textContent=(type||'全部')+'效果词条库';
  const q=$('search').value.trim();
  $('picked').innerHTML=selection.map(k=>'<button data-k="'+escape(k)+'">'+escape(k)+' ×</button>').join('');
  $('choices').innerHTML=categories.map(([title,ts])=>{
    const hits=ts.filter(x=>[x.名称,x.触发,x.操作,...x.别名??[]].some(s=>s?.includes(q)));
    if(!hits.length)return '';
    return '<p>'+title+'</p>'+hits.map(x=>'<button data-k="'+escape(x.名称)+'" aria-pressed="'+selection.includes(x.名称)+'" title="'+escape(x.触发==='受到状态前'?'每轮免疫一次'+x.名称.slice(2):x.触发??title)+'">'+escape(x.名称)+'</button>').join('');
  }).join('')||'<p>没有匹配的词条</p>';
}
$('library').onclick=()=>{selection=words();$('search').value='';choices();modal(true);$('choices').scrollTop=0;$('search').focus()};
$('search').oninput=choices;
$('picked').onclick=$('choices').onclick=e=>{const b=e.target.closest('button');if(b){selection=change(selection,b.dataset.k);choices()}};
$('apply').onclick=()=>{setWords(selection);$('modal').close()};
// 翻页只浏览已有成品，确认载入时才回填设置。
let book=[], cursor=0;
const scene=landscape().replaceAll('id="','id="folio-').replaceAll('url(#','url(#folio-');
function paintProduct(){
  const {功法:a,词条}=book[cursor].result;
  $('folio').innerHTML='<div class="painting">'+scene+
    '<div class="bookTitle">功法图鉴</div><div class="artifact">'+manual(a,'folioArt')+'</div>'+
    '<div class="elementsTitle">'+costText(a)+'</div></div>'+
    '<div class="parchment"><div class="rank"><b>'+a.品质+'品</b>'+tag(a).join(' · ')+'</div>'+
    '<h2>'+escape(a.名称)+'</h2><p class="flavor">'+escape(a.描述)+'</p>'+
    '<div class="motion">'+route(a)+(a.消耗蓄力?' · 消耗全部蓄力':'')+'</div>'+stats(a)+
    '<div class="rule">功法效果</div>'+effectRows(词条)+'</div>';
  $('folioIndex').textContent=(cursor+1)+' / '+book.length;
  $('backItem').disabled=$('nextItem').disabled=book.length<2;
  $('folio').scrollTop=0;
}
function openProduct(){
  const group=list();
  book=group.includes(current)?group:history;
  cursor=book.indexOf(current);
  paintProduct();
  $('product').showModal();
}
function turn(step){
  cursor=(cursor+step+book.length)%book.length;
  paintProduct();
}
$('fromData').onclick=()=>{$('modal').close();openProduct()};
$('closeProduct').onclick=()=>$('product').close();
$('product').onclick=e=>{if(e.target===$('product'))$('product').close()};
$('backItem').onclick=()=>turn(-1);
$('nextItem').onclick=()=>turn(1);
$('product').onkeydown=e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();turn(e.key==='ArrowRight'?1:-1);
  }
};
$('chooseItem').onclick=()=>{
  $('product').close();
  current=book[cursor];
  if(!list().includes(current))tab='all';
  page=Math.floor(list().indexOf(current)/perPage());
  load(current.spec);render();showResult();
  $('showProduct').focus({preventScroll:true});
};
const showcase=location.hash==='#product';
current=samples[0];load(current.spec);render();
if(showcase)openProduct();
