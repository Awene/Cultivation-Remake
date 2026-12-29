import { 大境界 } from '../../lib/balance/prices.mjs';
import { 品质表 } from '../../lib/economy/value.mjs';
import { 取样 } from '../../lib/crafting/names.mjs';
import { 执行生产 } from '../../lib/crafting/tools.mjs';
import { 生成功法, 功法工具定义, 登记功法 } from '../../lib/arts/generate.mjs';
import { 主动类型 } from '../../lib/combat/arts.mjs';
import { 物品定义 } from '../../lib/combat/items.mjs';
import { 原装词条 } from '../../lib/effects/generate.mjs';
import { 负面表 } from '../../lib/effects/drawbacks.mjs';
import { 词条描述, 代价描述 } from '../../lib/effects/wording.mjs';
import { maxPoints, openingCost } from './opening-prices.mjs';
import { icon, brush } from './icons.mjs';
import { choiceField } from './picker.mjs';
import { chip, insignia, rim, symbolFor } from './insignia.mjs';
import { treasure } from './treasures.mjs';

// 封存只收生成条件。预览、验价和建档共用同一生成过程，运转位由同类所学的先后顺序决定。
export const newKit=()=>({items:[]});
const artFields=功法工具定义.function.parameters.properties;
const recipes={
  回春丹方:{form:'丹药',keywords:['恢复气血']},
  回灵丹方:{form:'丹药',keywords:['恢复灵气']},
  修为丹方:{form:'丹药',keywords:['修为丹']},
  护盾符谱:{form:'符箓',keywords:['获得护盾']},
  刀剑铸谱:{form:'装备',subtype:'刀剑'},
  法衣图谱:{form:'装备',subtype:'法衣'},
  养血酒方:{form:'灵酒',keywords:['恢复气血']}
};
const options=(level,kind)=>({
  type:kind==='功法'?artFields.类型.enum:Object.keys(recipes),
  realm:大境界.slice(0,Math.floor(level)+1),quality:品质表,
  ...(kind==='功法'&&{element:['',...artFields.五行.enum],bias:['',...artFields.倾向.enum]})
});
const check=ok=>{if(!ok)throw Error('开局功法或配方的选择无效，请重新选取。')};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));

const generated=new WeakMap();
function entry(d,level){
  check(d&&['功法','配方'].includes(d.kind)&&typeof d.book==='boolean');
  const opts=options(level,d.kind),art=d.kind==='功法';
  check(exact(d,['kind','book',...Object.keys(opts),...(art?['title','seed']:[])]));
  for(const [k,list] of Object.entries(opts))check(list.includes(d[k]));
  if(art){
    check(Number.isSafeInteger(d.seed)&&d.seed>=0&&d.seed<=0xffffffff);
    if(typeof d.title!=='string'||d.title.length>18||/[<>《》/\\\r\n]/.test(d.title))
      throw Error('题名限 18 字，请去掉书名号、斜线和尖括号。');
  }
  // 点数栏每次重绘都要询价。只复用已核对过且参数未变的预览，不向封存写入派生值。
  const key=JSON.stringify([level,d]);
  const cached=generated.get(d);
  if(cached?.key===key)return cached.row;
  const row=generateEntry(d,level);
  generated.set(d,{key,row});
  return row;
}
// 配方里只有实际成品。用原装词条还原文案，不重抽成品或另算一轮强度。
function recipeEffects(product){
  const {附加状态=[],...base}=product.效果??{};
  if(product.类型==='消耗品')return Object.entries(base).map(([k,v])=>k+' '+v);
  const values=[...Object.values(base),...附加状态.map(x=>x.层数)];
  const lines=原装词条(product).map((t,i)=>{
    const e=product.触发效果?.[i-values.length];
    const raw=values[i]??e?.转耗?.比例??e?.施加状态?.数值??e?.数值??e?.[t.操作];
    const n=typeof raw==='string'?Math.abs(parseFloat(raw)):raw;
    return 词条描述(t,n,product.类型);
  });
  if(product.代价){
    const debt=负面表.find(t=>t.参数===product.代价.参数);
    lines.push(代价描述({编号:debt.编号,代价值:product.代价.数值}));
  }
  return lines;
}
function generateEntry(d,level){
  if(d.kind==='功法'){
    const L=大境界.indexOf(d.realm);
    const result=生成功法({L,Q:品质表.indexOf(d.quality),类型:d.type,
      ...(d.title.trim()&&{名称:d.title.trim()}),...(d.bias&&{倾向:d.bias}),...(d.element&&{五行:d.element}),
      ...(!L&&主动类型.includes(d.type)&&{关键词:['无消耗']})
    },{随机:取样(['开局功法',d.seed])});
    const x=result.功法;
    return {d,name:x.名称,cost:openingCost(d.kind,x,level),x,effects:result.词条.map(t=>t.描述)};
  }
  // 在独立空库中拟方，其他物件的增删不会改变用料、成品或名称。
  const {save,生产:r}=执行生产({人物:{甲:{持有:{}}},物品库:{}},'甲','generate_recipe',
    {step:1,...recipes[d.type],realm:d.realm,quality:d.quality});
  const book=save.物品库[r.bookId];
  return {d,name:r.名称,cost:openingCost(d.kind,book,level),x:r.产物,recipe:save.配方库[r.配方ID],library:save.物品库,
    book,materials:r.用料,effects:recipeEffects(r.产物)};
}

const sameChoice=(a,b)=>Object.keys(a.d).every(k=>a.d[k]===b.d[k]);
const same=(a,b)=>a.d.kind===b.d.kind&&a.name===b.name&&a.d.realm===b.d.realm&&a.d.quality===b.d.quality;
function entries(s){
  if(s.L===0)return [];
  check(exact(s.kit,['items'])&&Array.isArray(s.kit.items)&&s.kit.items.length<=maxPoints);
  const rows=[];
  for(const d of s.kit.items){
    const row=entry(d,s.L);
    if(rows.some(x=>same(row,x)))throw Error('同一品阶的同名功法或配方只能选一次。');
    rows.push(row);
  }
  return rows;
}
export function validateKit(s){entries(s)}
export function kitCost(s){return entries(s).reduce((n,x)=>n+x.cost,0)}
export function kitLabel(s){
  const {rows,slots}=studyPlan(s);
  return rows.map((r,i)=>r.d.book?'《'+r.name+'》':r.name+'（'+position(r,slots,i)+'）').join('、');
}

const passives=['心法','身法','护体'];
const passive=r=>!r.d.book&&r.d.kind==='功法'&&passives.includes(r.d.type);
const idFor=(row,i)=>'开局/'+row.d.kind+'/'+(i+1);

// 不另存一份槽位。每类第一门直接掌握的功法运转，改运时只交换两门的次序。
export function studyPlan(s){
  const rows=entries(s);
  const slots=Object.fromEntries(passives.map(type=>[type,rows.findIndex(r=>passive(r)&&r.d.type===type)]));
  return {rows,slots};
}

export function applyKit(s,save){
  const p=save.人物[save.玩家名],h=p.持有;
  const {rows,slots}=studyPlan(s);
  h.功法=[];
  p.运转功法=Object.fromEntries(passives.map(type=>{
    const i=slots[type];
    return [type,i<0?null:idFor(rows[i],i)];
  }));
  rows.forEach((row,i)=>{
    const {d,name,x,recipe,library,book}=structuredClone(row);
    const id=idFor(row,i);
    const bookId=id+'/传本';
    if(recipe){
      const registry=save.配方库??={};
      check(!Object.hasOwn(registry,id));
      const register=k=>{
        const key=id+'/'+k;
        check(!Object.hasOwn(save.物品库,key));
        save.物品库[key]=物品定义(library,k);
        return key;
      };
      registry[id]={...recipe,材料:recipe.材料.map(register),产物ID:register(recipe.产物ID)};
      if(!d.book)(h.配方??=[]).push(id);
    }else{
      登记功法(save.功法库,id,{功法:x});
      if(!d.book)h.功法.push(id);
    }
    if(d.book){
      check(!Object.hasOwn(save.物品库,bookId));
      const def=recipe?{...book,内容:{配方ID:id}}:{类型:'典籍',名称:name,大境界:d.realm,品质:d.quality,
        描述:'记载'+d.type+'功法的传本。',内容:{功法ID:id}};
      save.物品库[bookId]=物品定义({[bookId]:def},bookId);
      h.物品[bookId]=1;
    }
  });
}


const sessions=new WeakMap();
const keyOf=r=>r.recipe?'scroll':symbolFor(r.d.type,'book');
const press=(a,v,text,cls='',attrs='')=>'<button type="button" data-a="kit-'+a+'" data-v="'+v+'" class="'+cls+'" '+attrs+'>'+text+'</button>';
const categories=['功法','配方'];
const seed=()=>Math.floor(Math.random()*0x100000000);
function editor(s){
  if(sessions.get(s.kit)?.level!==Math.floor(s.L)){
    const realm=大境界[Math.floor(s.L)];
    const u={level:Math.floor(s.L),tab:'功法',book:false,roll:seed(),
      功法:{type:'',realm,quality:'凡',element:'',bias:'',title:''},
      配方:{type:'',realm,quality:'凡'}};
    sessions.set(s.kit,u);
    rollOffers(s,u);
  }
  return sessions.get(s.kit);
}

// 修为丹不出凡人方。相同方类与品阶只对应一种配方，随缘时不重复占据候选位。
function recipeChoices(level,d){
  const opts=options(level,'配方');
  const range=k=>d[k]?[d[k]]:opts[k];
  return range('type').flatMap(type=>range('realm')
    .filter(realm=>type!=='修为丹方'||realm!=='凡人')
    .flatMap(realm=>range('quality').map(quality=>({type,realm,quality}))));
}
// 随缘只影响候选。买入前解析成具体门类、品阶和种子，载入时无需重抽。
function rollOffers(s,u){
  const kind=u.tab,d=u[kind],opts=options(s.L,kind),random=取样(['开局候选',u.roll]);
  const choose=list=>list[Math.floor(random()*list.length)];
  const types=d.type?[d.type]:opts.type.slice();
  u.list=[];
  u.error='';
  try{
    const pool=kind==='配方'?recipeChoices(s.L,d):null;
    const count=pool?Math.min(pool.length,3):3;
    for(let i=0;i<count;i++){
      if(pool){
        const recipe=pool.splice(Math.floor(random()*pool.length),1)[0];
        u.list.push(entry({...recipe,kind,book:u.book},s.L));
        continue;
      }
      const type=d.type||types.splice(Math.floor(random()*types.length),1)[0];
      const spec={...d,kind,type,book:u.book,realm:d.realm||choose(opts.realm),quality:d.quality||choose(opts.quality)};
      spec.seed=(u.roll+i)>>>0;
      u.list.push(entry(spec,s.L));
    }
  }catch(e){u.list=[];u.error=e.message}
}
function summary(r){
  return [r.d.realm,r.d.quality+'品',r.recipe?r.d.type:r.x.类型,r.x.五行].filter(Boolean).join(' · ');
}
function note(r,active){
  if(r.d.book)return '收入行囊，参悟后方可掌握。';
  if(r.recipe)return '直接掌握配方，不附带成品或用料。';
  if(passive(r))return active?'当前运转中。同类功法只能运转一门。':'收入已学，可随时换作当前运转的'+r.d.type+'。';
  return r.d.type==='阵法'?'已学阵法可按需布阵，不占运转位。':'学会即可出招，可同时掌握多门。';
}
function position(r,slots,i){
  if(r.d.book)return '典籍';
  if(!passive(r))return '已学';
  return slots[r.d.type]===i?'运转':'已学';
}

function maker(s,u,esc){
  const art=u.tab==='功法',d=u[u.tab],opts=options(s.L,u.tab);
  if(!art&&d.realm==='凡人')opts.type=opts.type.filter(x=>x!=='修为丹方');
  if(!art&&d.type==='修为丹方')opts.realm=opts.realm.filter(x=>x!=='凡人');
  function pick(k,label){
    const list=opts[k].filter(Boolean).map(x=>[x,k==='quality'?x+'品':x,k==='type'?symbolFor(x,'scroll'):k==='realm'?'hill':undefined]);
    return choiceField('study_'+k,label,[['','随缘'],...list],d[k]);
  }
  return '<div class="kitHeading"><h2>择取</h2><div class="studyMethod">'+
    ['直接掌握','携带典籍'].map((name,i)=>press('mode',i,name,'','aria-pressed="'+(u.book===!!i)+'"')).join('')+'</div></div>'+
    '<div class="kitTabs">'+categories.map((key,i)=>press('tab',key,icon(i?'scroll':'book')+key,'','aria-pressed="'+(u.tab===key)+'"')).join('')+'</div>'+
    '<div class="kitForm">'+pick('type',art?'门类':'方类')+pick('realm','境界')+
    (art?pick('element','五行')+pick('bias','倾向'):'')+pick('quality','品质')+
    (art?'<label class="kitField long"><span>题名</span><input name="artTitle" aria-label="功法题名" data-spec="study_title" maxlength="18" autocomplete="off" placeholder="留空取名…" value="'+esc(d.title)+'">'+icon('edit')+'</label>':'')+
    '</div><div class="drawBar"><small>'+(u.book?'收入行囊，另行参悟':art?'点功法名可查阅详情':'只学配方，不附用料')+'</small>'+
    (art||recipeChoices(s.L,d).length>3?press('roll','',brush+icon('dice')+'<span>随机生成</span>','rollKit'):'')+'</div>';
}

function offers(s,u,left,esc){
  if(u.error)return '<p class="kitError" role="alert">'+esc(u.error)+'</p>';
  const {rows,slots}=studyPlan(s);
  return u.list.map((r,i)=>{
    const held=rows.find(x=>same(x,r)),owned=held&&sameChoice(held,r),short=r.cost>left;
    const label=owned?'已选':held?'同名':short?'不足':r.d.book?'入囊':passive(r)&&slots[r.d.type]<0?'运转':'学会';
    const name=esc(r.name);
    return '<div class="pickRow">'+press('view',i,
      chip(keyOf(r),r.d.quality)+
      '<span><b>'+name+'</b><small>'+esc(summary(r))+'</small></span>'+
      '<span class="kitPrice"><b>'+r.cost+' 点</b></span>'+
      '<span class="kitEffect">'+esc(r.effects[0]||r.x.描述)+'</span>','offer','aria-label="查看'+name+'详情"')+
      press('add',i,icon(owned?'check':held?'minus':'plus')+'<small>'+label+'</small>','addKit',
        (short||held?'disabled ':'')+'aria-label="'+label+' · '+name+' · '+r.cost+' 点"')+'</div>';
  }).join('')+(u.list.every(r=>r.cost>left)?'<p class="kitRate">余点不足，可调低境界或品质，或退回已选项目。</p>':'');
}

function ledger(s,esc){
  const {rows,slots}=studyPlan(s);
  const slotsHtml=passives.map(type=>{
    const i=slots[type],r=rows[i];
    return press(r?'inspect':'slot',r?i:type,'<span class="artSeal">'+rim+insignia(symbolFor(type))+'</span>'+
      '<b>'+type+'</b><span>'+(r?esc(r.name):'尚未运转')+'</span>',r?'running':'',
      'aria-label="'+(r?'查看运转中的'+type+' '+esc(r.name):'挑选'+type)+'"');
  }).join('');
  const kept=rows.map((r,i)=>{
    const label=position(r,slots,i),name=esc(r.name);
    return '<div class="learnedRow">'+press('inspect',i,'<em>'+label+'</em><span><b>'+name+'</b><small>'+esc(summary(r))+'</small></span>',
      'learnedName'+(label==='运转'?' running':''),'aria-label="查看'+name+'，'+label+'"')+
      (passive(r)&&label!=='运转'?press('equip',i,'改运','swapArt','aria-label="改为运转'+name+'"'):'')+
      press('remove',i,'退 '+r.cost+' 点','refundArt','aria-label="移除'+name+'，退回 '+r.cost+' 点"')+'</div>';
  }).join('');
  return '<div class="kitHeading"><h2>运转功法</h2><button data-a="skills" class="practiceLink">'+icon('edit')+'技艺倾向</button></div>'+
    '<div class="artSlots">'+slotsHtml+'</div><p class="studyRule">三类各运转一门，多出的可在已学中改运。招式与阵法可学多门。</p>'+
    '<div class="kitHeading"><h2>已学与典籍</h2><small>'+rows.length+' 项　共 '+kitCost(s)+' 点</small></div>'+
    '<div class="learnedList">'+(kept||'<p>尚无所学。也可空手入世，日后再寻机缘。</p>')+'</div>';
}

export function renderStudy(s,left,esc){
  const u=editor(s);
  return '<div class="kit studyPage"><section class="studyOwned" aria-label="运转与已学">'+ledger(s,esc)+
    '</section><section class="kitRight" aria-label="挑选功法和配方">'+maker(s,u,esc)+
    '<div id="studyOffers">'+offers(s,u,left,esc)+'</div></section></div>';
}

export function editStudy(s,field,left,esc){
  const u=editor(s),key=field.dataset.spec.slice('study_'.length);
  u[u.tab][key]=field.value;
  rollOffers(s,u);
  const list=document.getElementById('studyOffers');
  if(u.tab==='配方'){
    const right=list.parentElement,top=right.scrollTop;
    right.innerHTML=maker(s,u,esc)+'<div id="studyOffers">'+offers(s,u,left,esc)+'</div>';
    right.scrollTop=top;
    if(key==='quality')right.querySelector('.qualityRail :checked')?.focus({preventScroll:true});
  }else list.innerHTML=offers(s,u,left,esc);
}

export function changeStudy(s,action,i,spec,left){
  if(s.L===0)throw Error('凡人开局不选功法。');
  const {rows,slots}=studyPlan(s),items=s.kit.items;
  if(action==='kit-add'){
    const row=entry(spec,s.L);
    if(row.cost>left)throw Error('剩余点数不足。');
    validateKit({...s,kit:{items:[...items,spec]}});
    items.push({...spec});
    return row.name+' · '+position(row,slots,-1)+'，用去 '+row.cost+' 点';
  }
  const row=rows[i];
  check(!!row);
  if(action==='kit-remove'){
    items.splice(i,1);
    return '已撤回'+row.name+'，退回 '+row.cost+' 点';
  }
  check(action==='kit-equip'&&passive(row));
  const prior=slots[row.d.type];
  [items[prior],items[i]]=[items[i],items[prior]];
  return '改为运转'+row.name;
}

export function handleKit(s,a,v,{open,toast,render,left,esc,modal}){
  const u=editor(s),i=Number(v);
  const right=document.querySelector('.studyPage .kitRight'),list=document.querySelector('.learnedList');
  const y=right.scrollTop,z=list.scrollTop;
  let message='',focus='[data-a="'+a+'"][data-v="'+v+'"]';
  if(a==='kit-view'||a==='kit-inspect'){
    const {rows,slots}=studyPlan(s),r=a==='kit-view'?u.list[i]:rows[i];
    if(!r)return;
    const held=a==='kit-view'?rows.findIndex(x=>same(x,r)):i;
    const conflict=held>=0&&!sameChoice(rows[held],r);
    const active=passive(r)&&slots[r.d.type]===held;
    const hint=conflict?'已有同名同品阶的选择，请换个题名或先退回原选。':active&&held<0?'学会后立即运转。':note(r,active);
    const action=held<0?(left<r.cost?'还差 '+(r.cost-left)+' 点':r.d.book?'收入行囊':active?'掌握并运转':'直接掌握'):'已选';
    const actions=a==='kit-view'?press('add',i,action,'takeTreasure',held>=0||left<r.cost?'disabled':''):
      (passive(r)&&!active?press('equip',i,'改为运转','takeTreasure'):press('remove',i,'退回 '+r.cost+' 点','light'));
    return open(esc(r.name),treasure({name:r.name,key:keyOf(r),rank:r.d.quality,realm:r.d.realm,
      category:r.d.book?'典籍':r.d.kind,kind:r.d.type,element:r.x.五行,description:r.x.描述,
      stats:[['成品',r.recipe&&r.x.名称],...Object.entries(r.x.基础数值??{}),['消耗',r.x.消耗?.replace(': ',' ')]],
      heading:r.recipe?'成品效果':passive(r)?'运转效果':'施展效果',effects:r.effects,
      materials:r.materials,cost:r.cost,note:hint,actions}));
  }
  if(a==='kit-tab')u.tab=v;
  else if(a==='kit-mode')u.book=v==='1';
  else if(a==='kit-roll')u.roll=seed();
  else if(a==='kit-slot'){
    u.tab='功法';u.book=false;u.功法.type=v;
    focus='[data-spec="study_type"]';
  }else{
    try{message=changeStudy(s,a,i,u.list[i]?.d,left)}
    catch(e){return toast(e.message)}
    if(modal?.open)modal.close();
    if(a==='kit-add')focus='[data-a="kit-view"][data-v="'+i+'"]';
    if(a==='kit-equip')focus='[data-a="kit-inspect"][data-v="'+studyPlan(s).slots[s.kit.items[i].type]+'"]';
  }
  if(!message)rollOffers(s,u);
  render();
  document.querySelector('.studyPage .kitRight').scrollTop=a==='kit-slot'?0:y;
  const nextList=document.querySelector('.learnedList');
  nextList.scrollTop=a==='kit-add'?nextList.scrollHeight:z;
  (document.querySelector(focus)??document.querySelector('[data-a="kit-tab"][aria-pressed=true]'))?.focus({preventScroll:true});
  if(a==='kit-slot'&&matchMedia('(max-width:730px)').matches)document.querySelector('.studyPage .kitRight').scrollIntoView({block:'start'});
  if(message)toast(message);
}
