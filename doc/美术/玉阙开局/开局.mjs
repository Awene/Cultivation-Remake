import { 创建样本, 字段, 境界项, 随机姓名 } from '../../../prototype/character/profile/model.mjs';
import { 种族表, 五维偏向 } from '../../../prototype/character/races.mjs';
import { 伙伴经历 } from '../../../prototype/character/companions.mjs';

const $=s=>document.getElementById(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const list=obj=>obj.map(v=>Array.isArray(v)?v:[v,v]);
const fmt=x=>Number(x).toLocaleString('zh-CN');
const names=['身世','根基','修习','行装','入世','确认'];
const titles=['初定身世','仙途根基','所修之道','随身行装','入世机缘','开卷之前'];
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

const urls=pictures.map(b64=>URL.createObjectURL(new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type:'image/png'})));
urls.forEach((url,i)=>document.documentElement.style.setProperty('--art'+i,'url('+url+')'));
$('frame').innerHTML=corner.repeat(4);
$('library').innerHTML=icon('scroll')+'开局预设';
$('seal').innerHTML=wing+lotus+wing;
let step=0, tab=0, s, sample, error='', timer, province='', search='';
const getPlace=id=>places.find(p=>p.id===id);
const realm=()=>境界项.find(([L])=>L===s.L)[1];
function setStory(index) {
  const a=stories[index];
  Object.assign(s,{story:index,loc:a.id,spot:a.spot,prose:a.text});
}
function preset(i) {
  s=structuredClone(presets[i]); setStory(s.story);
  if(i===2)Object.assign(s,{loc:'loc_fj_04_005',spot:'药铺门前',prose:'晨雾还压在檐下，药铺的门刚卸了一扇。你把今早采来的草药铺在竹筛里，听见街口有人急声唤医。'});
  step=0;tab=0;
}
function request(){
  const r={姓名:s.name.trim()||'无名',种族:s.race,L:s.L,天资:s.talent,同阶实力:s.power,元阴:s.yin,元阳:s.yang,
    生平:[s.birth,s.wealth==='平常'?'':s.wealth,s.L&&s.buddy!=='随缘'?s.buddy:''].filter(Boolean),
    战斗倾向:s.L?s.fight:['炼体'],生产倾向:s.craft};
  if(s.origin.trim()&&种族表[s.race].length)r.原身=s.origin.trim();
  if(s.L){ r.五行倾向=s.elem; if(s.flavor)r.关键词=s.flavor.split('、'); }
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
const rootName=p=>p.灵根.品阶==='未检测'?'灵根未检测':p.灵根.五行.join('')+p.灵根.品阶;
function caption(){
  $('painting').dataset.art=s.sex;
  $('signature').textContent=s.name.trim()||'无名';
  $('signature').classList.toggle('long',s.name.length>5);
  $('who').innerHTML=[s.race,s.birth,realm()].map(t=>'<span>'+esc(t)+'</span>').join('');
  $('traits').innerHTML=sample?[rootName(sample.p),sample.p.体质.名称,sample.p.寿元.年龄+' 岁'].map(x=>'<span>'+esc(x)+'</span>').join(''):'';
}
function face(){
  const table=s.L?births:mortalBirths;
  const origins=种族表[s.race];
  return '<div class="pair first"><div>'+label('姓名')+'<div class="namefield">'+field('name','姓名',s.name,10,'请留下姓名')+btn('dice',icon('dice'),'','roll','随机姓名')+'</div></div><div>'+label('形貌',btn('body','元阴元阳'+icon('select'),'','quiet'))+
    group('sex',['0','1'],2,'sex',v=>'<span class="face f'+v+'"></span>'+(v==='0'?'男':'女'))+'</div></div>'+
    '<div>'+label('种族','<small>'+description(s.race)+'</small>')+group('race',字段.种族.enum,3,'races',v=>icon(v)+'<span>'+v+'</span>')+
    (origins.length?'<div class="origin"><span>原身</span>'+field('origin','原身',s.origin,16,'可填写具体物种或本体')+btn('origins','示例'+icon('select'),'','quiet')+'</div>':'')+'</div>'+
    '<div>'+label('出身')+group('birth',Object.keys(table),4,'births')+'<p class="tip">'+icon('stars')+table[s.birth]+'</p></div>';
}
function statline(){
  if(!sample)return '';
  const p=sample.p;
  return '<div class="attributes">'+Object.entries(p.属性).map(([k,n])=>'<div><small>'+k+'</small><b>'+n+'</b></div>').join('')+'</div>';
}
function foundation(){
  const p=sample?.p;
  return '<div class="pair"><div>'+label('起始境界')+drop('L','起始境界',境界项)+'</div><div>'+label('天资')+drop('talent','天资',字段.天资.enum.filter(x=>x!=='绝世'))+'</div></div>'+
    (s.L?'<div>'+label('五行倾向','<small>其余属性随天资生成</small>')+group('elem',字段.五行倾向.enum,6,'elements',(k,i)=>'<span class="orb o'+i+'">'+k+'</span>')+'</div>':'<div class="info">凡人尚未测灵根，入道后再定五行。</div>')+
    (p?'<div class="reading">'+label('根基推演',btn('roll',icon('refresh')+'重新推演','','quiet','按当前选择重新生成整个人物与行装'))+
    '<div class="split"><div>灵根<b>'+rootName(p)+'</b></div><div>体质<b>'+p.体质.名称+' · '+p.体质.品阶+'</b></div></div>'+statline()+
    '<div class="stats"><span>寿元　'+p.寿元.年龄+' / '+p.寿元.寿命+' 年</span><span>气血　'+fmt(sample.战斗.气血上限)+'</span><span>灵气　'+fmt(sample.战斗.灵气上限)+'</span></div></div>':'')+
    '<p class="note">重新推演会一并更新五维、年龄、功法与行装。</p>';
}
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
  return head+'<div>'+label('初始资材','<span class="money">'+icon('gold')+fmt(a.p.持有.灵石)+' 灵石</span>')+
    '<div class="tabs">'+['装备','功法','行囊','伙伴'].map((n,i)=>btn('tab',n+' <small>'+sets[i].length+'</small>',i,i===tab?'active':'')).join('')+'</div><div class="items">'+
    (sets[tab].length?sets[tab].map(([type,name,q,desc])=>'<details><summary><span>'+esc(type)+'</span><b>'+esc(name)+'</b><span>'+esc(q)+'</span>'+icon('select')+'</summary><p>'+esc(desc||'暂无描述')+'</p></details>').join(''):'<div class="empty">此行暂无'+['装备','功法','随身物品','同行伙伴'][tab]+'。</div>')+'</div></div><p class="note">资材按出身、修习和家境生成。立绘仅作形貌参考。</p>';
}
function locationText(){
  const n=getPlace(s.loc);
  return [n.domain,n.name,s.spot].filter(Boolean).join(' · ');
}
function dateText(){
  const [y,m,d,h,sec]=stories[s.story].date;
  return y+'年'+m+'月'+d+'日　'+h+(sec?'末':'');
}
function world(){
  const node=getPlace(s.loc);
  return '<div>'+label('开局故事','<small>凡界</small>')+'<div class="storylist">'+
    stories.map((a,i)=>'<button aria-pressed="'+(s.story===i)+'" data-a="story" data-v="'+i+'">'+icon(['hill','scroll','edit'][i])+'<span>'+a.name+'</span><small>'+a.tag+'</small></button>').join('')+'</div></div>'+
    '<div>'+label('起始地点','<small>'+dateText()+'</small>')+
    '<div class="pair place">'+btn('places',icon('map')+esc(node.domain+' · '+node.name)+icon('select'),'','picker')+field('spot','具体地点',s.spot,24,'具体地点')+'</div></div>'+
    '<div>'+label('开篇','<small>可自行改写</small>')+'<textarea aria-label="开篇" placeholder="写下你在此地遇见的第一件事……" maxlength="600" data-f="prose" rows="4">'+esc(s.prose)+'</textarea></div>'+
    '<p class="note">'+(s.story===1?'旧卡故事仅作排版试读，未迁入原有剧情条件。':s.story===0?'雪谷沿用新卡样例。选择其他地点会切换至自由开局。':'地点取自凡界地名表，正式接入范围另行确定。')+'</p>';
}
const summaryRow=(title,words,n)=>btn('step','<small>'+title+'</small><span>'+esc(words)+'</span>'+icon('edit'),n,'lineItem');
function confirmPage(){
  if(!sample)return '';
  const p=sample.p;
  return '<div class="rollup">'+
    summaryRow('身世',[s.name,s.race,s.origin,s.birth].filter(Boolean).join(' · '),0)+
    summaryRow('根基',[realm(),p.天资,rootName(p),p.体质.名称].join(' · '),1)+
    summaryRow('修习',[...p.战斗倾向,...p.生产倾向].join('、'),2)+
    summaryRow('资材',fmt(p.持有.灵石)+' 灵石 · '+sample.装备.length+' 件装备 · '+sample.功法.length+' 门功法'+(sample.伙伴.length?' · '+sample.伙伴[0].名称:''),3)+
    summaryRow('入世',locationText(),4)+'</div><div class="opening">'+label(stories[s.story].name,'<small>'+dateText()+'</small>')+'<p>'+esc(s.prose)+'</p></div>';
}
function render(){
  calculate();caption();
  $('progress').innerHTML=names.map((n,i)=>'<button data-a="step" data-v="'+i+'" '+(i===step?'aria-current="step"':'')+' class="'+(step>i?'done':'')+'"><i><span>'+(step>i?icon('check'):'壹贰叁肆伍陆'[i])+'</span></i><b>'+n+'</b></button>').join('');
  $('title').innerHTML=titles[step]+wing;
  $('fields').innerHTML=[face,foundation,skills,gear,world,confirmPage][step]()+ (error?'<p class="error">'+esc(error)+'</p>':'');

  $('foot').innerHTML=(step?btn('step',icon('next','prev')+'上一步',step-1,'back'):btn('random',icon('refresh')+'随机身世','','back'))+
    (step===5?btn('save',icon('save')+'封存','','back'):'')+primary('next',step===5?'预览开篇':'下一步'+icon('next'));
  $('book').dataset.step=step;
}
function valid(requireStory=true){
  if(!s.name.trim()||['__proto__','constructor','prototype'].includes(s.name.trim())){toast('请先留下有效姓名');return false}
  if(requireStory&&!s.prose.trim()){toast('请在入世页写下开篇');return false}
  if(error){toast(error);return false}
  return true;
}
function go(n){
  if(n===5&&!s.prose.trim()){toast('请先写下开篇');n=4;}
  if(n<=step || valid(false)){
    step=n;render();
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches)$('workspace').animate([{opacity:.65,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:190});
    window.scrollTo(0,0);
    if(step && matchMedia('(max-width:820px)').matches)$('progress').scrollIntoView({block:'start'});
  }
}
const modal=$('dialog');
function open(title,html){
  modal.innerHTML='<div class="modalHead"><h3 id="dialog-title">'+title+'</h3>'+btn('close',icon('close'),'','quiet','关闭')+'</div>'+html;
  if(!modal.open)modal.showModal();
}
function presetsMenu(){
  open('开局预设','<div class="presets">'+['雪谷巡山','萍水仙缘','凡人医者'].map((t,i)=>btn('preset','<i class="face f'+presets[i].sex+'"></i><span><b>'+t+'</b><small>'+['沈青舟 · 元婴前期 · 名门弟子','陆长青 · 炼气前期 · 旧卡试排','林晚棠 · 凡人 · 自由开局'][i]+'</small></span>'+icon('next'),i,'preset')).join('')+
    '</div><p class="note">选用预设会替换当前试选。可先封存为本地文件，稍后读取。</p><div class="pair">'+btn('save',icon('save')+'封存当前','','light')+btn('load',icon('book')+'读取封存','','light')+'</div>');
}
function placeList(){
  const query=search.trim();
  const available=places.filter(p=>(!province||p.domain===province)&&(!query||(p.name+p.domain+p.type).includes(query)));
  $('found').innerHTML=available.length?available.map(p=>btn('where','<b>'+esc(p.name)+'</b><small>'+esc(p.domain)+' · '+esc(p.type)+'</small>',p.id,s.loc===p.id?'current':'')).join(''):'<p class="note">没有找到这个地名，请换个关键词。</p>';
  $('found').scrollTop=0;
}
function showPlaces(){
  province='';search='';
  open('选择凡界起点','<div class="pair">'+drop('province','州域',[['','全部州域'],...new Set(places.map(p=>p.domain))],'')+field('search','搜索地名','',30,'搜索地名')+'</div><div id="found"></div>');
  placeList();
}
function traits(){
  const opts=[['true','保有'],['false','已失'],['null','无']];
  open('元阴与元阳','<p class="note">可分别调整。更换形貌时会恢复对应的默认值。</p><div class="pair"><div>'+label('元阴')+drop('yin','元阴',opts,String(s.yin))+'</div><div>'+label('元阳')+drop('yang','元阳',opts,String(s.yang))+'</div></div>'+btn('close','完成','','light full'));
}
function ending(){
  open('开卷 · '+stories[s.story].name,'<div class="endArt"></div><p class="eyeline">'+esc(dateText())+'</p><h4>'+esc(locationText())+'</h4><p class="passage">'+esc(s.prose)+'</p><p class="note">此处为开篇试读，未创建聊天或写入 MVU。</p><div class="pair">'+btn('close','返回调整','','light')+btn('save',icon('save')+'封存选择','','light')+'</div>');
}
function save(){
  if(!valid())return;
  const data={版本:'玉阙试选1',选择:s,生成入参:request(),抽样编号:s.seed};
  const a=document.createElement('a');
  a.download='本格修仙·'+s.name.trim()+'·开局试选.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
const pickOne=xs=>xs[Math.floor(Math.random()*xs.length)];
const roll=()=>Math.floor(Math.random()*0x100000000);
function identity(v){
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
  render();
}
function changeStory(v){
  if(s.story===v)return;
  if(s.prose!==stories[s.story].text||s.spot!==stories[s.story].spot||s.loc!==stories[s.story].id){
    open('更换故事','<p class="passage">将替换已编辑的地点和开篇，人物选择保留。</p><div class="pair">'+btn('close','取消','','light')+btn('switch','更换故事',v,'light')+'</div>');
  }else{setStory(v);render();}
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-a]');if(!b)return;
  const {a,v,k}=b.dataset;
  switch(a){
    case 'step':go(+v);break;
    case 'next':if(step!==5)go(step+1);else if(valid())ending();break;
    case 'pick':pick(k,v);break;
    case 'dice':s.name=随机姓名(new Set([s.name]));render();break;
    case 'random':s.name=随机姓名(new Set([s.name]));identity(pickOne([0,1]));s.race=pickOne(字段.种族.enum);s.origin='';s.birth=pickOne(Object.keys(s.L?births:mortalBirths));if(s.birth==='家道中落')s.wealth='平常';render();break;
    case 'roll':s.seed=roll();render();break;
    case 'origins':open('原身示例','<div class="gridex">'+种族表[s.race].map(n=>btn('origin',n,n,'light')).join('')+'</div>');break;
    case 'origin':s.origin=v;modal.close();render();break;
    case 'tab':tab=+v;render();break;
    case 'body':traits();break;
    case 'story':changeStory(+v);break;
    case 'switch':modal.close();setStory(+v);render();break;
    case 'places':showPlaces();break;
    case 'where':
      if(s.loc!==v){s.loc=v;s.spot='';if(s.story!==2){if(s.prose===stories[s.story].text)s.prose='';s.story=2;}}
      modal.close();render();break;
    case 'presets':presetsMenu();break;
    case 'preset':preset(+v);modal.close();render();window.scrollTo(0,0);break;
    case 'close':modal.close();break;
    case 'save':save();break;
    case 'load':$('file').click();break;
  }
});
document.addEventListener('input',ev=>{
  const f=ev.target,k=f.dataset.f;if(!k)return;
  if(k==='province'||k==='search'){if(k==='province')province=f.value;else search=f.value;placeList();return}
  if(k==='L'){
    const was=!!s.L;s.L=Number(f.value);
    if(was!==!!s.L){s.birth=s.L?'名门弟子':'平民出身';s.fight=s.L?['御物']:['炼体'];s.buddy=s.L?'随缘':'独行';s.flavor='';}
  }else if(['yin','yang'].includes(k))s[k]=JSON.parse(f.value);
  else s[k]=f.value;
  if(f.tagName==='SELECT')render();
  else if(k==='name'||k==='origin'){calculate();caption();}
});

function readChoices(data){
  const c=data?.选择;
  const check=ok=>{if(!ok)throw Error('请选择本页封存的开局试选文件')};
  check(data?.版本==='玉阙试选1'&&c&&Object.keys(c).length===Object.keys(s).length);
  const enums={sex:[0,1],yin:[true,false,null],yang:[true,false,null],race:字段.种族.enum,
    birth:Object.keys(c.L?births:mortalBirths),L:字段.L.enum,talent:字段.天资.enum.slice(0,4),elem:字段.五行倾向.enum,power:字段.同阶实力.enum.slice(0,3),
    wealth:['平常','家境贫寒','家境富裕'],buddy:['随缘',...伙伴经历],flavor:['','寒霜、穿透','灼烧、引爆','吸血、回血护盾'],story:[0,1,2]};
  for (const [k,opts] of Object.entries(enums))check(opts.includes(c[k]));
  for (const [k,max] of Object.entries({name:10,origin:16,spot:24,prose:600}))check(typeof c[k]==='string'&&c[k].length<=max);
  check(c.name.trim()&&c.prose.trim()&&getPlace(c.loc)&&Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff);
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
    step=0;tab=0;modal.close();render();toast('已读取封存');
  }catch(e){s=before;modal.close();render();toast('读取失败，请选择本页封存的文件');}
  ev.target.value='';
};
preset(0);
render();
