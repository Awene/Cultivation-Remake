import { choiceField, suggestionAttrs } from './picker.mjs';
import { kinds, slots, slotType, tools, isPartner, nameOf, stackLabel, stoneBags, stones, compatible, generate, destination, acquire, move, options, prototypes, suppliesCost } from './loadout.mjs';
import { treasure } from './treasures.mjs';
import { chip, insignia, symbolFor } from './insignia.mjs';
import { icon, brush } from './icons.mjs';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>x.toLocaleString('zh-CN');
const artKey={装备:'sword',物品:'囊',灵兽:'妖族',傀儡:'机',灵石:'gold',武器:'sword',头部:'冠',上装:'袍',下装:'裳',足部:'靴',饰品:'珮',外套:'披',内衣:'衫',袜装:'袜',消耗品:'elixir',符箓:'charm',素材:'leaf',工具:'box',火焰:'stars'};
const mark=x=>symbolFor(x.def?.形式||x.def?.子类,artKey[x.def?.类型]||artKey[x.kind]);
const button=(a,v,t,cls='',attrs='')=>'<button data-a="supply-'+a+'" data-v="'+esc(v)+'" class="'+cls+'" '+attrs+'>'+t+'</button>';
const aria=t=>'aria-label="'+esc(t)+'"';
const total=arr=>arr.reduce((n,x)=>n+x.count,0);
const seed=()=>Math.floor(Math.random()*0x100000000);
const sessions=new WeakMap();
function editor(s){
  const level=Math.floor(s.L);
  let u=sessions.get(s.basket);
  if(!u||u.level!==level){
    u={level,kind:'装备',drafts:{},expanded:false,preferred:'',list:[]};
    sessions.set(s.basket,u);
    selectKind(u,'装备');
  }
  return u;
}
function selectKind(u,kind){
  u.kind=kind;
  u.preferred='';
  if(!u.drafts[kind]){
    const realm=options({kind},u.level).realm.at(-1);
    const d={kind,realm,quality:kind==='物品'?'黄':'凡',position:'武器',form:kind==='装备'?'刀剑':kind==='物品'?'丹药':''};
    u.drafts[kind]={d,seed:seed(),texts:new Map()};
  }
  u.draft=u.drafts[kind];
  draw(u);
}
function draw(u){
  const {d,seed}=u.draft;
  u.list=[];u.error='';
  try{
    u.list=u.kind==='灵石'
      ?stoneBags.map(bag=>generate({kind:u.kind,bag:bag.cost},0,u.level))
      :Array.from({length:3},(_,i)=>generate(d,(seed+i)>>>0,u.level));
  }catch(e){u.error=e.message}
}

function wardrobe(b,u){
  const equipped=b.items.filter(x=>slots.includes(x.place));
  return slots.map(slot=>{
    const x=equipped.find(i=>i.place===slot);
    const label=x?nameOf(x):slot;
    return button(x?'held':'slot',x?x.id:slot,
      chip(x?mark(x):artKey[slotType(slot)],x?.def.品质)+'<span>'+(x?'<small>'+slot+'</small>':'')+'<b>'+esc(label)+'</b></span>',
      'wear'+(x?' worn':u.preferred===slot?' fitting':''),
      'data-place="'+slot+'" title="'+esc(x?slot+' · '+label:'挑选'+slot)+'" '+aria(x?slot+'已装备 · '+label:'挑选'+slot));
  }).join('');
}
function belongings(b){
  const bag=b.items.filter(i=>i.place==='行囊');
  const cash=stones(b);
  const list=kind=>{
    const all=b.items.filter(x=>x.kind===kind);
    const active=all.find(x=>x.place==='出战'),x=active||all[0];
    return '<div class="mate" data-place="'+kind+'">'+button(x?'roster':'kind',kind,
      chip(artKey[kind],x?.def.品质)+'<span><small>'+kind+(all.length?' · '+all.length:'')+(active?'　<em>出战</em>':x?'　待命':'')+'</small>'+
      '<b>'+esc(x?nameOf(x):'未携带')+'</b></span>','',aria(x?'查看随行'+kind:'挑选'+kind))+
      button('kind',kind,icon('plus'),'inkPlus',aria('添置'+kind))+'</div>';
  };
  return '<div class="mates">'+list('灵兽')+list('傀儡')+'</div>'+
    '<div class="bagHead" data-place="行囊"><h2>行囊 <small>'+total(bag)+' 件</small></h2>'+
    button('kind','灵石',icon('gold')+'灵石 <b>'+fmt(cash)+'</b>','coins','data-place="灵石"')+
    button('kind','物品',icon('plus'),'inkPlus',aria('往行囊添置物品'))+'</div>'+
    '<div class="bagList">'+(bag.length?bag.slice().reverse().map(x=>button('held',x.id,
    chip(mark(x),x.def.品质)+'<span><b>'+esc(nameOf(x))+'</b><small>'+esc(x.def.子类||x.def.形式||x.def.类型)+(x.kind==='装备'?' · 未穿戴':'')+'</small></span>'+
    (x.count>1?'<em>×'+x.count+'</em>':''),'packed','data-pack="'+x.id+'" title="'+esc(nameOf(x))+'"')).join(''):
    button('kind','物品',icon('囊')+'行囊尚空，挑几件随身物品','emptyBag'))+'</div>';
}
const names={position:'部位',form:'器型',realm:'境界',quality:'品质',element:'五行',bias:'倾向',size:'体型',craft:'特长',material:'来源'};
function form(u){
  const {d}=u.draft;
  const o=options(d,u.level);
  const mate=isPartner(u.kind),tool=tools.includes(d.form);
  function select(k,label=names[k]){
    if(!o[k].length)return '';
    const parts=o[k].map(v=>[v,v?(k==='quality'?v+'品':v):'随缘',
      k==='position'?artKey[v]:k==='form'?symbolFor(v,artKey[v]):k==='realm'?'hill':undefined]);
    return choiceField(k,label,parts,d[k]);
  }
  const input=(k,label,hint,extra='')=>'<label class="kitField '+(k==='prototypeName'?'':'long')+'"><span>'+label+'</span>'+
    '<input name="kit_'+k+'" data-spec="'+k+'" '+(extra?'':'aria-label="'+label+'"')+' maxlength="'+(k==='desc'?96:18)+'" autocomplete="off" placeholder="'+hint+'…" value="'+esc(d[k])+'" '+extra+'>'+icon('edit')+'</label>';
  return '<div class="kitForm">'+select('position')+select('form',u.kind==='物品'?'种类':'器型')+
    (mate?input('prototypeName','原型',u.kind==='灵兽'?'如青丘狐':'如千机剑匣',suggestionAttrs('原型',prototypes(u.kind)))+select('size'):
      u.kind==='物品'?(tool?select('craft','用途'):d.form==='素材'?select('material'):select('bias')):'')+
    select('realm')+select('quality')+
    input('name','题名','留空随机取名')+
    (u.expanded?(tool?'':select('element')+(mate||u.kind==='装备'?select('bias'):''))+
      (mate?select('craft','生产'):'')+input('desc','描述','可写下外观或来历'):'')+'</div>';
}
function maker(u){
  return '<div class="kitTabs">'+kinds.map(k=>button('kind',k,insignia(artKey[k])+k,'','aria-pressed="'+(u.kind===k)+'"')).join('')+'</div>'+
    (u.kind==='灵石'?'':
    form(u)+'<div class="drawBar">'+button('expand','',(u.expanded?'收起':'更多设定')+icon('select'),'adjustKit','aria-expanded="'+u.expanded+'"')+
    button('roll','',brush+icon('dice')+'<span>随机生成</span>','rollKit')+'</div>');
}
function displayType(x){
  return [x.def?.大境界??x.def?.修炼进度?.大境界,x.def?.品质&&x.def.品质+'品',x.def?.子类||x.def?.形式||x.def?.类型||x.kind,x.element].filter(Boolean).join(' · ');
}
// 四只锦囊按档位分别计数，行囊与封存只汇总所持灵石。
function pouch(i){
  return '<svg class="pouch" viewBox="0 0 80 80" aria-hidden="true">'+
    '<path fill="currentColor" d="M28 24 22 8Q31 13 39 5Q47 12 57 7L51 24C64 37 77 60 56 69Q40 76 23 69C3 60 16 37 28 24Z"/>'+
    '<path fill="#fff" opacity=".2" d="M33 24 29 12 38 8 36 25Q16 57 32 70C7 65 16 42 33 24Z"/>'+
    '<path fill="#2c1c23" opacity=".19" d="M45 24 50 12 48 25Q74 68 30 71C65 78 83 60 49 24Z"/>'+
    '<g fill="none" stroke="#ffe5af" stroke-linejoin="round" stroke-linecap="round">'+
    '<path d="M23 10Q32 16 39 8Q49 15 56 9M27 22 52 24M26 25 53 21M18 51q2 14 21 17 19-1 23-17"/>'+
    '<path stroke-width="1.65" d="M50 23q14-15 14-8t-14 8q18-3 14 4t-14-4q20 11 19 24M28 23Q15 28 11 43"/>'+
    '<path stroke="#af803f" d="M69 43v11m-2-2 2-8 3 8M11 42 8 51m3-8v9m0-9 2 7"/>'+
    (i>0?'<path d="M23 49Q28 35 40 31Q52 35 57 49Q52 61 40 64Q28 61 23 49Z"/>':'')+
    (i>1?'<path d="M15 52h11l-6-4 6-5h-8m46 9H54l6-4-6-5h7M34 27l6 6 6-6M34 68l6-6 6 6"/>':'')+
    (i>2?'<path stroke-width="2" d="M17 58q23 22 46 0M21 38 35 28m10 0 13 10"/>':'')+
    '<path fill="#fff0c9" fill-opacity=".22" stroke-width="1.5" d="m40 37 8 8-8 13-8-13Z M32 45h16m-8-8-3 8 3 13 3-13Z"/></g></svg>';
}
function purse(b,u,left){
  const spent=b.items.reduce((n,x)=>x.kind==='灵石'?n+x.cost*x.count:n,0);
  const rows=u.list.map((x,i)=>{
    const held=b.items.find(r=>r.kind==='灵石'&&r.cost===x.cost);
    const label=fmt(x.price)+' 枚灵石';
    return '<div class="bagTier" data-filled="'+!!held+'">'+pouch(i)+
      '<div class="bagValue"><span><b>'+fmt(x.price)+'</b> 枚灵石</span><small>'+x.cost+' 点 / 袋</small></div>'+
      '<div class="bagSteps">'+button('minus',held?.id,icon('minus'),'takeBag',aria('退回一袋'+label)+(held?'':' disabled'))+
      '<span>'+(held?.count||0)+' 袋</span>'+button('plus',i,icon('plus'),'addBag',aria('添入一袋'+label)+(x.cost>left?' disabled':''))+
      '</div></div>';
  }).join('');
  return '<div class="purse"><div class="purseTop">'+icon('gold')+'<span>随身灵石</span><output aria-live="polite">'+fmt(stones(b))+'</output>'+
    '<small>已用 '+spent+' 点</small></div>'+rows+
    '<p class="kitRate">'+(left<0?'可退回资材或调整根基。':left===0?(spent?'点数已用完，减去灵石袋可返还点数。':'点数已用完，可调整根基或其他资材。'):'各档可混选，退回时返还原点数。')+'</p></div>';
}
function cards(b,u,left){
  if(u.error)return '<p class="kitError" role="alert">'+esc(u.error)+'</p>';
  if(u.kind==='灵石')return purse(b,u,left);
  const list=u.list.map((x,i)=>{
    const where=destination(b,x,u.preferred);
    const short=x.cost>left;
    const label=nameOf(x);
    return '<div class="pickRow">'+button('view',i,chip(mark(x),x.def?.品质)+
      '<span><b>'+esc(label)+'</b><small>'+esc(displayType(x))+'</small></span>'+
      '<span class="kitPrice"><b>'+fmt(x.cost)+' 点</b></span>'+
      '<span class="kitEffect">'+esc(x.hint||x.def.描述)+'</span>','offer',aria('查看'+label+'详情'))+
      button('plus',i,icon('plus')+'<small>'+(short?'不足':where)+'</small>','addKit',(short?'disabled ':'')+aria('添加'+label+'至'+where))+'</div>';
  }).join('');
  const hint=left<0?'可退回资材或调整根基。':left===0?'点数已用完，点选已携带的资材可退回点数。':
    u.list.every(x=>x.cost>left)?'点数不足，可降低品质、境界或退回资材。':'点物名看详情，点「＋」添入，可重复添加。';
  return list+'<p class="kitRate">'+hint+'</p>';
}

export function renderSupplies(s,left,portrait,realm){
  const u=editor(s),b=s.basket;
  return '<div class="kit">'+
    '<section class="kitLeft" aria-label="已携带的资材"><div class="kitPortrait">'+
    '<img class="'+(portrait.custom?'customPainting':'')+'" src="'+portrait.src+'" width="1122" height="1402" style="--face-x:'+portrait.x+'%" alt=""><div class="kitName"><strong>'+esc(s.name)+'</strong><span>'+realm+'</span></div>'+
    '<div id="wear">'+wardrobe(b,u)+'</div></div><div id="belongings">'+belongings(b)+'</div></section>'+
    '<section class="kitRight" aria-label="添置资材"><div class="kitHeading"><h2>添置</h2>'+(s.L?'':'<button class="practiceLink" data-a="skills">'+icon('edit')+'技艺倾向</button>')+'</div>'+
    '<div id="maker">'+maker(u)+'</div><div id="offers">'+cards(b,u,left)+'</div></section>'+
    '<div class="kitReceipt" role="status" aria-live="polite"></div></div>';
}

function detail(x,actions=''){
  if(x.kind==='灵石')return '<p class="note">每袋 '+fmt(x.price)+' 枚灵石，每袋 '+x.cost+' 点。共 '+x.count+' 袋，合计 '+fmt(x.price*x.count)+' 枚。</p>'+actions;
  const d=x.def,mate=isPartner(x.kind),material=d.类型==='素材';
  return treasure({name:nameOf(x),key:mark(x),rank:d.品质,realm:d.大境界??d.修炼进度?.大境界,category:x.kind,
    kind:mate?d.成长?.原型:material?x.effects[0]?.split(' · ')[0]:[d.类型,d.子类||d.形式].filter(Boolean).join(' · '),
    element:x.element,description:d.描述,stats:[['体型',d.体型],['擅长',(d.特长||d.成长?.战斗倾向)?.join('、')],
      ['消耗',d.消耗],...Object.entries(d.攻击动作??{})],energy:d.五行精华,
    heading:mate?'随行本领':x.kind==='装备'?'装备效果':d.类型==='工具'?'生产加成':'使用效果',
    effects:material?[]:x.effects,price:x.price,cost:x.cost,actions});
}
function controls(b,x,left){
  const destinations=x.kind==='装备'?(x.place==='行囊'?compatible(x):['行囊']):
    isPartner(x.kind)?[x.place==='出战'?'待命':'出战']:[];
  const cmds=destinations.map(pos=>{
    const old=b.items.find(i=>i.place===pos);
    const label=pos==='行囊'?'卸至行囊':pos==='待命'?'收回待命':(pos==='出战'?'出战':'装备至'+pos)+(old?' · 替换'+esc(nameOf(old)):'');
    return button('move',x.id+'|'+pos,label,'light');
  });
  return '<div class="kitActions"><div class="kitSummary">'+x.place+' · '+(x.kind==='灵石'?x.count+' 袋':x.count+(isPartner(x.kind)?' 位':' 件'))+'　已用 '+(x.cost*x.count)+' 点</div>'+
    cmds.join('')+'<div class="pair">'+button('minus',x.id,'退回一'+(x.kind==='灵石'?'袋':isPartner(x.kind)?'位':'件')+' · 返 '+x.cost+' 点','light')+
    button('copy',x.id,'再添一'+(x.kind==='灵石'?'袋':isPartner(x.kind)?'位':'件')+' · '+x.cost+' 点','light',left<x.cost?'disabled':'')+'</div></div>';
}
export function renderSupplySummary(b){
  const edit='<button data-a="step" data-v="6" class="retouch" title="修改初始资材">随身行装'+icon('edit')+'</button>';
  if(!b.items.length)return '<section class="belongingScroll">'+edit+
    '<button data-a="step" data-v="6" class="emptyDeparture">'+icon('囊')+'轻装上路，未携带资材'+icon('plus')+'</button></section>';
  // 主画面先看武器和出战伙伴，整份清单仍可逐件展开查看。
  const active=b.items.find(x=>x.place==='出战');
  const gear=b.items.filter(x=>slots.includes(x.place)).sort((x,y)=>slots.indexOf(x.place)-slots.indexOf(y.place));
  const rest=b.items.filter(x=>['行囊','待命'].includes(x.place));
  const top=[gear[0],active,...gear.slice(1),...rest].filter(Boolean);
  const cash=stones(b),limit=cash?3:4;
  const gallery=top.slice(0,limit).map(x=>button('info',x.id,
    chip(mark(x),x.def.品质)+'<span><small>'+x.place+(x.count>1?' × '+x.count:'')+'</small><b>'+esc(nameOf(x))+'</b></span>',
    'tripItem'+(slots.includes(x.place)?' worn':''),aria('查看'+nameOf(x))+' title="'+esc(stackLabel(x))+'"')).join('')+
    (cash?'<span class="tripItem">'+chip('gold')+'<span><small>灵石</small><b>'+fmt(cash)+'</b></span></span>':'');
  const total=b.items.reduce((n,x)=>n+x.price*x.count,0);
  return '<section class="belongingScroll">'+edit+'<div class="tripGallery">'+gallery+'</div>'+
    '<details class="supply-summary"><summary>行装明细'+(top.length>limit?' · 另有 '+(top.length-limit)+' 项':'')+icon('select')+'</summary>'+
    '<div class="packIntro">'+esc(packSummary(b))+' · 估值 '+fmt(total)+' 灵石</div>'+
    b.items.map(x=>button('info',x.id,'<span>'+x.place+' · '+esc(stackLabel(x))+'</span><span>'+x.cost*x.count+' 点 '+icon('next')+'</span>')).join('')+'</details></section>';
}
export function packSummary(b){
  const gear=b.items.filter(x=>slots.includes(x.place));
  const active=b.items.find(x=>x.place==='出战');
  const bag=b.items.filter(x=>x.place==='行囊');
  const cash=stones(b);
  if(!b.items.length)return '轻装上路，未携带资材';
  const mates=b.items.filter(x=>isPartner(x.kind));
  return ['装备 '+gear.length+' 件','行囊 '+total(bag)+' 件',cash?fmt(cash)+' 灵石':'',
    mates.length?'随行 '+mates.length+' 位':'',active?nameOf(active)+' 出战':''].filter(Boolean).join(' · ');
}

// 重绘候选，不替换正在进行中文输入的文本框。未添入的草稿仅在本次试选期间有效。
function redraw(u,b,left,formToo){
  if(formToo)document.getElementById('maker').innerHTML=maker(u);
  document.getElementById('offers').innerHTML=cards(b,u,left);
}
function changeType(u,key,value){
  const {d,texts}=u.draft;
  if(d[key]===value)return;
  texts.set(d[key],{name:d.name,desc:d.desc});
  d[key]=value;
  if(key==='position')d.form='';
  Object.assign(d,texts.get(value)||{name:'',desc:''});
}
export function editSupply(s,field,left){
  const u=editor(s),d=u.draft.d,k=field.dataset.spec;
  if(k==='position'||(k==='form'&&u.kind==='物品'))changeType(u,k,field.value);
  else d[k]=field.value;
  if(k==='position')u.preferred='';
  if(k==='form'&&u.kind==='物品'){
    if(tools.includes(d.form))d.craft='炼器';
    else d.craft='';
    d.material='';
    d.bias='';
  }
  draw(u);
  const replace=['form','position'].includes(k);
  redraw(u,s.basket,left,replace);
  if(replace)document.querySelector('[data-spec="'+k+'"]')?.focus({preventScroll:true});
}
function pulse(node){
  node.animate([{backgroundColor:'transparent'},{backgroundColor:'rgba(219,161,77,.45)',offset:.27},{backgroundColor:'transparent'}],{duration:590});
}
function visible(node){
  if(!node)return false;
  const r=node.getBoundingClientRect();
  if(r.bottom<60||r.top>innerHeight-32)return false;
  const box=node.closest('.bagList')?.getBoundingClientRect();
  return !box||(r.bottom<=box.bottom+1&&r.top>=box.top-1);
}
let receiptTimer;
function arrive(x,from,on){
  const where=isPartner(x.kind)?x.kind:x.place;
  const item=document.querySelector('[data-pack="'+x.id+'"]');
  if(item&&!visible(item))item.parentElement.scrollTop=item.offsetTop-item.parentElement.firstElementChild.offsetTop;
  let end=visible(item)?item:document.querySelector('[data-place="'+where+'"]');
  const receipt=document.querySelector('.kitReceipt');
  const message=(x.kind==='灵石'?fmt(x.price)+' 枚灵石':nameOf(x))+'　'+(x.place==='出战'?'已出战':x.place==='待命'?'待命':x.place==='行囊'?'收入行囊':x.place==='灵石'?'入袋':'装备至'+x.place);
  const fallback=!visible(end);
  receipt.innerHTML=fallback?button('locate',x.id,chip(mark(x),x.def?.品质)+'<span>'+esc(message)+'</span>'+icon('next')):esc(message);
  clearTimeout(receiptTimer);
  receipt.classList.toggle('on',fallback);
  if(fallback){
    end=receipt;
    receiptTimer=setTimeout(()=>{receipt.classList.remove('on');receipt.replaceChildren()},2700);
  }
  if(!on)return;
  const r=(end.querySelector('.relic')||end).getBoundingClientRect();
  const x0=from.left+from.width/2,y0=from.top+from.height/2;
  const dx=r.left+r.width/2-x0,dy=r.top+r.height/2-y0;
  const stamp=document.createElement('div');
  stamp.className='kitFlight';stamp.setAttribute('aria-hidden','true');
  stamp.innerHTML=chip(mark(x),x.def?.品质);
  stamp.style.left=x0+'px';stamp.style.top=y0+'px';
  document.body.append(stamp);
  const arc=Math.min(88,Math.max(0,Math.min(y0,y0+dy)-32),Math.abs(dx)*.23);
  const flight=stamp.animate(Array.from({length:17},(_,i)=>{
    const t=i/16;
    return {transform:'translate('+dx*t+'px,'+(dy*t-Math.sin(t*Math.PI)*arc)+'px) scale('+(1+.34*Math.sin(t*Math.PI)-.32*t)+') rotate('+(1-t)*24+'deg)'};
  }),{duration:480,easing:'cubic-bezier(.22,.54,.23,1)'});
  flight.onfinish=()=>{stamp.remove();if(!fallback&&end.isConnected)pulse(end)};
}

export function handleSupply(s,action,v,left,{open,toast,modal,button:trigger,motion,refreshBudget}){
  const b=s.basket,item=b.items.find(i=>i.id===v);
  if(action==='supply-info'){if(item)open(esc(nameOf(item)),detail(item));return}
  const u=editor(s),candidate=u.list[+v];
  const first=trigger.getBoundingClientRect();
  const fromTab=!!trigger.closest('.kitTabs');
  const animated=motion.enabled();
  const refresh=()=>{
    document.querySelector('.kitReceipt')?.classList.remove('on');
    document.getElementById('wear').innerHTML=wardrobe(b,u);
    document.getElementById('belongings').innerHTML=belongings(b);
    refreshBudget();
  };
  const drawList=(formToo=true)=>{
    redraw(u,b,left,formToo);
    if(animated)document.querySelectorAll('#offers :is(.pickRow,.bagTier)').forEach((node,i)=>
      node.animate([{opacity:.1,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:270,delay:i*48,fill:'backwards'}));
  };
  const aim=()=>{
    if(matchMedia('(max-width:730px)').matches)document.querySelector('.kitRight').scrollIntoView({behavior:animated?'smooth':'instant',block:'start'});
  };
  if(action==='supply-locate'&&item){
    const node=document.querySelector('[data-pack="'+v+'"]')||document.querySelector('[data-place="'+(isPartner(item.kind)?item.kind:item.place)+'"]');
    node?.scrollIntoView({behavior:animated?'smooth':'instant',block:'center'});
    if(node&&animated)setTimeout(()=>{if(node.isConnected)pulse(node)},330);
    trigger.parentElement.classList.remove('on');
    trigger.remove();
    return;
  }
  if(action==='supply-kind'||action==='supply-slot'){
    selectKind(u,action==='supply-slot'?'装备':v);
    if(action==='supply-slot'){
      u.preferred=v;
      changeType(u,'position',slotType(v));
      draw(u);
    }
    if(modal.open)modal.close();
    document.getElementById('wear').innerHTML=wardrobe(b,u);
    drawList();
    if(!fromTab)aim();
    return;
  }
  if(action==='supply-roll'){u.draft.seed=seed();draw(u);drawList(false);return}
  if(action==='supply-expand'){u.expanded=!u.expanded;redraw(u,b,left,true);return}
  if(action==='supply-view'&&candidate){
    const where=destination(b,candidate,u.preferred),short=candidate.cost>left;
    const label=short?'还差 '+(candidate.cost-left)+' 点':where==='行囊'?'收入行囊':isPartner(candidate.kind)?'携带并'+where:'装备至'+where;
    open(esc(candidate.name),detail(candidate,button('plus',v,label,'takeTreasure',short?'disabled':'')));return;
  }
  if(action==='supply-roster'){
    open('随行'+v,'<div class="kitRoster">'+b.items.filter(i=>i.kind===v).map(i=>
      button('held',i.id,chip(mark(i),i.def.品质)+'<span><b>'+esc(nameOf(i))+'</b><small>'+esc(i.hint)+'</small></span><em>'+i.place+'</em>'+icon('next'),'light')).join('')+'</div>'+
      button('kind',v,icon('plus')+'添置'+v,'light'));return;
  }
  if(action==='supply-held'&&item){
    open(esc(nameOf(item)),detail(item,controls(b,item,left)));return;
  }
  const before=suppliesCost(b);
  let added;
  if(action==='supply-plus'||action==='supply-copy'){
    const x=action==='supply-copy'?item:candidate;
    if(!x)return;
    try{added=acquire(b,x,left,u.preferred)}catch(e){toast(e.message);return}
  }else if(action==='supply-minus'&&item){
    if(--item.count===0)b.items.splice(b.items.indexOf(item),1);
  }else if(action==='supply-move'){
    const [id,pos]=v.split('|');
    added=b.items.find(i=>i.id===id);
    if(!added)return;
    move(b,added,pos);
  }else return;
  if(modal.open)modal.close();
  refresh();
  const remaining=left+before-suppliesCost(b);
  redraw(u,b,remaining,false);
  if(added)arrive(added,first,animated);
  else toast('已退回'+nameOf(item)+'，返还 '+item.cost+' 点');
}
