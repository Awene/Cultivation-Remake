import { 创建样本, 字段, 境界项, 随机姓名 } from '../../../prototype/character/profile/model.mjs';
import { 种族表, 五维偏向 } from '../../../prototype/character/races.mjs';
import { 伙伴经历 } from '../../../prototype/character/companions.mjs';

const $=s=>document.getElementById(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const list=obj=>obj.map(v=>Array.isArray(v)?v:[v,v]);
const fmt=x=>Number(x).toLocaleString('zh-CN');

import { 体质库 } from '../../../prototype/character/talent.mjs';
const names=['封面','环境检查','难度选择','先天根基','出生地','开局故事','初始资材','确认'];
const degree=[
  ['仙缘汇聚','缘','天命眷顾',40,'灵根体质，尽可随心。'],
  ['小道悠游','逸','轻松体验',30,'资粮丰厚，从容访道。'],
  ['寻常修行','常','标准体验',20,'量入为出，步步修行。'],
  ['砺心问道','砺','挑战体验',12,'根骨与资粮，须有取舍。'],
  ['逆天改命','逆','极限体验',6,'囊中物少，凭一技立身。'],
  ['鸿濛归零','空','白手起家',0,'不取额外资粮，白手入道。']
];
const stock=[
  ['gold','下品灵石','十枚一袋',1],['elixir','回春丹','恢复气血',1],['elixir','归元丹','补益灵气',1],
  ['charm','金刚符','临阵护身',2],['leaf','修为丹','辅助修行',3],['sword','精铁长剑','随身兵刃',4]
];
const physiques=Object.entries(体质库).flatMap(([kind,rows],i)=>rows.map(x=>({
  name:x.名称,grade:kind,cost:[0,3,6,10][i],effect:Object.entries(x.效果||{}).map(a=>a.join(' ')).join('、')||'无额外加成'
})));
const elements=字段.五行倾向.enum;
const freeRoots=()=>['金','木','水','火'];
const newChoices=()=>({level:2,roots:freeRoots(),body:'凡骨',basket:stock.map(()=>0)});
const chosen=()=>physiques.find(x=>x.name===s.body);
const allowance=()=>degree[s.level][3];
const rootCost=()=>!s.L?0:s.roots.includes('混沌')?12:[0,10,6,3,0][s.roots.length];
const goodsCost=()=>s.basket.reduce((a,n,i)=>a+n*stock[i][3],0);
const used=()=>rootCost()+chosen().cost+goodsCost();
const left=()=>allowance()-used();
const rootLabel=()=>!s.L?'未测灵根':s.roots.includes('混沌')?'混沌灵根':s.roots.join('')+' · '+'零单双三四'[s.roots.length]+'灵根';
const goodsLabel=()=>s.basket.map((n,i)=>n?stock[i][1]+' × '+(i===0?10*n:n):'').filter(Boolean).join('、')||'未添置';
const stages=['初入仙途','环境检查','选择难度','先天根基','选择出生地','开局故事','初始资材','确认开局'];

const births={'名门弟子':'承师门传授，所习功法更精，另有护体法门。','世家子弟':'家学深厚，灵石较丰，偶有祖传之物。','散修出身':'无师门依靠，所学功法多靠自己搜求。','家道中落':'家财散尽，却可能留下一件越阶传承。'};
const stories=[
  {name:'雪谷巡山',tag:'雪谷样例',id:'loc_fj_04_001',spot:'剑麓外山雪谷',date:[7217,12,6,'申时',6600],text:'冬末，你随飞雪剑脉脉主韩映雪沿东线巡山。刚转过冰崖，石阶上便横出一名绿衫修士。袖口的鹿纹在风里一闪，一面灵盾已封住去路。'},
  {name:'萍水仙缘',tag:'旧卡试排',id:'loc_fj_04_005',spot:'城中客店',date:[7156,11,12,'酉时',0],text:'与你拼桌的修士摊开一张旧图，托你辨一辨上面的地名。你认出了巷口那棵槐树。图上朱笔圈出的院子，早已封门多年。'},
  {name:'自由开局',tag:'自拟',id:'loc_fj_04_004',spot:'码头',date:[7217,1,1,'辰时',0],text:'薄雾散去，第一艘商船靠了岸。你提起行囊，沿石阶走进晨光里。'}
];
const presets=[
  {name:'沈青舟',sex:0,yin:null,yang:true,race:'人族',origin:'',birth:'名门弟子',L:4,talent:'天骄',elem:'水',seed:409,power:'强大',fight:['御物','咒法'],craft:[],buddy:'随缘',wealth:'平常',flavor:'寒霜、穿透',story:0},
  {name:'陆长青',sex:0,yin:null,yang:true,race:'人族',origin:'',birth:'散修出身',L:1,talent:'普通',elem:'金',seed:50,power:'普通',fight:['御物'],craft:['制符'],buddy:'独行',wealth:'平常',flavor:'',story:1},
  {name:'林晚棠',sex:1,yin:true,yang:null,race:'人族',origin:'',birth:'平民出身',L:0,talent:'普通',elem:'木',seed:9,power:'入门',fight:['炼体'],craft:['医术','培育'],buddy:'独行',wealth:'平常',flavor:'',story:2}
];
const mortalBirths={'平民出身':'尚未踏入仙途，靠一技之长安身。','常年采集':'常在山林采药，熟悉草木。','匠人传承':'自幼跟随匠人学艺，生产技艺更为纯熟。','家道中落':'家业凋零，须从头谋生。'};


const urls=pictures.map(b64=>URL.createObjectURL(new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type:'image/webp'})));
urls.forEach((url,i)=>document.documentElement.style.setProperty('--art'+i,'url('+url+')'));
$('frame').innerHTML=corner.repeat(4);
$('library').innerHTML=icon('scroll')+'开局预设';
$('crest').innerHTML=wing+lotus+wing;
$('enter').innerHTML=primary('next','开启仙途'+icon('next'));
let step=0,tab=0,s,sample,error='',timer,search='',night=false;
const getPlace=id=>places.find(p=>p.id===id);
const realm=()=>境界项.find(([L])=>L===s.L)[1];
const loc=()=>getPlace(s.loc);
function theme(dark){
  night=dark;
  document.documentElement.dataset.theme=dark?'night':'day';
  $('theme').innerHTML=icon(dark?'day':'night')+(dark?'日间':'夜间');
  $('theme').setAttribute('aria-label',dark?'切换至日间模式':'切换至夜间模式');
  try{localStorage.setItem('zhusha-mode',dark?'night':'day')}catch{}
}
try{night=localStorage.getItem('zhusha-mode')==='night'}catch{}
theme(night);
function preset(i){
  s={...structuredClone(presets[i]),...newChoices()};
  const a=stories[s.story];
  Object.assign(s,{loc:a.id,spot:'',prose:a.text});
  if(i===2)Object.assign(s,{loc:'loc_fj_04_005',spot:'药铺门前',prose:'晨雾还压在檐下，药铺的门刚卸了一扇。你把今早采来的草药铺在竹筛里，听见街口有人急声唤医。'});
  if(i===0)Object.assign(s,{loc:'loc_fj_04_002',spot:'',roots:['水'],body:'先天剑体'});
  tab=0; search='';
}

function request(){
  const r={姓名:s.name.trim()||'无名',种族:s.race,L:s.L,天资:s.talent,同阶实力:s.power,元阴:s.yin,元阳:s.yang,
    生平:[s.birth,s.wealth==='平常'?'':s.wealth,s.L&&s.buddy!=='随缘'?s.buddy:''].filter(Boolean),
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
const description=k=>({冥族:'闪避提升，受到的神识伤害也更高。',域外异类:'原身为域外天魔时，精神与状态抵抗提升。',人族:'五维分配均衡，无额外偏向。',妖族:'可自拟原身，五维分配无额外偏向。'}[k]||'先天分点偏向'+五维偏向[k]+'。');
function toast(t){
  $('notice').textContent=t; $('notice').classList.add('show');
  clearTimeout(timer);timer=setTimeout(()=>$('notice').classList.remove('show'),2900);
}
const btn=(a,t,v='',cls='',tip='')=>'<button data-a="'+a+'" data-v="'+esc(v)+'" class="'+cls+'" '+(tip?'title="'+esc(tip)+'"':'')+'>'+t+'</button>';
const label=(text,aside='')=>'<div class="label"><b>'+text+'</b>'+aside+'</div>';
const field=(id,text,value,len=24,tip='')=>'<input aria-label="'+text+'" autocomplete="off" data-f="'+id+'" value="'+esc(value)+'" maxlength="'+len+'" placeholder="'+esc(tip)+'">';
const drop=(key,title,opts,selected=s[key])=>'<div class="select"><select aria-label="'+title+'" data-f="'+key+'">'+list(opts).map(([v,t])=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'+icon('select')+'</div>';
const group=(key,options,n,cls='',render=k=>esc(k))=>'<div class="choices '+cls+'" style="--n:'+n+'">'+options.map((k,i)=>{
  const multi=Array.isArray(s[key]), pos=multi?s[key].indexOf(k):-1, active=multi?pos>=0:s[key]===(key==='sex'?Number(k):k);
  return '<button class="choice" aria-pressed="'+active+'" data-a="pick" data-k="'+key+'" data-v="'+esc(k)+'">'+render(k,i)+(active?(multi?'<small>'+(pos+1)+'</small>':'<i>'+icon('check')+'</i>'):'')+'</button>';
}).join('')+'</div>';

function skills(){
  return '<div>'+label('同阶实力','<small>含出战伙伴</small>')+group('power',字段.同阶实力.enum.filter(x=>x!=='致命'),3)+'</div>'+
    (s.L?'<div>'+label('战斗倾向','<small>按选取顺序由主至次</small>')+group('fight',字段.战斗倾向.items.enum,3)+'</div>':'<div class="info">凡人先以炼体打下根基。</div>')+
    '<div>'+label('生产倾向','<small>可多选，也可留空</small>')+group('craft',字段.生产倾向.items.enum,3)+'</div>'+
    (s.L?'<div class="pair"><div>'+label('随行经历')+drop('buddy','随行经历',['随缘',...伙伴经历])+'</div><div>'+label('功法偏好')+drop('flavor','功法偏好',[['','自然搭配'],'寒霜、穿透','灼烧、引爆','吸血、回血护盾'])+'</div></div>':'');
}
function gear(){
  const head='<div>'+label('家境')+(s.birth==='家道中落'?'<p class="tip">家道中落，灵石与行装依现有家境推演。</p>':group('wealth',['家境贫寒','平常','家境富裕'],3))+'</div>';
  if(!sample)return head;
  const a=sample, c=a.伙伴;
  const sets=[a.装备.map(x=>[x.槽,x.定义.名称,x.定义.品质+'品',x.定义.描述]),
  a.功法.map(x=>[x.定义.类型,x.定义.名称,x.运转?'运转中':x.定义.品质+'品',x.定义.描述]),
  a.行囊.map(x=>[x.定义.类型,x.定义.名称,'× '+(x.数量||1),x.定义.描述]),
  c.map(x=>[x.类别,x.名称,x.单位.种族||x.单位.原型||'',x.境界+'　'+(x.单位.特长||[]).join('、')])];
  return head+'<div>'+label('基础资材','<span class="money">'+icon('gold')+fmt(a.p.持有.灵石)+' 灵石</span>')+
    '<div class="tabs">'+['装备','功法','行囊','伙伴'].map((n,i)=>btn('tab',n+' <small>'+sets[i].length+'</small>',i,i===tab?'active':'')).join('')+'</div><div class="items">'+
    (sets[tab].length?sets[tab].map(([type,name,q,desc])=>'<details><summary><span>'+esc(type)+'</span><b>'+esc(name)+'</b><span>'+esc(q)+'</span>'+icon('select')+'</summary><p>'+esc(desc||'暂无描述')+'</p></details>').join(''):'<div class="empty">此行暂无'+['装备','功法','随身物品','同行伙伴'][tab]+'。</div>')+'</div></div><p class="note">资材按出身、修习和家境生成。立绘仅作形貌参考。</p>';
}

function dateText(){
  const [y,m,d,h,sec]=stories[s.story].date;
  return y+'年'+m+'月'+d+'日　'+h+(sec?'末':'');
}

function budget(){
  if(step<2)return '';
  return btn('budget',icon('gold')+'<span>剩余点数</span><strong>'+left()+'</strong><small>/ '+allowance()+'</small>'+icon('select'),'','budget'+(left()<0?' over':''));
}
function breakdown(){
  open('开局预算','<div class="bill">'+[['难度 · '+degree[s.level][0],allowance()],['灵根 · '+rootLabel(),-rootCost()],['体质 · '+s.body,-chosen().cost],['资材 · '+goodsLabel(),-goodsCost()],['剩余点数',left()]].map(([k,v])=>'<p><span>'+esc(k)+'</span><b>'+v+' 点</b></p>').join('')+'</div>'+btn('close','返回','','light'));
}
function difficulty(){
  return '<p class="sub">难度越低，开局点数越多。灵根、体质和额外资材共用这笔预算。</p><div class="levels">'+degree.map(([name,seal,tag,pts,info],i)=>
    '<button data-a="level" data-v="'+i+'" aria-pressed="'+(s.level===i)+'" class="level"><span class="badge">'+seal+'</span><span class="levelText"><b>'+name+'</b><small>'+tag+'</small></span><span class="points">'+pts+'<small> 点</small></span><span class="levelDesc">'+info+'</span></button>').join('')+'</div>';
}
function portrait(edit){
  return '<aside class="figure"><div class="portrait f'+s.sex+'" role="img" aria-label="'+(s.sex?'女剑修':'男剑修')+'半身像">'+(edit?'</div><div class="gender">'+['男','女'].map((t,i)=>'<button data-a="pick" data-k="sex" data-v="'+i+'" aria-pressed="'+(i===s.sex)+'"><span class="face f'+i+'"></span>'+t+'</button>').join('')+'</div>':'<div class="inscription">'+esc(s.name)+'</div></div>')+
    (edit?'<div class="namefield"><label>姓名</label>'+field('name','姓名',s.name,10,'请留下姓名')+btn('dice',icon('dice'),'','roll','随机姓名')+'</div>':'')+'</aside>';
}
function foundation(){
  const origins=种族表[s.race];
  const roots='<div>'+label('灵根','<small>'+rootLabel()+'　'+rootCost()+' 点</small>')+
    (s.L?'<div class="elements">'+elements.map((e,i)=>'<button data-a="element" data-v="'+e+'" aria-label="'+e+'灵根" aria-pressed="'+s.roots.includes(e)+'" class="gem g'+i+'"><span class="orb">'+e[0]+'</span><small>'+e+'</small></button>').join('')+'</div><div class="tip">四灵根 0 点 · 三灵根 3 点 · 双灵根 6 点 · 单灵根 10 点 · 混沌 12 点</div>':'<p class="tip">凡人尚未测灵根，可在起始境界中改选修士。</p>')+'</div>';
  const body='<div>'+label('体质','<small>'+chosen().effect+'</small>')+
    '<div class="bodies">'+physiques.map(x=>'<button class="choice" data-a="body" data-v="'+x.name+'" aria-pressed="'+(x.name===s.body)+'">'+x.name+'<small>'+x.cost+' 点</small></button>').join('')+'</div></div>';
  return '<div class="two">'+portrait(true)+'<div class="stack"><div>'+label('种族',btn('advanced','出身与境界 · '+realm()+icon('select'),'','quiet'))+
    group('race',字段.种族.enum,3,'races',v=>icon(v)+'<span>'+v+'</span>')+
    (origins.length?'<div class="origin">原身'+field('origin','原身',s.origin,16,'可选填')+btn('origins','示例'+icon('select'),'','quiet')+'</div>':'<p class="tip">'+description(s.race)+'</p>')+'</div>'+roots+body+'</div></div>';
}
function advanced(){
  const table=s.L?births:mortalBirths;
  open('出身与境界','<div class="pair"><div>'+label('起始境界')+drop('L','起始境界',境界项)+'</div><div>'+label('天资')+drop('talent','天资',字段.天资.enum.slice(0,4))+'</div></div><div>'+label('出身')+group('birth',Object.keys(table),2)+'<p class="tip">'+table[s.birth]+'</p></div>'+
  '<div class="pair">'+[['yin','元阴'],['yang','元阳']].map(([k,t])=>'<div>'+label(t)+drop(k,t,[['true','保有'],['false','已失'],['null','无']],String(s[k]))+'</div>').join('')+'</div>'+
  '<p class="tip">境界和天资用于试算基础行装。自选灵根、体质另存于开局方案。</p>'+btn('close','完成','','light'));
}
// 起步只展示六地。自选用地名检索，地点内容和类型来自凡界图谱。
const starts=[
  ['04_005','猎','山野采集','西北猎货在此集散，码头上常有药商收购药材与妖丹。'],
  ['05_004','工','机关手艺','铜齿、竹骨分街制作，跟着城中师傅学一门手艺。'],
  ['15_003','药','丹药医术','四海药商聚于山湾，青囊义诊堂里可见各地医者。'],
  ['01_005','关','边塞行旅','绿洲清泉旁的西漠雄关，往北通马市，往南便是荒漠。'],
  ['11_005','市','水乡商贸','三道河堤隔开桑圩、水市与王城，春日正好赶集。'],
  ['17_006','禅','古寺问道','寺塔藏在烟雨楼台之间，朝中士族好清谈玄理。']
].map(([id,seal,tag,desc])=>({...getPlace('loc_fj_'+id),seal,tag,desc}));
const towns=places.filter(p=>['聚落','港口','城市'].includes(p.type));
function placesScreen(){
  const extra=!starts.some(x=>x.id===s.loc);
  return '<div class="locations"><div class="locheading"><p class="sub">选一处故乡，不消耗开局点数。</p>'+btn('places',icon('search')+'自选地名','','quiet')+'</div>'+
   '<div class="towns">'+starts.map(p=>'<button class="town" data-a="where" data-v="'+p.id+'" aria-pressed="'+(s.loc===p.id)+'"><span class="townSeal">'+p.seal+'</span><span><b>'+p.name+'</b><small>'+p.domain+' · '+p.tag+'</small></span><p>'+p.desc+'</p></button>').join('')+'</div>'+
   '<div class="local"><span>'+icon('map')+(extra?'自选地名':'出生地')+'　<b>'+esc(loc().domain+' · '+loc().name)+'</b></span>'+field('spot','具体地点',s.spot,24,'具体地点（选填）')+'</div></div>';
}
function openSearch(){
  search='';
  open('自选出生地','<div class="search">'+icon('search')+field('search','搜索地名','',30,'输入州名或地名')+'</div><div id="placesList"></div>');
  showList();modal.querySelector('input').focus();
}
function showList(){
  const q=search.trim();
  const list=q?towns.filter(p=>(p.domain+p.name).includes(q)).sort((a,b)=>Number(b.name===q)-Number(a.name===q)).slice(0,6):[];
  $('placesList').innerHTML=!list.length?'<p class="note">'+(q?'没找到这处城镇。请换个地名试试。':'可选凡界的城市、港口和聚落，如「霜花城」。')+'</p>':'<div class="places">'+list.map(p=>
   '<button class="choice" data-a="where" data-v="'+p.id+'" aria-pressed="'+(s.loc===p.id)+'"><b>'+esc(p.name)+'</b><small>'+esc(p.domain+' · '+p.type)+'</small></button>').join('')+'</div>';
}
function world(){
  return '<div class="storylist">'+stories.map((a,i)=>'<button aria-pressed="'+(s.story===i)+'" data-a="story" data-v="'+i+'">'+icon(['hill','scroll','edit'][i])+'<b>'+a.name+'</b><small>'+(i===2?'自拟开篇':getPlace(a.id).domain+' · '+getPlace(a.id).name)+'</small></button>').join('')+'</div>'+
    '<div class="storymeta"><span>'+icon('map')+esc(locationText())+'</span><span>'+dateText()+'</span></div>'+
    '<div>'+label('开篇','<small>可自行改写</small>')+'<textarea aria-label="开篇" placeholder="写下你在此地遇见的第一件事……" maxlength="600" data-f="prose" rows="5">'+esc(s.prose)+'</textarea></div>'+
    '<p class="tip">出生地为'+esc(loc().domain+' · '+loc().name)+'。选择故事仅决定开篇场景，出生地保留。</p>';
}
function locationText(){
  if(s.story===2)return [loc().domain,loc().name,s.spot].filter(Boolean).join(' · ');
  const a=stories[s.story],n=getPlace(a.id);
  return [n.domain,n.name,a.spot].join(' · ');
}
function supplies(){
  return '<div class="supHead"><span>'+icon('box')+'基础行装　'+(sample?fmt(sample.p.持有.灵石)+' 灵石 · '+sample.装备.length+' 件装备':'')+'</span>'+btn('gear','查看行装'+icon('next'),'','quiet')+btn('skills','修习与伙伴'+icon('next'),'','quiet')+'</div>'+
    label('额外添置','<small>已用 '+goodsCost()+' 点</small>')+'<div class="goods">'+stock.map(([key,title,desc,cost],i)=>
    '<div class="item '+(s.basket[i]?'added':'')+'"><i>'+icon(key)+'</i><div><b>'+title+'</b><small>'+desc+' · '+cost+' 点</small></div><div class="count"><button data-a="minus" data-v="'+i+'" aria-label="减少'+title+'" '+(!s.basket[i]?'disabled':'')+'>−</button><strong>'+s.basket[i]+'</strong><button data-a="plus" data-v="'+i+'" aria-label="增加'+title+'" '+(left()<cost?'disabled':'')+'>+</button></div></div>').join('')+'</div>';
}
const summaryRow=(title,words,n)=>btn('step','<small>'+title+'</small><span>'+esc(words)+'</span>'+icon('edit'),n,'lineItem');
function confirmPage(){
  if(!sample)return '';
  return '<div class="two recap">'+portrait(false)+'<div class="rollup">'+
    summaryRow('难度',degree[s.level][0]+' · 已用 '+used()+' / '+allowance()+' 点',2)+
    summaryRow('身份',[(s.sex?'女':'男'),s.race,s.origin,s.birth,realm()].filter(Boolean).join(' · '),3)+
    summaryRow('根基',rootLabel()+' · '+s.body,3)+
    summaryRow('出生地',[loc().domain,loc().name,s.spot].filter(Boolean).join(' · '),4)+
    summaryRow('故事',stories[s.story].name+' · '+locationText(),5)+
    summaryRow('行装',fmt(sample.p.持有.灵石)+' 灵石 · '+sample.装备.length+' 件装备 · '+sample.功法.length+' 门功法'+(sample.伙伴.length?' · '+sample.伙伴[0].名称:''),6)+
    summaryRow('添置',goodsLabel(),6)+
    '<div class="opening"><p>'+esc(s.prose)+'</p></div></div></div>';
}

function open(title,html){
  modal.dataset.panel='';
  modal.innerHTML='<div class="modalHead"><h3 id="dialog-title">'+title+'</h3>'+btn('close',icon('close'),'','quiet','关闭')+'</div>'+html;
  if(!modal.open)modal.showModal();
}
function presetsMenu(){
  open('开局预设','<div class="presets">'+['雪谷巡山','萍水仙缘','凡人医者'].map((t,i)=>btn('preset','<i class="face f'+presets[i].sex+'"></i><span><b>'+t+'</b><small>'+['沈青舟 · 元婴前期 · 名门弟子','陆长青 · 炼气前期 · 旧卡试排','林晚棠 · 凡人 · 自由开局'][i]+'</small></span>'+icon('next'),i,'preset')).join('')+
    '</div><p class="note">选用预设会替换当前试选。可先封存为本地文件，稍后读取。</p><div class="pair">'+btn('save',icon('save')+'封存当前','','light')+btn('load',icon('book')+'读取封存','','light')+'</div>');
}

function ending(){
  open('开卷 · '+stories[s.story].name,'<div class="endArt"></div><p class="eyeline">'+esc(dateText())+'</p><h4>'+esc(locationText())+'</h4><p class="passage">'+esc(s.prose)+'</p><p class="note">此处为开篇试读，未创建聊天或写入 MVU。</p><div class="pair">'+btn('close','返回调整','','light')+btn('save',icon('save')+'封存选择','','light')+'</div>');
}
function save(){
  if(!valid())return;
  s.elem=s.roots[0];
  const data={版本:'朱砂试选1',选择:s,开局预算:{上限:allowance(),剩余:left()},自选根基:{灵根:rootLabel(),体质:s.body},额外资材:goodsLabel(),生成入参:request(),抽样编号:s.seed};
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
  if(key==='sex')identity(Number(v));
  else if(Array.isArray(s[key])){
    const arr=s[key],i=arr.indexOf(v);
    if(i>=0){if(key==='fight'&&arr.length===1){toast('请至少保留一项战斗倾向');return;}arr.splice(i,1)}
    else arr.push(v);
  }else {
    s[key]=v;
    if(key==='race')s.origin='';
    if(key==='birth'&&v==='家道中落')s.wealth='平常';
  }
  update();
}

const modal=$('dialog');
function render(){
  $('book').dataset.step=step;
  $('cover').hidden=step!==0;
  $('inner').hidden=step===0;
  if(!step)return;
  if(step>=3)calculate();
  $('progress').innerHTML=names.map((n,i)=>'<button aria-label="'+n+'" data-a="step" data-v="'+i+'" '+(i===step?'aria-current="step"':'')+' class="'+(step>i?'done':'')+'"><i><span>'+(step>i?icon('check'):'壹贰叁肆伍陆柒捌'[i])+'</span></i><b>'+n+'</b></button>').join('');
  $('title').innerHTML=stages[step]+wing;
  $('meter').innerHTML=budget();
  $('fields').innerHTML=[null,()=>'<div class="reserve">'+lotus+'<p>此页暂留空</p></div>',difficulty,foundation,placesScreen,world,supplies,confirmPage][step]()+
    (step>=3 && error?'<p class="error">'+esc(error)+'</p>':'')+
    (left()<0&&step>=2?'<div class="alert" role="alert">超出预算 '+(-left())+' 点，请调整选择。'+btn('clear','恢复零点配置','','quiet')+'</div>':'');
  $('foot').innerHTML=btn('step',icon('next','prev')+(step===1?'返回封面':'上一步'),step-1,'back')+
    (step===7?btn('save',icon('save')+'封存','','back'):'')+
    primary('next',step===7?'预览开篇':(step===1?'跳过检查':'下一步')+icon('next'));
}
function valid(){
  if(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim())){toast('请在先天根基页留下有效姓名');return false}
  if(!s.prose.trim()){toast('请在开局故事页写下开篇');return false}
  if(left()<0){toast('点数不足，请调整根基或资材');return false}
  calculate();
  if(error){toast(error);return false}
  return true;
}
function go(n){
  if(n>=7&&!valid())return;
  if(step===3&&n>3&&(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim()))){toast('请先留下有效姓名');return}
  if(step===5&&n>5&&!s.prose.trim()){toast('请先写下开篇');return}
  if(n>step&&step>=2&&left()<0&&n!==3&&n!==6){toast('超出开局预算，请调整根基或资材');return}
  step=n;render();
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)$(step?'workspace':'cover').animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210});
  window.scrollTo(0,0);
}
function showExtra(a){
  if(a==='advanced')advanced();
  if(a==='skills')open('修习与伙伴',skills()+btn('close','完成','','light'));
  if(a==='gear')open('基础行装',gear()+btn('roll',icon('refresh')+'重新推演行装','','light')+btn('close','完成','','light'));
  modal.dataset.panel=a;
}
function update(){
  const panel=modal.open?modal.dataset.panel:null;
  render();if(panel)showExtra(panel);
}
function chooseElement(e){
  let a=s.roots;
  if(e==='混沌'||a.includes('混沌'))a=[e];
  else if(a.includes(e)){
    if(a.length===1)return toast('至少保留一种属性');
    a=a.filter(x=>x!==e);
  }else{
    if(a.length>=4)return toast('最多选四种五行，请先取消一项');
    a=[...a,e].sort((x,y)=>elements.indexOf(x)-elements.indexOf(y));
  }
  s.roots=a;s.elem=a[0];
  render();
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
  if(!b){if(!step&&ev.target.closest('#cover'))go(1);return}
  const {a,v,k}=b.dataset;
  switch(a){
    case 'step':go(+v);break;
    case 'next':if(step!==7)go(step+1);else if(valid())ending();break;
    case 'theme':theme(!night);break;
    case 'level':s.level=+v;render();break;
    case 'clear':Object.assign(s,{...newChoices(),level:s.level});render();break;
    case 'budget':breakdown();break;
    case 'pick':pick(k,v);break;
    case 'dice':s.name=随机姓名(new Set([s.name]));render();break;
    case 'element':chooseElement(v);break;
    case 'body':s.body=v;render();break;
    case 'roll':s.seed=roll();update();break;
    case 'origins':open('原身示例','<div class="gridex">'+种族表[s.race].map(n=>btn('origin',n,n,'light')).join('')+'</div>');break;
    case 'origin':s.origin=v;modal.close();render();break;
    case 'tab':tab=+v;update();break;
    case 'advanced':case 'gear':case 'skills':showExtra(a);break;
    case 'places':openSearch();break;
    case 'where':modal.close();if(s.loc!==v){s.loc=v;s.spot=''}render();break;
    case 'story':changeStory(+v);break;
    case 'switch':modal.close();s.story=+v;s.prose=stories[s.story].text;render();break;
    case 'plus':if(left()>=stock[v][3])s.basket[v]++;render();break;
    case 'minus':if(s.basket[v])s.basket[v]--;render();break;
    case 'presets':presetsMenu();break;
    case 'preset':preset(+v);modal.close();go(2);break;
    case 'close':modal.close();break;
    case 'save':save();break;
    case 'load':$('file').click();break;
  }
});
document.addEventListener('input',ev=>{
  const f=ev.target,k=f.dataset.f;if(!k)return;
  if(k==='search'){search=f.value;showList();return;}
  if(k==='L'){
    const was=!!s.L;s.L=Number(f.value);
    if(was!==!!s.L){s.birth=s.L?'名门弟子':'平民出身';s.fight=s.L?['御物']:['炼体'];s.buddy=s.L?'随缘':'独行';s.flavor='';}
  }else if(['yin','yang'].includes(k))s[k]=JSON.parse(f.value);
  else s[k]=f.value;
  if(f.tagName==='SELECT')update();
});

function readChoices(data){
  const c=data?.选择;
  const check=ok=>{if(!ok)throw Error('请选择本页封存的开局试选文件')};
  check(c && typeof c==='object');
  if(data?.版本==='玉阙试选1'){
    Object.assign(c,newChoices(),{roots:[c.elem]});
    if(!towns.some(p=>p.id===c.loc))c.loc=towns.find(p=>p.domain===getPlace(c.loc)?.domain)?.id;
  }
  else check(data?.版本==='朱砂试选1');
  check(Object.keys(c).length===Object.keys(s).length&&Object.keys(s).every(k=>Object.hasOwn(c,k)));
  check(Number.isInteger(c.level)&&!!degree[c.level]&&physiques.some(x=>x.name===c.body));
  check(Array.isArray(c.basket)&&c.basket.length===stock.length&&c.basket.every(n=>Number.isInteger(n)&&n>=0&&n<=40));
  check(Array.isArray(c.roots)&&c.roots.length>=1&&c.roots.length<=4&&new Set(c.roots).size===c.roots.length&&
    c.roots.every(x=>elements.includes(x))&&(!c.roots.includes('混沌')||c.roots.length===1));
  const enums={sex:[0,1],yin:[true,false,null],yang:[true,false,null],race:字段.种族.enum,
    birth:Object.keys(c.L?births:mortalBirths),L:字段.L.enum,talent:字段.天资.enum.slice(0,4),elem:字段.五行倾向.enum,power:字段.同阶实力.enum.slice(0,3),
    wealth:['平常','家境贫寒','家境富裕'],buddy:['随缘',...伙伴经历],flavor:['','寒霜、穿透','灼烧、引爆','吸血、回血护盾'],story:[0,1,2]};
  for (const [k,opts] of Object.entries(enums))check(opts.includes(c[k]));
  for (const [k,max] of Object.entries({name:10,origin:16,spot:24,prose:600}))check(typeof c[k]==='string'&&c[k].length<=max);
  check(c.name.trim()&&c.prose.trim()&&towns.some(p=>p.id===c.loc)&&Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff);
  for(const [k,items] of [['fight','战斗倾向'],['craft','生产倾向']]){
    check(Array.isArray(c[k])&&c[k].every(v=>字段[items].items.enum.includes(v))&&new Set(c[k]).size===c[k].length);
  }
  check(c.fight.length && !['__proto__','constructor','prototype'].includes(c.name.trim()));
  return c;
}
$('file').onchange=async ev=>{
  const file=ev.target.files[0];if(!file)return;
  const before=s;
  try{
    if(file.size>50000)throw Error('文件过大');
    s=readChoices(JSON.parse(await file.text()));
    calculate();if(error)throw Error(error);
    search='';step=2;tab=0;modal.close();render();toast('已读取封存');
  }catch(e){s=before;modal.close();render();toast('读取失败，请选择本页封存的文件');}
  ev.target.value='';
};
preset(1);
s.name='苏照月';identity(1);
render();
