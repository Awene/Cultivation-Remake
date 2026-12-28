import { escape, fmt, icon, colors, tone, effectText, effectRows, toggleWord } from '../../preview/ui.mjs';
import { 灵根词 } from '../../combat/triggers.mjs';
import { 创建装备生成器, 装备工具定义, 装备回执 } from '../generate.mjs';
import { 大境界, 品质系数 } from '../../balance/prices.mjs';
import { 模板 } from '../../effects/catalog.mjs';
import { 外形 } from '../appearances.mjs';
import { 子类模板 } from '../types.mjs';
import { 负面表 } from '../../effects/drawbacks.mjs';
import { illustration, landscape } from './art.mjs';

const $ = id => document.getElementById(id);
const el = $('form').elements;
const labels = 装备工具定义.function.parameters.properties;
const demoSave = {
  人物:{玩家:{持有:{功法:['藏锋']}},林月:{持有:{功法:['灼华']}},顾青:{出战配置:{类别:'灵兽'}}},
  功法库:{藏锋:{消耗蓄力:'全部',特殊效果:[{获得蓄力:1}]},灼华:{特殊效果:[{施加状态:'灼烧'}]}},
};
const demoSpecs=[
  {L:2,Q:3,五行:'水',位置:'武器',子类:'刀剑',关键词:['吸血','流血']},
  {L:2,Q:3,五行:'木',位置:'饰品',子类:'佩饰',关键词:['阻止中毒','控制抵抗']},
  {L:3,Q:4,五行:'水',子类:'幡类',名称:'万魂幡',适配对象:'顾青',关键词:['灵兽增伤','灵兽回灵']},
  {L:2,Q:3,五行:'金',子类:'奇门',名称:'流光双环',关键词:['缴械','命中']},
  {L:3,Q:3,五行:'金',位置:'足部',子类:'刀剑',名称:'踏雪穿云',描述:'一双黑色高跟鞋，细跟用玄铁打成。鞋底与细跟铸成一体，一道刃线从跟尖延向足弓。',倾向:'进攻',关键词:['穿透','暴击倍率'],攻击动作:{近身:'以鞋跟踢刺'}},
  {L:3,Q:4,五行:'木',子类:'乐器',倾向:'辅助',关键词:['神识']},
  {L:2,Q:3,五行:'混沌',子类:'盾牌',关键词:['格挡','气血','蓄力','负面']},
  {L:2,Q:2,五行:'土',位置:'武器',子类:'重器',名称:'乾坤百纳柜',描述:'一座沉重的红木衣柜，柜门上还贴着两张褪色的年画。两扇门一合，画里的门神便齐齐转过脸来。',关键词:['眩晕'],攻击动作:{御物:'驱使衣柜凌空砸落'}},
  {L:2,Q:3,五行:'木',位置:'饰品',子类:'佩饰',名称:'明心佩',关键词:['参悟减难','参悟所得']},
  {L:2,Q:3,五行:'木',位置:'饰品',子类:'佩饰',名称:'知微佩',关键词:['研习效率']},
  {L:2,Q:2,五行:'木',位置:'饰品',子类:'戒指',名称:'百兽戒',关键词:['喂养效率']},
  {L:2,Q:1,五行:'水',位置:'饰品',子类:'佩饰',名称:'分阵佩',关键词:['破解阵法判定']},
  {L:2,Q:3,五行:'水',位置:'饰品',子类:'佩饰',名称:'凝露玉佩',关键词:['修炼速度']},
  {L:2,Q:3,五行:'木',位置:'饰品',子类:'佩饰',名称:'清蕴佩',关键词:['排毒效率']},
  {L:2,Q:3,五行:'金',位置:'饰品',子类:'戒指',名称:'摄灵戒',关键词:['夺灵效率']},
  {L:2,Q:3,五行:'木',位置:'内衣',子类:'常服',关键词:['双修速度']},
  {L:2,Q:3,五行:'水',位置:'袜装',子类:'常服',关键词:['双修分配比例']},
];
let uid=0, page=0, tab='all', view='request', current, selection=[], timer;
const make = 创建装备生成器({存档:demoSave});
const record = (spec,fn=make)=>({id:++uid,spec,result:fn(spec),star:false});
const samples = demoSpecs.map((spec,i)=>record(spec,创建装备生成器({存档:demoSave,随机:()=>[.01,.42,.06,.18,.33,.10,.8,.5][i]??.22})));
const history = [...samples];
const perPage = () => innerWidth<=560?4:innerWidth<=980?3:5;
const list = () => tab==='samples'?samples:tab==='stars'?history.filter(x=>x.star):history;
const fillSelect=(node,options)=>options.forEach(([value,label])=>node.add(new Option(label,value)));
fillSelect(el.L,大境界.map((n,i)=>[i,n+'  ·  L'+i]));
fillSelect(el.Q,Object.keys(品质系数).map((n,i)=>[i,n+'品  ·  Q'+i]));
for(const k of ['位置','子类','倾向'])fillSelect(el[k],[['',k==='倾向'?'不指定':'自动'],...labels[k].enum.map(v=>[v,v])]);
function showForms(){
  const k=el.子类.value, forms=$('forms');
  forms.hidden=子类模板[k]?.默认!=='武器'||!!(el.位置.value&&el.位置.value!=='武器');
  forms.textContent=forms.hidden?'':(k==='幡类'?'偏好灵兽联动。':'')+'可用外形有'+外形[k].map(row=>row[0]).join('、')+'。';
}
el.位置.onchange=el.子类.onchange=showForms;
$('elements').innerHTML=['',...labels.五行.enum].map(v=>'<button type="button" data-el="'+v+'" style="'+(v?tone(v):'')+'">'+(v||'自动')+'</button>').join('');
function press(parent,key,value){
  for(const b of $(parent).querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset[key]===value));
}
function chooseElement(v=''){press('elements','el',v)}
$('elements').onclick=e=>{const b=e.target.closest('button');if(b)chooseElement(b.dataset.el)};
const words=()=>[...new Set($('words').value.split(/[\s,，、；;]+/u).filter(Boolean))];
function suggestions(){
  const set=words();
  $('suggestions').innerHTML=['吸血','格挡','蓄力','灼烧','负面'].map(k=>'<button type="button" aria-pressed="'+set.includes(k)+'">'+k+'</button>').join('');
}
const change=(names,k)=>toggleWord(names,k,['低血',...灵根词]);
function setWords(names){$('words').value=names.join('、');suggestions()}
$('suggestions').onclick=e=>{if(e.target.matches('button'))setWords(change(words(),e.target.textContent))};
$('words').oninput=suggestions;
$('use').onchange=()=>$('motions').hidden=$('use').value!=='custom';
function load(spec){
  el.L.value=spec.L; el.Q.value=spec.Q;
  for(const k of ['位置','子类','倾向','适配对象','名称','描述']) el[k].value=spec[k]??'';
  showForms();
  setWords(spec.关键词??[]);
  chooseElement(spec.五行);
  const a=spec.攻击动作;
  $('use').value=a?Object.keys(a).length?'custom':'none':'auto';
  for(const k of ['近身','御物'])el[k].value=a?.[k]??'';
  $('use').onchange();
  $('more').open=!!(spec.名称||spec.描述||a);
  $('error').hidden=true;
}
$('reset').onclick=()=>{load({L:2,Q:3});$('count').value='1';notify('已重置条件，点击生成可随机抽取')};
$('form').oninput=()=>$('error').hidden=true;
function read(){
  const spec={L:+el.L.value,Q:+el.Q.value};
  for(const k of ['位置','子类','倾向','适配对象','名称','描述']) if(el[k].value.trim()) spec[k]=el[k].value.trim();
  const f=$('elements').querySelector('[aria-pressed=true]').dataset.el;
  if(f)spec.五行=f;
  if(words().length)spec.关键词=words();
  if($('use').value==='none')spec.攻击动作={};
  if($('use').value==='custom'){
    spec.攻击动作={};
    for(const k of ['近身','御物'])if(el[k].value.trim())spec.攻击动作[k]=el[k].value.trim();
    if(!Object.keys(spec.攻击动作).length)throw Error('请填写近身或御物动作，或选择禁止攻击。');
  }
  return spec;
}
function notify(text){
  $('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2200);
}
function motions(a){
  return Object.entries(a.攻击动作??{}).map(([m,v])=>'<span><em>'+m+'</em>'+escape(v)+'</span>').join('');
}
function render(){
  const {装备:a,五行:k,词条:items,预算:b,模式,未匹配,需外部提供}=current.result;
  const act=motions(a);
  const star=current.star?'取消收藏':'收藏装备';
  $('hero').innerHTML=landscape()+'<div class="plate" title="装备示意图">'+illustration(a,colors[k],'main')+'</div>'+
    '<div class="description"><div class="eyebrow"><b>'+a.品质+'品</b><span>'+a.大境界+'</span><span>'+a.类型+'</span><span>'+a.子类+'</span><span>'+k+(k==='混沌'?'':'系')+'</span></div>'+
    '<h2 class="title">'+escape(a.名称)+'</h2><p class="desc">'+escape(a.描述)+'</p><div class="motion">'+(act||'<span><em>被动</em>无攻击动作</span>')+
    '<button id="showProduct" aria-haspopup="dialog">'+icon('book')+'查看成品</button></div></div>'+
    '<button id="fav" title="'+star+'" aria-label="'+star+'" aria-pressed="'+current.star+'">'+icon('star')+'</button>';
  $('showProduct').onclick=openProduct;
  $('fav').onclick=()=>{current.star=!current.star;notify(current.star?'已收藏 '+a.名称:'已取消收藏');render();$('fav').focus({preventScroll:true})};
  const parts=Object.entries(a.五行精华), max=Math.max(...parts.map(([,n])=>n));
  const sum=parts.reduce((t,[,n])=>t+n,0);
  $('essence').innerHTML='<div class="hline"><h2>'+icon('pentagon')+'五行精华</h2><small>合计 '+fmt(sum)+'</small></div>'+
    parts.map(([name,n])=>'<div class="essrow" style="'+tone(name)+'"><b>'+name+'</b><div class="track" title="占比 '+(n/sum*100).toFixed(1)+'%"><i style="width:'+n/max*100+'%"></i></div><output>'+fmt(n)+'</output></div>').join('');
  const note=(list,title)=>list?.length?'<p class="note">'+title+'　'+escape(list.join('、'))+'</p>':'';
  $('effects').innerHTML='<div class="hline"><h2>'+icon('layers')+'装备词条</h2><span class="mode">'+模式+'生成</span></div>'+effectRows(items)+note(需外部提供,'需外部提供')+note(未匹配,'未匹配');
  $('budget').innerHTML='<strong>效果预算</strong><span>已用 '+fmt(b.已用)+' / '+fmt(b.总额)+'</span>'+
    '<div class="track"><i style="width:'+Math.min(100,b.已用/b.总额*100)+'%"></i></div>'+(b.返还?'<span class="refund">含返还 +'+fmt(b.返还)+'</span>':'')+'<span>剩余 '+fmt(b.剩余)+'</span>';
  renderShelf();
}
function renderShelf(){
  const items=list(),size=perPage(),pages=Math.max(1,Math.ceil(items.length/size));
  page=Math.min(Math.max(0,page),pages-1);
  $('allCount').textContent=history.length;$('starsCount').textContent=history.filter(r=>r.star).length;
  $('compare').disabled=!items.length;
  $('download').title='导出当前装备的请求、回执和完整成品';
  press('tabs','tab',tab);
  $('prev').disabled=page===0;$('next').disabled=page===pages-1;$('page').textContent=(page+1)+' / '+pages;
  $('shelf').innerHTML=items.slice(page*size,page*size+size).map(({id,result:r,star})=>{
    const a=r.装备;
    return '<button class="tile" data-id="'+id+'" aria-current="'+(current.id===id)+'" title="'+escape(a.名称)+'"><span class="thumb" style="'+tone(r.五行)+'">'+illustration(a,colors[r.五行],'item'+id,true)+'</span>'+
      '<span><strong>'+escape(a.名称)+'</strong><small>'+a.大境界+' · '+a.品质+'品 · '+a.子类+'</small></span>'+(star?'<i class="star">'+icon('star')+'</i>':'')+'</button>';
  }).join('')||'<div class="empty">点亮装备右上角的星标，即可在这里查看收藏。</div>';
}
function showResult(){
  if(innerWidth<=780||$('viewer').getBoundingClientRect().top<0) $('viewer').scrollIntoView({block:'start'});
}
$('form').onsubmit=e=>{
  e.preventDefault();
  try{
    const spec=read();
    const newItems=Array.from({length:+$('count').value},()=>record(spec));
    history.unshift(...newItems);
    current=newItems[0];page=0;tab='all';
    $('error').hidden=true;render();showResult();notify('已生成 '+newItems.length+' 件装备');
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
  $('modalTitle').textContent=picker?'效果词条库':current.result.装备.名称+' · 工具数据';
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
  $('modalTitle').textContent='批量对照 · '+batch.length+' 件';
  $('inspector').hidden=$('picker').hidden=true;
  $('compareList').hidden=false;
  $('compareList').innerHTML=batch.map(({result:r,id})=>{
    const a=r.装备;
    const essence=Object.entries(a.五行精华).map(([k,n])=>k+' '+fmt(n)).join('　');
    return '<button data-id="'+id+'"><span><strong>'+escape(a.名称)+'</strong><small>'+[a.大境界,a.品质+'品',r.五行,a.子类].join(' · ')+'</small></span>'+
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
  $('json').textContent=JSON.stringify({request:current.spec,reply:装备回执(current.result),result:current.result}[view],null,2);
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
  const payload={请求:current.spec,回执:装备回执(current.result),成品:current.result};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  a.download=current.result.装备.名称.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
const categories=[
  ['组合线索',['格挡','气血','灵气','蓄力','低血','护盾','闪避','灵兽','负面'].map(名称=>({名称}))],
  ['使用者灵根',灵根词.map(名称=>({名称}))],
  ...labels.倾向.enum.map(k=>[k,模板.filter(t=>t.倾向===k&&t.编号!=='P51')]),
  ['负面代价',负面表],
  ['非战斗判定 · 限选一项',模板.filter(t=>t.编号==='P51')]
];
function choices(){
  const q=$('search').value.trim().replace(/^灵宠/,'灵兽');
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
  const {装备:a,五行:k,词条}=book[cursor].result;
  const action=motions(a);
  const max=Math.max(...Object.values(a.五行精华)), large=max>=1000;
  const values=Object.entries(a.五行精华).map(([name,n])=>
    '<span style="'+tone(name)+'"><b>'+name+'</b>'+
    (large?'<i><i style="width:'+n/max*100+'%"></i></i>':'')+'<output>'+fmt(n)+'</output></span>').join('');
  $('folio').innerHTML='<div class="painting">'+scene+
    '<div class="bookTitle">成品图鉴</div><div class="artifact">'+illustration(a,colors[k],'folioArt')+'</div>'+
    '<div class="elementsTitle">五行精华</div><div class="orbs'+(large?' detailed':'')+'">'+values+'</div></div>'+
    '<div class="parchment"><div class="rank"><b>'+a.品质+'品</b>'+[a.大境界,a.类型,a.子类,k+(k==='混沌'?'':'系')].join(' · ')+'</div>'+
    '<h2>'+escape(a.名称)+'</h2><p class="flavor">'+escape(a.描述)+'</p>'+
    (action?'<div class="motion">'+action+'</div>':'')+
    '<div class="rule">装备效果</div>'+effectRows(词条)+'</div>';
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
current=samples[showcase?1:0];load(current.spec);render();
if(showcase)openProduct();
