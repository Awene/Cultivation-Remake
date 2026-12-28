import { bindPickers, choiceField } from './picker.mjs';
import { realmTrigger, chooseRealm } from './realm.mjs';
import { openGlass } from './glass.mjs';
import { bindScroll, bindPaging, seal } from './scroll.mjs';
import { mountAtlas, loadAtlasData } from './atlas.mjs';
import { createAtmosphere } from './atmosphere.mjs';
import { newBasket, restoreBasket, suppliesCost, suppliesLabel, supplyDefinitions } from './loadout.mjs';
import { renderSupplies, handleSupply, renderSupplySummary, editSupply } from './supplies.mjs';
import { 创建样本, 字段, 境界项, 随机姓名 } from '../../lib/character/profile/model.mjs';
import { 种族表 } from '../../lib/character/races.mjs';

import { gradeCost, rootTitle, rootSpecial, spiritualRoot, raceSlip, raceNote, inscription, bodyPanel, bodyDetail, fiveLine,
  stats, foundationSeal, foundationRecord, legacyBody, rollBody, checkBody, designBody } from './foundation.mjs';
import { icon, coin, orbit, brush, moonPhase } from './icons.mjs';

// 预览从本地读取既有的浏览器数据包，离线导出时直接嵌入。
const embedded=/*PREVIEW*/null;
const graph=embedded?.places ?? (await (await fetch('../../data/fanjie_graph.json')).json()).nodes;
const places=graph.filter(n=>!n.hidden).sort((a,b)=>a.id.localeCompare(b.id));
const painting={
  vista:'月下问道/画稿/镜湖问月.webp',snow:'月下问道/画稿/雪谷巡山.webp',inn:'月下问道/画稿/萍水仙缘.webp',
  male:'朱砂开局/画稿/男剑修.webp',female:'朱砂开局/画稿/女剑修.webp',
  cover:'朱砂开局/画稿/封面.webp',jade:'雪谷三式/画稿/玉阙.png',
  ascent:'月下问道/画稿/问道路.webp',sky:'月下问道/画稿/观星台.webp',
  cloud:'朱砂开局/画稿/云山.webp'
};
const images=new Map();
function art(id){
  if(images.has(id))return images.get(id);
  let src;
  if(embedded?.art[id]){
    const [type,b64]=embedded.art[id];
    src=URL.createObjectURL(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type}));
  }else if(painting[id])src='../../../../doc/美术/'+painting[id];
  else if(embedded)src=embedded.landscapes+id+'.webp';
  else src='../../../../map/'+id.slice(7,9)+'_'+getPlace(id).domain+'/风物/'+id+'.webp';
  images.set(id,src);
  return src;
}
const figure=sex=>art(sex?'female':'male');


const $=s=>document.getElementById(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const fmt=x=>Number(x).toLocaleString('zh-CN');

const names=['封面','环境检查','难度选择','先天根基','出生地','开局故事','初始资材','确认'];
const degree=[
  ['仙缘汇聚','缘','天命眷顾',40,'灵根体质，尽可随心。'],
  ['小道悠游','逸','轻松体验',30,'资粮丰厚，从容访道。'],
  ['寻常修行','常','标准体验',20,'量入为出，步步修行。'],
  ['砺心问道','砺','挑战体验',12,'根骨与资粮，须有取舍。'],
  ['逆天改命','逆','极限体验',6,'囊中物少，凭一技立身。'],
  ['鸿濛归零','空','白手起家',0,'不取额外资粮，白手入道。']
];
const elements=字段.五行倾向.enum;
const freeRoots=()=>['金','木','水','火'];
const newChoices=()=>({level:2,roots:freeRoots(),body:legacyBody('凡骨'),bodyText:'',points:null,bodySeed:50,mortalRoot:'',mutation:'',basket:newBasket()});
const allowance=()=>degree[s.level][3];
const rootPrices={五灵根:0,四灵根:0,三灵根:3,双灵根:6,单灵根:10,混沌灵根:12,无灵根:0};
const rootCost=()=>rootPrices[s.roots.includes('混沌')?'混沌灵根':spiritualRoot(s).品阶];
const goodsCost=()=>suppliesCost(s.basket);
const used=()=>rootCost()+gradeCost(s.body.品阶)+goodsCost();
const left=()=>allowance()-used();
const rootLabel=()=>rootTitle(s);
const goodsLabel=()=>suppliesLabel(s.basket);
const stages=['初入仙途','环境检查','选择难度','先天根基','选择出生地','开局故事','初始资材','确认开局'];

const stories=[
  {name:'雪谷巡山',tag:'雪谷样例',id:'loc_fj_04_001',spot:'剑麓外山雪谷',date:[7217,12,6,'申时',6600],text:'冬末，你随飞雪剑脉脉主韩映雪沿东线巡山。刚转过冰崖，石阶上便横出一名绿衫修士。袖口的鹿纹在风里一闪，一面灵盾已封住去路。'},
  {name:'萍水仙缘',tag:'散修出身',id:'loc_fj_04_005',spot:'城中客店',date:[7156,11,12,'酉时',0],text:'与你拼桌的修士摊开一张旧图，托你辨一辨上面的地名。你认出了巷口那棵槐树。图上朱笔圈出的院子，早已封门多年。'},
  {name:'自由开局',tag:'自拟',id:'loc_fj_04_004',spot:'码头',date:[7217,1,1,'辰时',0],text:'薄雾散去，第一艘商船靠了岸。你提起行囊，沿石阶走进晨光里。'}
];
const presets=[
  {name:'沈青舟',sex:0,yin:null,yang:true,race:'人族',origin:'',background:'自幼拜入山门，随师门弟子在雪谷巡山。',L:4,elem:'水',seed:409,power:'强大',fight:['御物','咒法'],craft:[],flavor:'寒霜、穿透',story:0},
  {name:'陆长青',sex:0,yin:null,yang:true,race:'人族',origin:'',background:'',L:1,elem:'金',seed:50,power:'普通',fight:['御物'],craft:['制符'],flavor:'',story:1},
  {name:'林晚棠',sex:1,yin:true,yang:null,race:'人族',origin:'',background:'在药铺长大，常随家人进山采药。',L:0,elem:'木',seed:9,power:'入门',fight:['炼体'],craft:['医术','培育'],flavor:'',story:2}
];


$('library').innerHTML=icon('scroll')+'<span>开局预设</span>';
let step=0,s,sample,error='',timer,search='',night=false;
const getPlace=id=>places.find(p=>p.id===id);
const realm=()=>境界项.find(([L])=>L===s.L)[1];
const loc=()=>getPlace(s.loc);
function theme(dark){
  night=dark;
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('theme').innerHTML=icon(dark?'day':'night')+'<span>'+(dark?'日间':'夜间')+'</span>';
  $('theme').setAttribute('aria-label',dark?'切换至日间模式':'切换至夜间模式');
  try{localStorage.setItem('remake-moon-opening-theme',dark?'dark':'light')}catch{}
}
try{night=localStorage.getItem('remake-moon-opening-theme')==='dark'}catch{}
theme(night);
function preset(i){
  s={appearance:'',...structuredClone(presets[i]),...newChoices(),bodySeed:presets[i].seed};
  const a=stories[s.story];
  Object.assign(s,{loc:a.id,spot:'',prose:a.text});
  if(i===2)Object.assign(s,{loc:'loc_fj_04_005',spot:'药铺门前',prose:'晨雾还压在檐下，药铺的门刚卸了一扇。你把今早采来的草药铺在竹筛里，听见街口有人急声唤医。'});
  if(i===0)Object.assign(s,{loc:'loc_fj_04_002',spot:'',roots:['水'],body:legacyBody('先天剑体')});
   search='';
}

function request(){
  const r={姓名:s.name.trim()||'无名',种族:s.race,L:s.L,体质:s.body,同阶实力:s.power,元阴:s.yin,元阳:s.yang,
    生平:['独行'],
    战斗倾向:s.L?s.fight:['炼体'],生产倾向:s.craft};
  if(s.origin.trim()&&种族表[s.race].length)r.原身=s.origin.trim();
  if(s.L){ r.五行倾向=s.roots[0]; if(s.flavor)r.关键词=s.flavor.split('、'); }
  return r;
}
function calculate(){
  error='';
  try { sample=创建样本(request(),s.seed); }
  catch(e){error=e.message;sample=null;}
}
const notice=$('notice');
function toast(t){
  (modal.open?modal:document.body).append(notice);
  notice.textContent=t; notice.classList.add('show');
  clearTimeout(timer);timer=setTimeout(()=>notice.classList.remove('show'),2900);
}
const btn=(a,t,v='',cls='',tip='')=>'<button data-a="'+a+'" data-v="'+esc(v)+'" class="'+cls+'" '+(tip?'title="'+esc(tip)+'"':'')+'>'+t+'</button>';
const label=(text,aside='')=>'<div class="label"><b>'+text+'</b>'+aside+'</div>';
const field=(id,text,value,len=24,tip='')=>'<input aria-label="'+text+'" autocomplete="off" data-f="'+id+'" value="'+esc(value)+'" maxlength="'+len+'" placeholder="'+esc(tip)+'">';
const group=(key,options,n,cls='',render=k=>esc(k))=>'<div class="choices '+cls+'" style="--n:'+n+'">'+options.map((k,i)=>{
  const multi=Array.isArray(s[key]), pos=multi?s[key].indexOf(k):-1, active=multi?pos>=0:s[key]===(key==='sex'?Number(k):k);
  return '<button class="choice" aria-pressed="'+active+'" data-a="pick" data-k="'+key+'" data-v="'+esc(k)+'">'+render(k,i)+(active?(multi?'<small>'+(pos+1)+'</small>':'<i>'+icon('check')+'</i>'):'')+'</button>';
}).join('')+'</div>';

function skills(){
  return '<div>'+label('同阶实力','<small>仅供推演修习</small>')+group('power',字段.同阶实力.enum.filter(x=>x!=='致命'),3)+'</div>'+
    (s.L?'<div>'+label('战斗倾向','<small>按选取顺序由主至次</small>')+group('fight',字段.战斗倾向.items.enum,3)+'</div>':'<div class="info">凡人先以炼体打下根基。</div>')+
    '<div>'+label('生产倾向','<small>可多选，也可留空</small>')+group('craft',字段.生产倾向.items.enum,3)+'</div>'+
    (s.L?'<div>'+label('功法偏好')+choiceField('flavor','功法偏好',[['','自然搭配','阴阳'],['寒霜、穿透','寒霜、穿透','sword'],['灼烧、引爆','灼烧、引爆','魔族'],['吸血、回血护盾','吸血、回血护盾','灵族']],s.flavor,false)+'</div>':'')+
    (sample?.功法.length?'<div>'+label('试算功法')+'<div class="items">'+sample.功法.map(x=>
      '<details><summary><span>'+x.定义.类型+'</span><b>'+esc(x.定义.名称)+'</b><span>'+x.定义.品质+'品</span>'+icon('select')+'</summary><p>'+esc(x.定义.描述)+'</p></details>').join('')+
      '</div></div>'+btn('roll',icon('refresh')+'重新推演功法','','light'):'');
}

function dateText(){
  const [y,m,d,h,sec]=stories[s.story].date;
  return y+'年'+m+'月'+d+'日　'+h+(sec?'末':'');
}

function budget(){
  if(step<2)return '';
  const balance=left()<0?'<span>超出预算</span><strong>'+(-left())+'</strong><small>点</small>':
    '<span>剩余点数</span><strong>'+left()+'</strong><small>/ '+allowance()+'</small>';
  return btn('budget',balance+icon('select'),'','budget'+(left()<0?' over':''));
}
function breakdown(){
  const entries=[['难度 · '+degree[s.level][0],allowance()],['灵根 · '+rootLabel(),-rootCost()],
    ['体质 · '+s.body.名称,-gradeCost(s.body.品阶)],['资材 · '+goodsLabel(),-goodsCost()],['剩余点数',left()]];
  const back=btn('close','返回','','light');
  const actions=left()<0?'<div class="pair">'+back+btn('clear','恢复零点配置','','light')+'</div>':back;
  open('开局预算','<div class="bill">'+entries.map(([k,v])=>'<p><span>'+esc(k)+'</span><b>'+v+' 点</b></p>').join('')+'</div>'+actions);
}
function difficulty(){
  return '<p class="sub">难度越低，分给灵根、体质和资材的点数越多。</p>'+
    '<div class="levels">'+degree.map(([name,seal,tag,pts,info],i)=>
      '<button data-a="level" data-v="'+i+'" aria-pressed="'+(s.level===i)+'" class="level">'+moonPhase(i)+
      '<b>'+name+'</b><span>'+tag+'</span><em>'+pts+' <small>点</small></em></button>').join('')+'</div>';
}
// 仅 null 表示没有该性征，false 仍然代表有此性征。特殊组合沿用上一次选择的立绘。
function sexLabel(c){
  return c.yin===null?(c.yang===null?'无性征':'男'):(c.yang===null?'女':'双性人');
}
function syncPortrait(c){
  if(sexLabel(c)==='女')c.sex=1;
  if(sexLabel(c)==='男')c.sex=0;
}
function identityPanel(){
  const sex=sexLabel(s),special=sex.length>1;
  return '<div class="choices" aria-label="性别">'+[1,0].map(v=>
    '<button data-a="pick" data-k="sex" data-v="'+v+'" aria-pressed="'+(!special&&v===s.sex)+'"><i class="portrait"><img src="'+figure(v)+'" alt=""></i><span>'+(v?'女':'男')+'</span></button>').join('')+
    '<button class="traitSwitch" data-a="sexSettings" title="性征设置 · 外貌描述" aria-label="性征设置，当前'+sex+'" aria-pressed="'+special+'">'+
    icon('阴阳')+(special?'<small>'+sex+'</small>':'')+'</button></div><div class="identity"><div class="name">'+field('name','姓名',s.name,10,'留下姓名')+btn('dice',icon('dice'),'','','随机姓名')+
    '</div>'+realmTrigger(s.L)+'</div>';
}
const subtitle=(t,hint)=>'<div class="label"><h2>'+t+'</h2>'+hint+'</div>';
function foundation(){
  const races='<section class="lineage">'+subtitle('种族','<span id="bias">'+raceNote(s.race)+'</span>')+
    '<div class="races">'+字段.种族.enum.map(k=>'<button data-a="pick" data-k="race" data-v="'+k+'" aria-pressed="'+(s.race===k)+'">'+icon(k)+k+'</button>').join('')+'</div>'+
    '<div id="raceSlip" aria-live="polite">'+raceSlip(s,field)+'</div></section>';
  const support='<div class="support"><span>'+esc(rootTitle(s,false).replace(' · ','　'))+'</span><b>'+rootCost()+' 点</b>'+
    btn('guide',icon('help'),'','','灵根点数规则')+'</div>';
  const special=rootSpecial(s);
  const mortal=s.L?'':'<div class="mortal"><button data-a="mortal" data-v="无灵根" aria-pressed="'+!!special+'">无灵根</button></div>';
  const variation=!special&&s.roots.length===1;
  const roots='<section class="roots">'+subtitle('灵根',support)+'<div class="stars">'+orbit+
    elements.map(e=>'<button data-a="element" data-v="'+e+'" aria-label="'+e+'灵根" aria-pressed="'+(!special&&s.roots.includes(e))+'" class="element">'+coin(e)+'<span>'+e+'</span></button>').join('')+
    '</div><div class="rootInk">'+mortal+(variation?
      inscription('变异名',field('mutation','灵根变异名',s.mutation,16,'选填，如'+({金:'剑金',木:'青藤',水:'寒冰',火:'紫焰',土:'玄岩',混沌:'太初'}[s.roots[0]])+'灵根')):
      '<span>'+(special?'点选五行可重新择定灵根':s.roots.length===5?'五行俱全，常法打坐速度为四灵根的两成。':'仅留一种五行，可自拟变异名。')+'</span>')+'</div></section>';
  const body='<section class="physique">'+subtitle('体质','<div class="bodyOps">'+btn('rebody',icon('dice')+'随机','','quiet','按当前品阶重新生成体质和五维')+
    btn('designer',icon('edit')+'自创','','quiet','分配先天点数与常驻词条')+'</div>')+bodyPanel(s,art,esc)+'</section>';
  return races+roots+body;
}
const originMemory=new WeakMap();
function revealLine(el){
  if(!motion.enabled()||!el)return;
  el.animate([{opacity:0,transform:'translateX(-14px)',clipPath:'inset(0 100% 0 0)'},
    {opacity:1,transform:'none',clipPath:'inset(0 0 0 0)'}],{duration:390,easing:'cubic-bezier(.19,.72,.16,1)'});
}
function changeRace(race){
  if(s.race!==race){
    if(!originMemory.has(s))originMemory.set(s,new Map());
    const remembered=originMemory.get(s);
    remembered.set(s.race,s.origin);
    s.race=race;
    s.origin=remembered.get(race)??'';
    for(const b of document.querySelectorAll('.races button'))b.setAttribute('aria-pressed',b.dataset.v===race);
    $('bias').textContent=raceNote(race);
    $('raceSlip').innerHTML=raceSlip(s,field);
    if(!s.points)document.querySelector('.physique .five').outerHTML=fiveLine(stats(s),s.body.品阶);
  }
  revealLine($('raceSlip').firstElementChild);
}
let designer;
function refreshBody(){
  render();
  revealLine(document.querySelector('.bodyResult'));
}
function guide(){
  open('灵根点数','<div class="bill">'+Object.entries(rootPrices).map(([k,n])=>'<p>'+k+'<b>'+n+' 点</b></p>').join('')+'</div><p class="note">金木水火土可选一至五种，混沌单独选择。五灵根可以手选，常法打坐速度为四灵根的两成。单灵根可另取变异名，不加点数。仅凡人可选「无灵根」，不消耗点数。</p>');
}
function sexSettings(){
  const row=(k,label)=>'<div class="traitRow" role="group" aria-label="'+label+'"><b>'+label+'</b>'+
    [[true,'保有'],[false,'已失'],[null,'无']].map(([v,t])=>'<button data-a="traitState" data-k="'+k+'" data-v="'+v+'" aria-pressed="'+(s[k]===v)+'">'+t+'</button>').join('')+'</div>';
  open('性征设置','<div class="traitStatus">'+icon('阴阳')+'<b aria-live="polite" id="sexStatus">'+sexLabel(s)+'</b></div>'+
    '<div class="traitGrid">'+row('yin','元阴')+row('yang','元阳')+'</div>'+
    '<div class="lifeRecord">'+label('外貌描述','<small id="lookCount">'+s.appearance.length+' / 300</small>')+
    '<textarea aria-label="外貌描述" data-f="appearance" rows="4" maxlength="300" placeholder="选填，如眉间一点朱砂，乌发以白绸束起。">'+esc(s.appearance)+'</textarea></div>'+
    btn('close','完成','','light'));
}
// 推荐地、舆图、检索复用相同的地点编号。
const starts=places.filter(p=>p.type==='宗门');
const towns=places.filter(p=>['聚落','港口','城市','宗门'].includes(p.type));
function placesScreen(){
  return '<div class="locheading"><span id="mapCount">'+mapCount()+'</span></div>'+
   '<section id="localRecord" aria-live="polite">'+townRecord()+'</section>'+
   '<section class="originSuggestions"><div class="finder">'+btn('places','推荐故乡'+icon('select'),'sects','recommend')+
   btn('wander',icon('dice')+'随缘','','quiet')+btn('places',icon('search')+'搜地名','','quiet')+'</div>'+
   '<div class="towns">'+starts.map(p=>'<button class="town" data-a="where" data-v="'+p.id+'" aria-pressed="'+(s.loc===p.id)+'">'+p.name+'</button>').join('')+'</div></section>'+
   '<label class="local"><span>具体地点</span>'+field('spot','具体地点',s.spot,24,'选填，如山门前')+'</label>';
}
function mapCount(){
  return '十七州'+(atlasSource?' · '+fmt(Object.keys(atlasSource.points).length)+' 处地名':'')+' · '+towns.length+' 处可选';
}
function townRecord(){
  const place=loc(), intro=atlasSource?.gazetteer[place.id];
  return '<button class="townArt" data-a="focusTown" aria-label="在舆图上定位'+esc(place.name)+'">'+
    '<img src="'+art(place.id)+'" alt="'+esc(place.name)+'风物"><span>'+icon('map')+'定位</span></button>'+
    '<div class="townName"><h2>'+esc(place.name)+'</h2><span>'+esc(place.domain+' · '+place.type)+'</span></div>'+
    (intro?'<button class="readGazetteer" data-a="gazetteer"><span>'+esc(intro)+'</span><small>读地志'+icon('next')+'</small></button>':'');
}
function gazetteer(){
  const p=loc(),text=atlasSource?.gazetteer[p.id];
  if(text)open(esc(p.domain+' · '+p.name),'<img class="gazetteArt" src="'+art(p.id)+'" alt="'+esc(p.name)+'风物"><p class="gazetteText">'+esc(text)+'</p>');
}
function chooseTown(id,focus=true){
  if(!towns.some(x=>x.id===id))return;
  if(s.loc!==id){
    s.loc=id;s.spot='';
    document.querySelector('[data-f=spot]').value='';
    $('localRecord').innerHTML=townRecord();
    document.querySelectorAll('.towns button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===id));
  }
  const active=document.querySelector('.towns [aria-pressed=true]');
  if(active)active.parentElement.scrollTop=active.offsetTop-active.parentElement.firstElementChild.offsetTop;
  if(focus)atlas?.select(id,true);
}
function commitRealm(next){
  const priced=s.basket.items.filter(x=>x.kind!=='灵石');
  if(Math.floor(next)!==Math.floor(s.L)&&priced.length){
    const to=境界项.find(([L])=>L===next)[1];
    open('更换大境界','<p>从'+realm()+'改为'+to+'，装备、物品和伙伴需重新选取，返还 '+suppliesCost({items:priced})+' 点。灵石袋保留。</p>'+
      '<div class="pair">'+btn('close','保留原境界','','light')+btn('realmChange','更换并退回点数',next,'light')+'</div>');
    return;
  }
  modal.close();
  if(next!==s.L)changeRealm(next);
}
function changeRealm(value){
  const was=!!s.L;
  s.L=value;
  if(was!==!!s.L){
    if(s.mortalRoot){s.roots=freeRoots();s.mutation='';s.elem=s.roots[0];}
    s.mortalRoot='';
    s.fight=s.L?['御物']:['炼体'];
    s.flavor='';
  }
  update();
}
function openSearch(recommend){
  search='';
  open('自选出生地','<div class="search">'+icon('search')+field('search','搜索地名','',30,'输入州名、宗门或地名')+'</div><div id="placesList"></div>');
  showList();if(!recommend)modal.querySelector('input').focus();
}
function showList(limit=6){
  const q=search.trim();
  const list=q?towns.filter(p=>(p.domain+p.type+p.name).includes(q)).sort((a,b)=>Number(b.name===q)-Number(a.name===q)):starts;
  $('placesList').innerHTML=!list.length?'<p class="note">没找到这处地点，请换个地名试试。</p>':(q?'':'<p class="note">推荐故乡 · 全部 '+starts.length+' 处宗门</p>')+'<div class="places">'+list.slice(0,q?limit:list.length).map(p=>
   '<button class="choice" data-a="where" data-v="'+p.id+'" aria-pressed="'+(s.loc===p.id)+'"><img src="'+art(p.id)+'" loading="lazy" alt=""><b>'+esc(p.name)+'</b><small>'+esc(p.domain+' · '+p.type)+'</small></button>').join('')+'</div>'+(q&&list.length>limit?btn('more','查看更多'+icon('select'),limit+6,'quiet'):'');
}
function world(){
  return '<div class="storylist">'+stories.map((a,i)=>'<button aria-pressed="'+(s.story===i)+'" data-a="story" data-v="'+i+'">'+icon(['hill','scroll','edit'][i])+'<b>'+a.name+'</b></button>').join('')+'</div>'+
    '<section class="manuscript"><div class="storymeta"><span>'+icon('map')+esc(locationText())+'</span><span>'+dateText()+'</span></div>'+
    '<textarea aria-label="开篇" placeholder="写下你在此地遇见的第一件事……" maxlength="600" data-f="prose" rows="5">'+esc(s.prose)+'</textarea>'+
    '<div class="wordcount"><span>'+icon('edit')+'可改写开篇</span><small id="count">'+s.prose.length+' / 600</small></div></section>'+
    '<div class="storyLife">'+label('身世','<small id="bioCount">'+s.background.length+' / 300</small>')+
    '<textarea aria-label="身世" data-f="background" rows="3" maxlength="300" placeholder="选填。你从何处来，曾跟谁学艺，又为何踏上这条路？">'+esc(s.background)+'</textarea></div>'+
    '<p class="tip">'+(s.story===2?'开篇地点沿用你的故乡。':'故乡仍是'+esc(loc().domain+' · '+loc().name)+'，此番从'+getPlace(stories[s.story].id).name+'写起。')+'</p>';
}
function locationText(){
  if(s.story===2)return [loc().domain,loc().name,s.spot].filter(Boolean).join(' · ');
  const a=stories[s.story],n=getPlace(a.id);
  return [n.domain,n.name,a.spot].join(' · ');
}
function supplies(){return renderSupplies(s,left(),figure(s.sex),realm());}
function confirmPage(){
  if(!sample)return '';
  const view=(n,id,tag,name,detail)=>btn('step',
    '<img alt="" src="'+art(id)+'"><span class="chapterSeal">'+tag+'</span>'+
    '<span class="chapterName"><strong>'+esc(name)+'</strong>'+icon('edit')+'</span><small>'+esc(detail)+'</small>',n,'scenicPage','修改'+tag);
  const notes=[['原身',s.origin,3],['外貌',s.appearance,3],['身世',s.background,5]]
    .filter(([,v])=>v.trim()).map(([title,v,n])=>btn('step','<b>'+title+'</b><span>'+esc(v.trim())+'</span>'+icon('edit'),n)).join('');
  return '<div class="lifeScroll">'+foundationSeal(s,esc)+
    (notes?'<details class="lifeNotes"><summary>'+icon('scroll')+'人物小传'+icon('select')+'</summary>'+notes+'</details>':'')+
    '<section class="firstJourney"><div class="twinScenes">'+
      view(4,s.loc,'故乡',loc().name,[loc().domain,s.spot].filter(Boolean).join(' · '))+
      view(5,storyArt(),'开篇',stories[s.story].name,locationText())+
    '</div><div class="opening"><p>'+esc(s.prose)+'</p></div></section>'+
    renderSupplySummary(s.basket)+'</div>';
}

function open(title,html,stamp=''){
  document.body.append(notice);
  openGlass(modal,art,title,html,stamp);
}
function presetsMenu(){
  open('开局预设','<div class="presets">'+['雪谷巡山','萍水仙缘','凡人医者'].map((t,i)=>btn('preset','<i class="face"><img src="'+figure(presets[i].sex)+'" alt=""></i><span><b>'+t+'</b><small>'+['沈青舟 · 元婴前期','陆长青 · 炼气前期','林晚棠 · 凡人 · 自由开局'][i]+'</small></span>'+icon('next'),i,'preset')).join('')+
    '</div><p class="note">选用预设会替换当前试选。可先封存为本地文件，稍后读取。</p><div class="pair">'+btn('save',icon('save')+'封存当前','','light')+btn('load',icon('book')+'读取封存','','light')+'</div>');
}

function ending(){
  open('开卷 · '+stories[s.story].name,'<div class="endArt"><img alt="" src="'+art(storyArt())+'"></div><p class="eyeline">'+esc(dateText())+'</p><h4>'+esc(locationText())+'</h4><p class="passage">'+esc(s.prose)+'</p><p class="note">此处为开篇试读，未创建聊天或写入 MVU。</p><div class="pair">'+btn('close','返回调整','','light')+btn('save',icon('save')+'封存选择','','light')+'</div>');
}
function save(){
  if(!valid())return;
  s.elem=s.roots[0];
  const data={版本:'月下问道试选5',选择:s,性征:{性别:sexLabel(s),元阴:s.yin,元阳:s.yang},外貌:s.appearance.trim(),身世:s.background.trim(),开局预算:{上限:allowance(),剩余:left()},自选根基:foundationRecord(s),初始资材:supplyDefinitions(s.basket),修习试算入参:request(),抽样编号:s.seed};
  const a=document.createElement('a');
  a.download='本格修仙·'+s.name.trim()+'·开局试选.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
const roll=()=>Math.floor(Math.random()*0x100000000);
function identity(v){
  if(['苏照月','陆长青'].includes(s.name))s.name=v?'苏照月':'陆长青';
  s.sex=v; s.yin=v?true:null; s.yang=v?null:true;
}
function pick(key,v){
  if(key==='race')return changeRace(v);
  if(key==='sex'){
    if(sexLabel(s)===(Number(v)?'女':'男'))return;
    identity(Number(v));
  }
  else if(Array.isArray(s[key])){
    const arr=s[key],i=arr.indexOf(v);
    if(i>=0){if(key==='fight'&&arr.length===1){toast('请至少保留一项战斗倾向');return;}arr.splice(i,1)}
    else arr.push(v);
  }else {
    s[key]=v;
  }
  update();
}

const modal=$('dialog');
bindPickers(art);
modal.onclose=()=>document.body.append(notice);
const storyArt=()=>['snow','inn','jade'][s.story];
const coverName=()=>matchMedia('(max-width: 700px) and (max-aspect-ratio: 4/5)').matches?'cover':'vista';
let atlas=null,atlasSource=embedded?.atlas,atlasPending;
const motion=createAtmosphere($('book'),$('air'),$('motion'));
function createMap(){
  const host=$('atlasHost');
  const attach=resources=>{
    if(!host.isConnected||step!==4||atlas)return;
    if(atlasSource!==resources){
      atlasSource=resources;
      $('localRecord').innerHTML=townRecord();
      $('mapCount').textContent=mapCount();
    }
    atlas=mountAtlas(host,{towns,selected:s.loc,onPick:id=>chooseTown(id,false),resources});
  };
  if(atlasSource)attach(atlasSource);
  else (atlasPending??=loadAtlasData()).then(attach).catch(()=>{
    host.textContent='载入舆图失败，可在地名检索中选择故乡。';
    atlasPending=null;
  });
}
function scene(){
  const node=$('scene'),book=$('book');
  if(step!==4&&atlas){atlas.destroy();atlas=null}
  const brand=btn('step','本格修仙<i class="brandsign"></i>',0,'brand','返回封面');
  if(step===4){
    if(node.dataset.image!=='atlas'){
      node.dataset.image='atlas';
      node.className='imagezone atlasZone';
      node.innerHTML='<div id="atlasHost"></div>';
      createMap();
    }
    return;
  }
  if(step===6){
    node.dataset.image='kit';
    node.className='imagezone';
    node.innerHTML='';
    book.style.setProperty('--scene-source','url("'+art('cloud')+'")');
    return;
  }
  const isHero=[3,7].includes(step), story=stories[s.story];
  const src=[coverName(),'sky','ascent',s.sex?'female':'male',null,storyArt(),null,s.sex?'female':'male'][step];
  const title=['本格修仙','观星台',degree[s.level][0],s.name,'',story.name,s.name,s.name][step];
  const detail=['','',degree[s.level][4],'','',locationText(),s.race+' · '+realm(),[sexLabel(s),s.race,realm()].join(' · ')][step];
  const legend=step===3?identityPanel():step===7?btn('step','<strong>'+esc(s.name)+'</strong><span>'+icon(s.race)+esc(detail)+icon('edit')+'</span>',3,'identity caption','修改身份与根基'):step<2?'':'<div class="identity caption"><strong>'+esc(title)+'</strong><span>'+esc(detail)+'</span></div>';
  node.className='imagezone '+(isHero?'hero':step===0?'full':step===5?'narrative':'landscape');
  if(node.dataset.image!==src){
    node.dataset.image=src;
    const picture=art(src);
    book.style.setProperty('--scene-source','url("'+picture+'")');
    node.innerHTML='<div class="art"><img alt="" decoding="async"></div><div class="overlay"></div>';
    const im=node.querySelector('img');
    im.onerror=()=>{im.onerror=null;im.src=art('cloud')};
    im.src=picture;
    im.alt=isHero?(s.sex?'女剑修':'男剑修'):step===0?'月下执剑的女修':step===1?'云上观星台':step===2?'临渊问道路':story.name;
  }
  node.querySelector('.overlay').innerHTML=(step?brand:'')+legend;
}
matchMedia('(max-width: 700px) and (max-aspect-ratio: 4/5)').addEventListener('change',()=>{if(step===0)scene()});
function titleArt(){
  return '<div class="front"><div class="inkTitle">'+
    '<svg class="haloMark" viewBox="0 0 400 400" fill="none" aria-hidden="true"><circle cx="200" cy="200" r="170" opacity=".15" stroke="currentColor" stroke-width=".75"/>'+
    '<path d="M46 121A174 174 0 0 1 356 124M57 295A172 172 0 0 0 346 291" stroke="currentColor" opacity=".55"/>'+
    '<path d="M66 89A176 176 0 0 1 347 103" stroke="currentColor" stroke-dasharray=".5 5" stroke-linecap="round" stroke-width="1.5"/>'+
    '<g fill="currentColor"><path d="M200 16Q201 28 208 29Q201 30 200 42Q199 30 192 29Q199 28 200 16"/><circle cx="59" cy="98" r="2.2"/><circle cx="335" cy="90" r="2"/></g></svg>'+
    '<h1 aria-label="本格修仙">'+[...'本格修仙'].map((c,i)=>'<span style="--idx:'+i+'">'+c+'</span>').join('')+'<i>凡界</i></h1></div>'+
    '<p>万法归一<span>✦</span>道由心生</p></div>';
}
function contents(){
  open('开局目录','<div class="contents">'+names.map((name,i)=>btn('jump','<i>0'+(i+1)+'</i>'+icon(['night','stars','hill','灵族','map','scroll','box','book'][i])+name+(i===step?icon('check'):''),i,i===step?'active':'')).join('')+'</div>');
}
const primary=text=>btn('next',brush+'<span>'+text+'</span>','','next');
function render(){
  $('book').dataset.step=step;
  if(step>=3)calculate();
  scene();
  motion.scene(step,$('scene').dataset.image);
  const turn=(dir,title)=>'<button class="turn" data-a="turn" data-v="'+dir+'" aria-label="'+title+'" title="'+title+'">'+icon('prev')+'</button>';
  $('progress').innerHTML=step?turn(-1,'右滑返回 · '+names[step-1])+btn('contents','<b>0'+(step+1)+'</b><small>/ 08</small><span class="phases" aria-hidden="true">'+names.map((_,i)=>'<i class="'+(step===i?'now':i<step?'done':'')+'"></i>').join('')+'</span>','','progress','开局目录')+(step<7?turn(1,'左滑继续 · '+names[step+1]):''):'';
  const difficultySeal=step===7?btn('step',moonPhase(s.level)+degree[s.level][0],2,'difficultySeal','调整开局难度'):'';
  $('heading').innerHTML=step?'<h1>'+stages[step]+'</h1>'+difficultySeal+budget():'';
  $('fields').innerHTML=[
    titleArt,
    ()=>'<div class="reserve">'+icon('stars')+'<p>此页暂留空</p><small class="swipeHint">向左滑动继续，向右滑动返回</small></div>',
    difficulty,foundation,placesScreen,world,supplies,confirmPage
  ][step]()+(step>=3 && error?'<p class="error">'+esc(error)+'</p>':'');
  $('foot').innerHTML=!step?seal():step===7?btn('save',icon('save')+'封存','','back')+primary('预览开篇'):'';
}
const cover=bindScroll($('book'),motion,displayPage);
// 预先解码卷后所见的第一张图，避免初次滑动露白。
const sky=new Image();
sky.src=art('sky');
sky.decode().catch(()=>{});
function valid(){
  if(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim())){toast('请在先天根基页留下有效姓名');return false}
  if(!s.prose.trim()){toast('请在开局故事页写下开篇');return false}
  if(left()<0){toast('点数不足，请调整根基或资材');return false}
  calculate();
  if(error){toast(error);return false}
  return true;
}
function canTurn(n){
  if(n<0||n>7||n===step)return false;
  if(n>=7&&!valid())return false;
  if(step===3&&n>3&&(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim()))){toast('请先留下有效姓名');return}
  if(step===5&&n>5&&!s.prose.trim()){toast('请先写下开篇');return}
  if(n>step&&step>=2&&left()<0&&n!==3&&n!==6){toast('超出开局预算，请调整根基或资材');return}
  return true;
}
function displayPage(n){
  step=n;render();
  $('workspace').scrollTop=0;
  window.scrollTo(0,0);
}
const paging=bindPaging($('book'),motion,names,canTurn,displayPage);
function go(n){
  if(step===0&&n===1){cover.start();return}
  if(!canTurn(n))return;
  cover.clear();
  const previous=step;
  displayPage(n);
  motion.turn(previous,n);
  if(motion.enabled()){
    for(const child of $('fields').children) child.animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210});
  }
}
function showExtra(a){
  if(a==='skills')open('修习',skills()+btn('close','完成','','light'));
  modal.dataset.panel=a;
}
function update(){
  const panel=modal.open?modal.dataset.panel:null;
  render();if(panel)showExtra(panel);
}
function chooseElement(e){
  let a=s.roots;
  if(rootSpecial(s)||e==='混沌'||a.includes('混沌'))a=[e];
  else if(a.includes(e)){
    if(a.length===1)return toast('至少保留一种属性');
    a=a.filter(x=>x!==e);
  }else{
    a=[...a,e].sort((x,y)=>elements.indexOf(x)-elements.indexOf(y));
  }
  if(s.roots[0]!==a[0]||a.length!==1)s.mutation='';
  s.mortalRoot='';s.roots=a;s.elem=a[0];
  render();
  if(a.length===1)revealLine(document.querySelector('.rootInk'));
}
function changeStory(v){
  if(v===s.story)return;
  function apply(){s.story=v;s.prose=stories[v].text;render()}
  if(s.prose!==stories[s.story].text&&s.prose.trim()){
    open('更换故事','<p>将替换手写的开篇，出生地与人物选择保留。</p><div class="pair">'+btn('close','取消','','light')+btn('switch','更换故事',v,'light')+'</div>');
  }else apply();
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-a]');
  if(!b){if(!step&&ev.target.closest('#book')&&!ev.target.closest('.tools'))go(1);return}
  const {a,v,k}=b.dataset;
  if(a.startsWith('supply-')){
    handleSupply(s,a,v,left(),{open,toast,modal,button:b,motion,refreshBudget(){
      $('heading').querySelector('.budget').outerHTML=budget();
    }});
    return;
  }
  switch(a){
    case 'motion':motion.toggle();break;
    case 'chooseRealm':chooseRealm(s.L,{open,modal,art,commit:commitRealm});break;
    case 'realmChange':modal.close();s.basket.items=s.basket.items.filter(x=>x.kind==='灵石');changeRealm(+v);break;
    case 'sexSettings':sexSettings();break;
    case 'traitState':
      s[k]=JSON.parse(v);
      syncPortrait(s);
      $('sexStatus').textContent=sexLabel(s);
      for(const option of b.parentElement.querySelectorAll('button'))option.setAttribute('aria-pressed',option===b);
      render();
      break;
    case 'readOld':if(oldChoice)loadChoice(oldChoice);break;
    case 'turn':paging.turn(+v);break;
    case 'step':go(+v);break;
    case 'jump':if(+v===step){modal.close();break}modal.close();go(+v);break;
    case 'contents':contents();break;
    case 'guide':guide();break;
    case 'more':showList(+v);break;
    case 'next':if(step!==7)go(step+1);else if(valid())ending();break;
    case 'theme':theme(!night);break;
    case 'level':s.level=+v;render();break;
    case 'clear':modal.close();Object.assign(s,{...newChoices(),level:s.level});render();break;
    case 'budget':breakdown();break;
    case 'pick':pick(k,v);break;
    case 'dice':s.name=随机姓名(new Set([s.name]));render();break;
    case 'element':chooseElement(v);break;
    case 'mortal':
      if(!s.L){s.mortalRoot='无灵根';s.roots=freeRoots();s.elem=s.roots[0];s.mutation='';render()}
      break;
    case 'body':case 'rebody':
      if(a==='body'&&v===s.body.品阶)break;
      rollBody(s,v||s.body.品阶,roll());refreshBody();break;
    case 'bodyDetail':bodyDetail(s,{open,esc});break;
    case 'designer':designer=designBody(s,{open,modal,btn,field,toast,apply:refreshBody});break;
    case 'assign':case 'resetTraits':case 'rollTraits':case 'trait':case 'resetPoints':case 'applyBody':
      if(modal.open&&modal.dataset.panel==='designer')designer(a,v,Number(b.dataset.by));break;
    case 'roll':s.seed=roll();update();break;
    case 'skills':showExtra(a);break;
    case 'places':openSearch(v==='sects');break;
    case 'where':if(modal.open)modal.close();chooseTown(v);break;
    case 'gazetteer':gazetteer();break;
    case 'focusTown':atlas?.select(s.loc,true);break;
    case 'wander':{
      const list=towns.filter(p=>p.id!==s.loc);
      chooseTown(list[Math.floor(Math.random()*list.length)].id);break;
    }
    case 'story':changeStory(+v);break;
    case 'switch':modal.close();s.story=+v;s.prose=stories[s.story].text;render();break;
    case 'presets':presetsMenu();break;
    case 'preset':preset(+v);modal.close();if(step===2)render();else go(2);break;
    case 'close':modal.close();break;
    case 'save':save();break;
    case 'load':$('file').click();break;
  }
});
document.addEventListener('input',ev=>{
  if(ev.target.dataset.spec)return editSupply(s,ev.target,left());
  const f=ev.target,k=f.dataset.f;if(!k||k==='physName')return;
  if(k==='search'){search=f.value;showList();return;}
  if(k==='appearance')$('lookCount').textContent=f.value.length+' / 300';
  if(k==='background')$('bioCount').textContent=f.value.length+' / 300';
  if(k==='prose')$('count').textContent=f.value.length+' / 600';
  s[k]=f.value;
  if(k==='flavor')update();
});

function readChoices(data){
  const c=data?.选择;
  const check=ok=>{if(!ok)throw Error('请选择本页封存的开局试选文件')};
  check(c && typeof c==='object');
  if(data?.版本==='玉阙试选1'){
    Object.assign(c,newChoices(),{roots:[c.elem]});
    if(!towns.some(p=>p.id===c.loc))c.loc=towns.find(p=>p.domain===getPlace(c.loc)?.domain)?.id;
  }
  else check(['朱砂试选1','月下问道试选1','月下问道试选2','月下问道试选3','月下问道试选4','月下问道试选5'].includes(data?.版本));
  if(!['月下问道试选3','月下问道试选4','月下问道试选5'].includes(data.版本)){
    if(typeof c.body==='string')c.body=legacyBody(c.body);
    Object.assign(c,{mutation:'',mortalRoot:'',bodySeed:c.seed,points:null});
  }
  if(data.版本!=='月下问道试选5'){
    c.appearance='';
    delete c.buddy;
    delete c.wealth;
  }
  if(!['月下问道试选4','月下问道试选5'].includes(data.版本)){
    c.background=c.birth??'';
    c.bodyText='';
    delete c.birth;
    delete c.talent;
    if(c.L===0&&c.mortalRoot==='未检测'){
      c.mortalRoot='';c.roots=freeRoots();c.elem=c.roots[0];c.mutation='';
    }
  }
  check(Object.keys(c).length===Object.keys(s).length&&Object.keys(s).every(k=>Object.hasOwn(c,k)));
  check(Number.isInteger(c.level)&&!!degree[c.level]&&checkBody(c));
  c.basket=restoreBasket(c.basket,c.L);
  check(Array.isArray(c.roots)&&c.roots.length>=1&&c.roots.length<=5&&new Set(c.roots).size===c.roots.length&&
    c.roots.every(x=>elements.includes(x))&&(!c.roots.includes('混沌')||c.roots.length===1));
  check((c.L?['']:['','无灵根']).includes(c.mortalRoot));
  check(typeof c.mutation==='string'&&c.mutation.length<=16&&(!c.mutation||(!c.mortalRoot&&c.roots.length===1)));
  const enums={sex:[0,1],yin:[true,false,null],yang:[true,false,null],race:字段.种族.enum,
    L:字段.L.enum,elem:字段.五行倾向.enum,power:字段.同阶实力.enum.slice(0,3),
    flavor:['','寒霜、穿透','灼烧、引爆','吸血、回血护盾'],story:[0,1,2]};
  for (const [k,opts] of Object.entries(enums))check(opts.includes(c[k]));
  for (const [k,max] of Object.entries({name:10,origin:16,spot:24,prose:600,background:300}))check(typeof c[k]==='string'&&c[k].length<=max);
  check(c.name.trim()&&c.prose.trim()&&towns.some(p=>p.id===c.loc)&&Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff);
  for(const [k,items] of [['fight','战斗倾向'],['craft','生产倾向']]){
    check(Array.isArray(c[k])&&c[k].every(v=>字段[items].items.enum.includes(v))&&new Set(c[k]).size===c[k].length);
  }
  check(c.fight.length && !['__proto__','constructor','prototype'].includes(c.name.trim()));
  return c;
}
let oldChoice=null;
function loadChoice(data){
  const before=s;
  try{
    const notices=[];
    if(data?.选择?.mortalRoot==='未检测')notices.push('未测灵根已改为四灵根，可重新选择');
    if(data?.选择?.basket?.items?.some(x=>x.slot===0||x.kind==='灵石'&&x.spec?.bag===undefined)){
      notices.push('旧灵石袋已按原点数转为每袋 100 枚');
    }
    s=readChoices(data);calculate();
    if(error)throw Error(error);
    oldChoice=null;search='';modal.close();if(step===2)render();else go(2);toast(notices.join('。')||'已读取封存');
  }catch(e){s=before;calculate();modal.close();toast('读取失败，请选择本页封存的文件');}
}
$('file').onchange=async ev=>{
  const file=ev.target.files[0];if(!file)return;
  try{
    if(file.size>2097152)throw Error('文件过大');
    const data=JSON.parse(await file.text());
    if(['朱砂试选1','月下问道试选1'].includes(data.版本)&&Array.isArray(data.选择?.basket)&&data.选择.basket.some(n=>n>0)){
      data.选择.basket=newBasket();
      oldChoice=data;
      open('读取旧版封存','<p>旧版商品没有生成记录。可保留人物、故乡与故事，重新挑选资材。原文件会保留。</p><div class="pair">'+btn('close','取消','','light')+btn('readOld','重新挑选资材','','light')+'</div>');
    }else loadChoice(data);
  }catch(e){modal.close();toast('读取失败，请选择本页封存的文件');}
  ev.target.value='';
};
preset(1);
s.name='苏照月';identity(1);
render();
