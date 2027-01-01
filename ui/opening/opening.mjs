import '../theme.js';
import { bindPickers } from './picker.mjs';
import { editPortrait, frameAvatar, validatePortrait } from './portrait.mjs';
import { painting, portrait } from './paintings.mjs';
import { realmTrigger, chooseRealm } from './realm.mjs';
import { openGlass } from './glass.mjs';
import { bindScroll, bindPaging, seal } from './scroll.mjs';
import { mountAtlas, loadAtlasData } from './atlas.mjs';
import { createAtmosphere } from './atmosphere.mjs';
import { newBasket, suppliesCost, suppliesLabel, supplyDefinitions } from './loadout.mjs';
import { renderSupplies, handleSupply, renderSupplySummary, editSupply, refreshSupplyOffers } from './supplies.mjs';
import { 创建样本, 字段, 境界项, 随机姓名 } from '../../lib/character/profile/model.mjs';
import { trainedSkills, trainingCost, trainingLabel, renderTraining, handleTraining } from './training.mjs';
import { newKit, kitCost, kitLabel, renderStudy, editStudy, refreshStudyBudget, handleKit } from './study-kit.mjs';
import { renderRelics, renderRelicScene, viewRelic, bindRelicKeys, relicLabel } from './relics.mjs';
import { storyArt, storyCrop, storyParagraphs, storyStart, ensureStory, storyEditing, storyIdentity, validateStory, bindStory, renderStory, handleStory } from './stories.mjs';
import { renderPartners, partnerLabel, handlePartner } from './partners.mjs';
import { yearsButton, openYears, resolveYears } from './years.mjs';
import { choiceVersion, degree, elements, newChoices, freeRoots, rootPrices, rootPrice, stories, presets, sexLabel, presetChoices, sampleRequest, parseChoices, isHome, availablePoints } from './choices.mjs';

import { gradeCost, rootTitle, rootSpecial, spiritualRoot, raceSlip, raceNote, inscription, bodyPanel, bodyDetail, fiveLine,
  stats, foundationSeal, foundationRecord, rollBody, designBody } from './foundation.mjs';
import { icon, coin, orbit, brush, moonPhase } from './icons.mjs';

// 预览从本地读取既有的浏览器数据包，离线导出时直接嵌入。
const embedded=/*PREVIEW*/null;
const tt=window.frameElement?.remakeOpening;
const canSend=tt&&!tt.previewOnly;
const packaged=new URLSearchParams(location.search).has('tt');
document.documentElement.toggleAttribute('data-tt',!!tt);
// 由外层在打开时固定当前发行，只读取同源的开局公开资料。
let releaseView;
if(tt?.preview){
  try{releaseView=await tt.preview()}
  catch{
    const note=document.createElement('p');
    note.textContent='原版开局资料缺失或校验失败。请关闭本页，在当前局与恢复中核对版本。';
    note.setAttribute('role','alert');
    document.body.replaceChildren(note);
    throw Error('开局资料不可用');
  }
}
const catalog=releaseView?.catalog??embedded?.catalog??(await (await fetch('../../data/characters.json')).json()).map(({name,title,aliases})=>({name,title,aliases}));
const graph=releaseView?.places??embedded?.places ?? (await (await fetch('../../data/fanjie_graph.json')).json()).nodes;
const places=graph.filter(n=>!n.hidden).sort((a,b)=>a.id.localeCompare(b.id));
const images=new Map();
function art(id){
  if(images.has(id))return images.get(id);
  let src;
  if(packaged)src='media/'+id+(painting[id]?.endsWith('.png')?'.png':'.webp');
  else if(embedded?.art[id]){
    const [type,b64]=embedded.art[id];
    let bytes;
    if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(b64);
    else{
      const raw=atob(b64);
      bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    }
    src=URL.createObjectURL(new Blob([bytes],{type}));
  }else if(embedded)src=embedded.landscapes+id+'.webp';
  else if(painting[id])src='../../../../extension/art/'+painting[id];
  else src='../../../../map/'+id.slice(7,9)+'_'+getPlace(id).domain+'/风物/'+id+'.webp';
  if(packaged && tt?.artURL)src=tt.artURL('ui/opening/'+src,src);
  images.set(id,src);
  return src;
}
function avatar(race,sex){
  const {id,x,y,zoom}=portrait(race,sex);
  return '<img src="'+art(id)+'" width="1122" height="1402" alt="" style="--face-x:'+x+'%;--eye-y:'+y+'%;--crop-width:'+zoom*100+'%">';
}


const $=s=>document.getElementById(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const fmt=x=>Number(x).toLocaleString('zh-CN');

// 旧的环境检查页留空，保留各画面、目录跳转与动效使用的稳定编号。
const names=['封面',null,'难度选择','先天根基','出生地','开局故事','初始资材','功法与技艺','天地灵器','初始伙伴','确认'];
const last=names.length-1;
const allowance=()=>degree[s.level][3];
const rootCost=()=>rootPrice(s);
const goodsCost=()=>suppliesCost(s.basket);
const left=()=>availablePoints(s);
const rootLabel=()=>rootTitle(s);
const goodsLabel=()=>suppliesLabel(s.basket);
const stages=['初入仙途',null,'选择难度','先天根基','选择出生地','开局故事','初始资材','功法与技艺','天地灵器','初始伙伴','确认开局'];

$('library').innerHTML=icon('scroll')+'<span>开局预设</span>';
let step=0,s,sample,error='',timer,search='';
const getPlace=id=>places.find(p=>p.id===id);
const realm=()=>境界项.find(([L])=>L===s.L)[1];
const loc=()=>getPlace(s.loc);
const releaseTheme=RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.remakeTheme=RemakeTheme.value;
  document.documentElement.dataset.theme=RemakeTheme.value;
  $('theme').innerHTML=icon(dark?'day':'night')+'<span>'+(dark?'日间':'夜间')+'</span>';
  $('theme').setAttribute('aria-label',dark?'切换至日间模式':'切换至夜间模式');
});
if(tt){
  tt.releaseTheme?.();
  tt.releaseTheme=releaseTheme;
}
const request=()=>sampleRequest(s);
function calculate(){
  error='';
  try { sample=创建样本(request(),s.seed,foundationRecord(s)); }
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
const currentSkills=()=>trainedSkills(s);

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
function refreshBudget(){
  $('heading').querySelector('.budget').outerHTML=budget();
}
// 只重算价格和候选按钮，保留右栏的题名草稿、候选种子与左栏滚动位置。
function refreshTrainingBudget(){
  refreshBudget();
  const points=left();
  if(s.L)refreshStudyBudget(s,points,esc);
  else refreshSupplyOffers(s,points);
  return points;
}
function breakdown(){
  const entries=[['难度 · '+degree[s.level][0],allowance()],['灵根 · '+rootLabel(),-rootCost()],
    ['体质 · '+s.body.名称,-gradeCost(s.body.品阶)],['资材 · '+goodsLabel(),-goodsCost()],...(kitLabel(s)?[['功法典籍 · '+kitLabel(s),-kitCost(s)]]:[]),...(trainingCost(s)?[['技艺修习 · '+Object.keys(s.training).join('、'),-trainingCost(s)]]:[]),['剩余点数',left()]];
  const back=btn('close','返回','','light');
  const actions=left()<0?'<div class="pair">'+back+btn('clear','恢复零点配置','','light')+'</div>':back;
  const guide=s.L?'<p class="note">同阶搭配示例　'+degree[s.level][4]+'</p>':'';
  open('开局预算','<div class="bill">'+entries.map(([k,v])=>'<p><span>'+esc(k)+'</span><b>'+v+' 点</b></p>').join('')+'</div>'+guide+actions);
}
function difficulty(){
  return '<p class="sub">点数用于灵根、体质、资材、功法与技艺。境界和年岁可自由设定。</p>'+
    '<div class="levels">'+degree.map(([name,seal,tag,pts,info],i)=>
      '<button data-a="level" data-v="'+i+'" aria-pressed="'+(s.level===i)+'" class="level">'+moonPhase(i)+
      '<b>'+name+'</b><span>'+tag+'</span><em>'+pts+' <small>点</small></em></button>').join('')+'</div>';
}
// 仅 null 表示没有该性征，false 仍然代表有此性征。特殊组合沿用上一次选择的立绘。
function syncPortrait(c){
  if(sexLabel(c)==='女')c.sex=1;
  if(sexLabel(c)==='男')c.sex=0;
}
function identityPanel(){
  const sex=sexLabel(s),special=sex.length>1;
  return '<div class="choices" aria-label="性别">'+[1,0].map(v=>
    '<button data-a="pick" data-k="sex" data-v="'+v+'" aria-pressed="'+(!special&&v===s.sex)+'"><i class="portrait">'+avatar(s.race,v)+'</i><span>'+(v?'女':'男')+'</span></button>').join('')+
    '<button class="traitSwitch" data-a="sexSettings" title="性征设置 · 外貌描述" aria-label="性征设置，当前'+sex+'" aria-pressed="'+special+'">'+
    icon('阴阳')+(special?'<small>'+sex+'</small>':'')+'</button></div>'+
    '<button class="uploadPortrait" data-a="portrait" aria-haspopup="dialog">'+(s.portrait?icon('edit'):'<svg aria-hidden="true" viewBox="0 0 24 24" class="ic"><path d="M4 14v5h16v-5M12 15V3m-5 5 5-5 5 5"/></svg>')+
    (s.portrait?'调整头像':'上传立绘')+'</button><div class="identity"><div class="name">'+field('name','姓名',s.name,10,'留下姓名')+btn('dice',icon('dice'),'','','随机姓名')+
    '</div><div class="birthLine">'+realmTrigger(s.L)+yearsButton(s)+'</div></div>';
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
    scene();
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
const towns=places.filter(isHome);
function placesScreen(){
  return '<div class="locheading"><span id="mapCount">'+mapCount()+'</span></div>'+
   '<section id="localRecord" aria-live="polite">'+townRecord()+'</section>'+
   '<section class="originSuggestions"><div class="finder">'+btn('places','推荐故乡'+icon('select'),'sects','recommend')+
   btn('wander',icon('dice')+'随缘','','quiet')+btn('places',icon('search')+'搜地名','','quiet')+'</div>'+
   '<div class="towns">'+starts.map(p=>'<button class="town" data-a="where" data-v="'+p.id+'" aria-pressed="'+(s.loc===p.id)+'">'+p.name+'</button>').join('')+'</div></section>'+
   '<label class="local"><span>具体地点</span>'+field('spot','具体地点',s.spot,24,'选填，如山门前')+'</label>';
}
function mapCount(){
  if(atlasMode==='sects')return starts.length+' 处宗门 · 点选山门定故乡';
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
  if(Math.floor(next)!==Math.floor(s.L)&&(priced.length||s.kit.items.length||trainingCost(s))){
    const to=境界项.find(([L])=>L===next)[1];
    open('更换大境界','<p>从'+realm()+'改为'+to+'，原境界的装备、物品、所学与典籍、技艺加点、出战单位将清空，返还 '+(suppliesCost({items:priced})+kitCost(s)+trainingCost(s))+' 点。'+(next===0?'凡人跳过功法与技艺页。':'')+'灵石袋、天地灵器和初始伙伴保留。</p>'+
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
  }
  render();
}
function openSearch(recommend,domain=''){
  search=domain;
  open('自选出生地','<div class="search">'+icon('search')+field('search','搜索地名',search,30,'输入州名、宗门或地名')+'</div><div id="placesList"></div>');
  if(domain)showList(towns.length);
  else showList();
  if(!recommend&&!domain)modal.querySelector('input').focus();
}
function showList(limit=6){
  const q=search.trim();
  const list=q?towns.filter(p=>(p.domain+p.type+p.name).includes(q)).sort((a,b)=>Number(b.name===q)-Number(a.name===q)):starts;
  $('placesList').innerHTML=!list.length?'<p class="note">没找到这处地点，请换个地名试试。</p>':(q?'':'<p class="note">推荐故乡 · 全部 '+starts.length+' 处宗门</p>')+'<div class="places">'+list.slice(0,q?limit:list.length).map(p=>
   '<button class="choice" data-a="where" data-v="'+p.id+'" aria-pressed="'+(s.loc===p.id)+'"><img src="'+art(p.id)+'" loading="lazy" alt=""><b>'+esc(p.name)+'</b><small>'+esc(p.domain+' · '+p.type)+'</small></button>').join('')+'</div>'+(q&&list.length>limit?btn('more','查看更多'+icon('select'),limit+6,'quiet'):'');
}
function world(){return renderStory(s,{locationText,dateText,loc,esc,btn,art})}
function locationText(){
  const {id,spot}=storyStart(s),n=getPlace(id);
  return [n.domain,n.name,spot].filter(Boolean).join(' · ');
}
function supplies(){
  const {id,x}=portrait(s.race,s.sex);
  return renderSupplies(s,left(),{src:art(id),x,custom:!!s.portrait},realm());
}
function confirmPage(){
  if(!sample)return '';
  const view=(n,id,tag,name,detail,story)=>btn('step',
    '<img alt=""'+storyCrop(story,true)+' src="'+art(id)+'"><span class="chapterSeal">'+tag+'</span>'+
    '<span class="chapterName"><strong>'+esc(name)+'</strong>'+icon('edit')+'</span><small>'+esc(detail)+'</small>',n,'scenicPage','修改'+tag);
  let y;
  try{y=resolveYears(s,sample.p)}catch(e){return btn('step',esc(e.message)+icon('edit'),3,'checkStudy')}
  const line=(n,name,t)=>btn('step','<b>'+name+'</b><span>'+(Array.isArray(t)?t.map(part=>'<i>'+esc(part)+'</i>').join(''):esc(t))+'</span>'+icon('edit'),n,'reviewLine');
  const notes=[['原身',s.origin,3],['外貌',s.appearance,3],['身世',s.background,5]]
    .filter(([,v])=>v.trim()).map(([title,v,n])=>btn('step','<b>'+title+'</b><span>'+esc(v.trim())+'</span>'+icon('edit'),n)).join('');
  return '<div class="lifeScroll">'+foundationSeal(s,esc)+
    line(3,'年岁',[y.age+' 岁','寿命 '+y.life+' 年','外观 '+y.look+' 岁'])+
    line(5,'身份',storyIdentity(s))+
    (notes?'<details class="lifeNotes"><summary>'+icon('scroll')+'人物小传'+icon('select')+'</summary>'+notes+'</details>':'')+
    '<section class="firstJourney"><div class="twinScenes">'+
      view(4,s.loc,'故乡',loc().name,[loc().domain,s.spot].filter(Boolean).join(' · '))+
      view(5,storyArt(s),'开篇',stories[s.story].name,locationText(),stories[s.story])+
    '</div><details class="opening"><summary><span>'+esc(s.prose.trim().split(/\r?\n/)[0])+'</span>'+
      '<b><i>展开全文</i><i>收起全文</i>'+icon('select')+'</b></summary>'+
      '<div class="reviewProse">'+storyParagraphs(s.prose,esc)+'</div></details></section>'+
    renderSupplySummary(s.basket)+
    (s.L?line(7,'所学',kitLabel(s)||'未选择'):'')+
    (trainingCost(s)?line(s.L?7:6,'技艺',trainingLabel(s,currentSkills())):'')+line(8,'天地灵器',relicLabel(s))+line(9,'伙伴',partnerLabel(s))+'</div>';
}

function open(title,html,stamp=''){
  document.body.append(notice);
  openGlass(modal,art,title,html,stamp);
}
function presetsMenu(){
  open('开局预设','<div class="presets">'+['雪谷巡山','萍水仙缘','凡人医者'].map((t,i)=>btn('preset','<i class="face">'+avatar(presets[i].race,presets[i].sex)+'</i><span><b>'+t+'</b><small>'+['沈青舟 · 元婴前期 · 天玄剑宗','陆长青 · 炼气前期','林晚棠 · 凡人 · 自由开局'][i]+'</small></span>'+icon('next'),i,'preset')).join('')+
    '</div><p class="note">选用预设或读取封存会替换当前试选，直接进入确认开局页。确认前仍可调整。</p><div class="pair">'+btn('save',icon('save')+'封存当前','','light')+btn('load',icon('book')+'读取封存','','light')+'</div>');
}

async function embark(button){
  if(!canSend||button.disabled||!valid())return;
  button.disabled=true;
  button.textContent='正在写入开局…';
  modal.inert=true;
  modal.oncancel=e=>e.preventDefault();
  try{await tt.start(structuredClone(s))}
  catch(e){
    modal.inert=false;
    modal.oncancel=null;
    button.disabled=false;
    button.textContent='发送开局设定';
    toast(e.message);
  }
}
function ending(){
  const note=tt?.previewOnly?'当前聊天已有进度。可封存这份选择，在未开篇的聊天中读取。':canSend?'将在「'+esc(tt.card)+'」的当前聊天中保存人物，发送开局设定并请 AI 写下第一幕。':'此处为开篇试读，未创建聊天或写入 MVU。';
  const action=canSend?btn('embark','发送开局设定','','light commitBody'):btn('save',icon('save')+'封存选择','','light');
  open('开卷 · '+stories[s.story].name,'<div class="endArt"><img alt=""'+storyCrop(stories[s.story],true)+' src="'+art(storyArt(s))+'"></div><p class="eyeline">'+esc(dateText())+'</p><h4>'+esc(locationText())+'</h4><div class="passage">'+storyParagraphs(s.prose,esc)+'</div><p class="note">' +note+'</p><div class="pair">'+btn('close','返回调整','','light')+action+'</div>');
}
function save(){
  if(!valid())return;
  s.elem=s.roots[0];
  const data={版本:choiceVersion,选择:s,性征:{性别:sexLabel(s),元阴:s.yin,元阳:s.yang},外貌:s.appearance.trim(),身世:s.background.trim(),开局预算:{上限:allowance(),剩余:left()},自选根基:foundationRecord(s),初始资材:supplyDefinitions(s.basket),初始所学:kitLabel(s),技艺熟练度:currentSkills(),天地灵器:relicLabel(s),修习试算入参:request(),抽样编号:s.seed};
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
  const focusSex=key==='sex'&&document.activeElement?.matches(':focus-visible');
  if(key==='sex'){
    if(sexLabel(s)===(Number(v)?'女':'男'))return;
    identity(Number(v));
  }
  else {
    s[key]=v;
  }
  render();
  if(focusSex)document.querySelector('.choices [data-k="sex"][aria-pressed="true"]')?.focus({preventScroll:true});
}

const modal=$('dialog');
bindPickers(art);
bindRelicKeys($('fields'));
modal.onclose=()=>document.body.append(notice);
const coverName=()=>matchMedia('(max-width: 700px) and (max-aspect-ratio: 4/5)').matches?'cover':'vista';
let atlas=null,atlasSource=embedded?.atlas,atlasPending,atlasMode='sects';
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
    atlas=mountAtlas(host,{towns,art,selected:s.loc,onPick:id=>chooseTown(id,false),resources,
      mode:atlasMode,onMode(value,detail){
        atlasMode=value;
        $('mapCount').textContent=detail?'点选地名定故乡':mapCount();
      }
    });
  };
  if(atlasSource)attach(atlasSource);
  else (atlasPending??=packaged?fetch("media/atlas.json").then(r=>r.json()):loadAtlasData()).then(attach).catch(()=>{
    host.textContent='载入舆图失败，可在地名检索中选择故乡。';
    atlasPending=null;
  });
}
let displayedPortrait=null;
function positionPhoto(img,p){
  img.width=p.w;img.height=p.h;
  img.style.setProperty('--face-x',100*p.x/p.w+'%');
  img.style.setProperty('--face-y',100*p.y/p.h+'%');
}
function scene(){
  const node=$('scene'),book=$('book');
  if(step!==4&&atlas){atlas.destroy();atlas=null}
  const brand=btn('step','本格修仙<i class="brandsign"></i>',0,'brand','返回封面');
  if(step===8)return renderRelicScene(s,node,art,brand);
  if(step===4){
    if(node.dataset.image!=='atlas'){
      node.dataset.image='atlas';
      node.className='imagezone atlasZone';
      node.innerHTML='<div id="atlasHost"></div>';
      createMap();
    }
    return;
  }
  if(step===6||step===7){
    node.dataset.image='kit';
    node.className='imagezone';
    node.innerHTML='';
    book.style.setProperty('--scene-source','url("'+art('cloud')+'")');
    return;
  }
  const hero=[3,last].includes(step)?portrait(s.race,s.sex):null, story=stories[s.story];
  const src=[coverName(),null,'ascent',hero?.id,null,storyArt(s),null,null,null,'meeting',hero?.id][step];
  const title=['本格修仙',null,degree[s.level][0],s.name,'',story.name,s.name,'',null,'山门相逢',s.name][step];
  const detail=['','',degree[s.level][4],'','',locationText(),s.race+' · '+realm(),'',null,'山海长路，故人同行',[sexLabel(s),s.race,realm()].join(' · ')][step];
  const legend=step===3?identityPanel():step===last?btn('step','<strong>'+esc(s.name)+'</strong><span>'+icon(s.race)+esc(detail)+icon('edit')+'</span>',3,'identity caption','修改身份与根基'):step<2?'':'<div class="identity caption"><strong>'+esc(title)+'</strong><span>'+esc(detail)+'</span></div>';
  const photo=hero?s.portrait:null;
  node.className='imagezone '+(hero?'hero':step===0?'full':step===5?'narrative':'landscape');
  node.classList.toggle('customHero',!!photo);
  if(node.dataset.image!==src||displayedPortrait!==photo){
    displayedPortrait=photo;
    node.dataset.image=src;
    const picture=photo?.image??art(src);
    book.style.setProperty('--scene-source','url("'+(photo?art('cloud'):picture)+'")');
    node.innerHTML='<div class="art"><img alt="" decoding="async"'+(step===5?storyCrop(story):'')+'></div><div class="overlay"></div>';
    const im=node.querySelector('img');
    if(photo){
      im.className='customPainting';
      positionPhoto(im,photo);
    }else if(hero){
      im.width=1122;im.height=1402;im.fetchPriority='high';
      im.style.setProperty('--face-x',hero.x+'%');
      // 以眼睛为中心，较短的一侧也要能铺满半幅，避免偏移后露出直边。
      im.style.setProperty('--frame-width',5000/Math.min(hero.x,100-hero.x)+'%');
    }
    im.onerror=()=>{im.onerror=null;im.src=art('cloud')};
    im.src=picture;
    im.alt=hero?s.race+(s.sex?'女':'男')+'主角':step===0?'月下执剑的女修':step===2?'临渊问道路':step===9?'两位修士在山门外相逢':story.name;
  }
  node.querySelector('.overlay').innerHTML=(step?brand:'')+legend;
  if(photo&&step===3)frameAvatar(node.querySelector('[data-k="sex"][data-v="'+s.sex+'"] img'),photo);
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
const pages=()=>names.map((_,i)=>i).filter(i=>names[i]&&(i!==7||s.L!==0));
const adjacent=(n,dir)=>{
  const order=pages();
  return order[order.indexOf(n)+dir]??-1;
};
const pageNumber=i=>String(pages().indexOf(i)+1).padStart(2,'0');
function contents(){
  open('开局目录','<div class="contents">'+pages().map(i=>btn('jump','<i>'+pageNumber(i)+'</i>'+icon(['night',null,'hill','灵族','map','scroll','box','book','珮','和合','check'][i])+names[i]+(i===step?icon('check'):''),i,i===step?'active':'')).join('')+'</div>');
}
const primary=text=>btn('next',brush+'<span>'+text+'</span>','','next');
function render(){
  $('book').dataset.step=step;
  if(step>=3)calculate();
  scene();
  motion.scene(step,$('scene').dataset.image);
  const turn=(dir,title)=>'<button class="turn" data-a="turn" data-v="'+dir+'" aria-label="'+title+'" title="'+title+'">'+icon('prev')+'</button>';
  $('progress').innerHTML=step?turn(-1,'右滑返回 · '+names[adjacent(step,-1)])+btn('contents','<b>'+pageNumber(step)+'</b><small>/ '+pages().length+'</small><span class="phases" aria-hidden="true">'+pages().map(i=>'<i class="'+(step===i?'now':i<step?'done':'')+'"></i>').join('')+'</span>','','progress','开局目录')+(step<last?turn(1,'左滑继续 · '+names[adjacent(step,1)]):''):'';
  const difficultySeal=step===last?btn('step',moonPhase(s.level)+degree[s.level][0],2,'difficultySeal','调整开局难度'):'';
  $('heading').innerHTML=step?'<h1>'+stages[step]+'</h1>'+difficultySeal+budget():'';
  $('fields').innerHTML=[
    titleArt,null,
    difficulty,foundation,placesScreen,world,supplies,()=>renderStudy(s,left(),esc),()=>renderRelics(s),()=>renderPartners(s),confirmPage
  ][step]()+(step>=3 && error?'<p class="error">'+esc(error)+'</p>':'');
  if(step===5)bindStory(s);
  if(step===6&&s.portrait){
    const img=document.querySelector('.kitPortrait>img');
    positionPhoto(img,s.portrait);
    img.src=s.portrait.image;
  }
  $('foot').innerHTML=!step?seal():step===last?btn('save',icon('save')+'封存','','back')+primary(canSend?'确认开篇':'预览开篇'):'';
}
const cover=bindScroll($('book'),motion,displayPage,()=>adjacent(0,1));
// 预先解码卷后所见的第一张图，避免初次滑动露白。
const firstArt=new Image();
firstArt.src=art('ascent');
firstArt.decode().catch(()=>{});
function valid(){
  if(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim())){toast('请在先天根基页留下有效姓名');return false}
  try{
    validateStory(s);
    readChoices({版本:choiceVersion,选择:s});
  }catch(e){toast(e.message);return false}
  if(left()<0){toast('点数不足，请调整根基、资材、功法或技艺');return false}
  calculate();
  if(error){toast(error);return false}
  try{resolveYears(s,sample.p)}catch(e){toast(e.message);return false}
  return true;
}
function canTurn(n){
  if(!pages().includes(n)||n===step)return false;
  if(storyEditing(s)){toast('请先暂存或取消改写');return false}
  if(n===5)ensureStory(s);
  if(n===last&&!valid())return false;
  if(step===3&&n>3&&(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim()))){toast('请先留下有效姓名');return}
  if(step===5&&n>5){try{validateStory(s)}catch(e){toast(e.message);return false}}
  if(n>step&&step>=2&&left()<0&&n!==3&&n!==6&&n!==7){toast('超出开局预算，请调整根基、资材、功法或技艺');return}
  return true;
}
function displayPage(n){
  notice.classList.remove('show');
  step=n;render();
  $('workspace').scrollTop=0;
  window.scrollTo(0,0);
}
const paging=bindPaging($('book'),motion,names,canTurn,displayPage,adjacent);
function go(n){
  if(step===0&&n===adjacent(0,1)){cover.start();return}
  if(!canTurn(n))return;
  cover.clear();
  const previous=step;
  displayPage(n);
  motion.turn(previous,n);
  if(motion.enabled()&&step!==last){
    for(const child of $('fields').children) child.animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210});
  }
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
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-a],.trainHit[data-a]');
  if(!b){if(!step&&ev.target.closest('#book')&&!ev.target.closest('.tools'))go(adjacent(0,1));return}
  const {a,v,k}=b.dataset;
  const ctx={open,modal,toast,render,art,esc,btn,field,button:b,catalog};
  if(a.startsWith('story-'))return handleStory(s,a,v,ctx);
  if(a.startsWith('partner-'))return handlePartner(s,a,v,ctx);
  if(a.startsWith('train-'))return handleTraining(s,a,v,{button:b,sample,left:left(),refresh:refreshTrainingBudget,toast});
  if(a.startsWith('kit-'))return handleKit(s,a,v,{...ctx,left:left(),sample});
  if(a.startsWith('supply-')){
    handleSupply(s,a,v,left(),{open,toast,modal,button:b,motion,refreshBudget});
    return;
  }
  switch(a){
    case 'motion':motion.toggle();break;
    case 'chooseRealm':chooseRealm(s.L,{open,modal,art,commit:commitRealm});break;
    case 'realmChange':modal.close();s.kit=newKit();s.training={};s.basket.items=s.basket.items.filter(x=>x.kind==='灵石');changeRealm(+v);break;
    case 'years':if(sample)openYears(s,sample,{open,modal,render,realm});else toast(error);break;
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
    case 'embark':void embark(b);break;
    case 'next':if(step!==last)go(adjacent(step,1));else if(valid())ending();break;
    case 'theme':RemakeTheme.toggle();break;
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
    case 'skills':if(!s.L)open('凡人技艺',renderTraining(s,currentSkills(),left())+btn('close','完成','','light'));break;
    case 'portrait':editPortrait(s,{open,modal,render,toast});break;
    case 'relicZoom':viewRelic(s,art);break;
    case 'relic':{
      const scroll=$('fields').scrollTop;
      s.relic=v;
      render();
      $('fields').scrollTop=scroll;
      document.querySelector('.relicChoice[aria-pressed=true]').focus({preventScroll:true});
      break;
    }
    case 'places':openSearch(v==='sects');break;
    case 'stateTowns':openSearch(false,v);break;
    case 'where':if(modal.open)modal.close();chooseTown(v);break;
    case 'gazetteer':gazetteer();break;
    case 'focusTown':atlas?.select(s.loc,true);break;
    case 'wander':{
      const list=towns.filter(p=>p.id!==s.loc);
      chooseTown(list[Math.floor(Math.random()*list.length)].id);break;
    }
    case 'presets':if(storyEditing(s))toast('请先暂存或取消改写');else presetsMenu();break;
    case 'preset':loadChoice({版本:choiceVersion,选择:presetChoices(+v)},true);break;
    case 'close':modal.close();break;
    case 'save':save();break;
    case 'load':$('file').click();break;
  }
});
document.addEventListener('input',ev=>{
  if(ev.target.dataset.spec?.startsWith('study_'))return editStudy(s,ev.target,left(),esc);
  if(ev.target.dataset.spec)return editSupply(s,ev.target,left());
  const f=ev.target,k=f.dataset.f;if(!k||k==='physName')return;
  if(k==='search'){search=f.value;showList();return;}
  if(k==='appearance')$('lookCount').textContent=f.value.length+' / 300';
  if(k==='background')$('bioCount').textContent=f.value.length+' / 300';
  s[k]=f.value;
});

const readChoices=data=>parseChoices(data,towns,catalog);
let oldChoice=null;
function loadChoice(data,builtIn=false){
  const before=s;
  try{
    const notices=[];
    if(!['月下问道试选8','月下问道试选9','月下问道试选10',choiceVersion].includes(data.版本))notices.push('开局点数已按新规则重算');
    if(!['月下问道试选7','月下问道试选8','月下问道试选9','月下问道试选10',choiceVersion].includes(data.版本))notices.push('开局功法已改为自选，原有随机功法不再赠送');
    if(data.选择?.fight?.length||data.选择?.craft?.length)notices.push('技艺改为按点数修习，已保留原加点，移除倾向赠送值');
    if(data?.选择?.mortalRoot==='未检测')notices.push('未测灵根已改为四灵根，可重新选择');
    if(data?.选择?.basket?.items?.some(x=>x.slot===0||x.kind==='灵石'&&x.spec?.bag===undefined)){
      notices.push('旧灵石袋已按原点数转为每袋 100 枚');
    }
    s=readChoices(data);calculate();
    if(data.选择.story!==s.story)notices.unshift('原开篇与当前人物或故乡不符，已改选《'+stories[s.story].name+'》，可在开局故事查看原因');
    if(error)throw Error(error);
    if(left()<0)notices.unshift('点数不足，请在确认页调整难度或退回部分选择');
    oldChoice=null;search='';modal.close();
    // 文件和内置预设都已按当前规则解析。即使正在确认页也要重新绘制整份选择。
    cover.clear();
    const previous=step;
    displayPage(last);
    if(previous!==last)motion.turn(previous,last);
    if(notices.length||!builtIn)toast(notices.join('。')||'已读取封存');
  }catch(e){s=before;calculate();modal.close();toast('读取失败，请选择本页封存的文件');}
}
$('file').onchange=async ev=>{
  const file=ev.target.files[0];if(!file)return;
  try{
    if(file.size>5242880)throw Error('文件过大');
    const data=JSON.parse(await file.text());
    if(['月下问道试选7','月下问道试选8','月下问道试选9','月下问道试选10',choiceVersion].includes(data.版本)&&data.选择?.portrait){
      const p=data.选择.portrait;
      validatePortrait(p);
      const img=new Image();img.src=p.image;
      await img.decode();
      if(img.naturalWidth!==p.w||img.naturalHeight!==p.h)throw Error('立绘尺寸与封存记录不符');
    }
    if(['朱砂试选1','月下问道试选1'].includes(data.版本)&&Array.isArray(data.选择?.basket)&&data.选择.basket.some(n=>n>0)){
      data.选择.basket=newBasket();
      oldChoice=data;
      open('读取旧版封存','<p>旧版商品没有生成记录。可保留人物、故乡与故事，重新挑选资材。原文件会保留。</p><div class="pair">'+btn('close','取消','','light')+btn('readOld','重新挑选资材','','light')+'</div>');
    }else loadChoice(data);
  }catch(e){modal.close();toast('读取失败，请选择本页封存的文件');}
  ev.target.value='';
};
if(tt)tt.mayClose=()=>{
  if(!storyEditing(s))return true;
  toast('请先暂存或取消改写');
  return false;
};
s=presetChoices(1);
s.name='苏照月';identity(1);
render();

// 离线 file: 预览与酒馆共用两个不携带建档数据的动效信号。
if(location.hash==='#rain' && window.parent!==window){
  const book=$('book');
  book.dataset.hold='';
  function lift(){
    delete book.dataset.hold;
    clearTimeout(timer);
    window.removeEventListener('message',onReveal);
  }
  function onReveal(event){
    if(event.source===window.parent && event.data==='remake-reveal-cover')lift();
  }
  const timer=setTimeout(lift,3800);
  window.addEventListener('message',onReveal);
  const ready=()=>window.parent.postMessage('remake-cover-ready','*');
  const picture=$('scene').querySelector('.art img');
  if(picture?.decode)picture.decode().then(ready,ready);
  else ready();
}
