import { 大境界 } from '../../lib/balance/prices.mjs';
import { 体质词条, 体质参数, 生成体质 } from '../../lib/character/physique.mjs';
import { 生成人物根基, 体质库 } from '../../lib/character/talent.mjs';
import { 五维, 先天单项上限, 先天分配合规 } from '../../lib/growth/curves.mjs';
import { 取样 } from '../../lib/crafting/names.mjs';
import { 五维偏向, 种族表 } from '../../lib/character/races.mjs';
import { icon, brush, coin } from './icons.mjs';

export const grades=体质参数.properties.品阶.enum;
export const gradeCost=grade=>[0,3,6,10][grades.indexOf(grade)];
export const rootSpecial=s=>!s.L&&s.mortalRoot==='无灵根'?'无灵根':'';
export function spiritualRoot(s){
  if(rootSpecial(s)==='无灵根')return {品阶:'无灵根',五行:['无']};
  const n=s.roots.length;
  return {品阶:'零单双三四五'[n]+'灵根',五行:[...s.roots],
    ...(n===1&&s.mutation.trim()?{变异名:s.mutation.trim()}:{})};
}
export function rootTitle(s,showName=true){
  const r=spiritualRoot(s);
  if(rootSpecial(s))return r.品阶;
  const kind=r.五行[0]==='混沌'?'混沌灵根':r.五行.join('')+' · '+r.品阶;
  return showName&&r.变异名?kind+'（'+r.变异名+'）':kind;
}

// 只保存选定的词条。每次展示都读当前开局大境界的结算值。
const pool=s=>体质词条(大境界[Math.floor(s.L)]);
const byKey=new Map(体质词条('炼气').map(t=>[t.字段,t.名称]));
function recipe({品阶,名称,效果}){
  return {品阶,名称,关键词:Object.keys(效果??{}).map(key=>byKey.get(key))};
}
export function legacyBody(name){
  for(const [品阶,list] of Object.entries(体质库)){
    const old=list.find(x=>x.名称===name);
    if(old)return recipe(生成体质(recipe({...old,品阶}),取样(['旧体质',name])));
  }
  throw Error('未知旧体质');
}
export function checkBody(s){
  const b=s.body;
  if(typeof s.bodyText!=='string'||s.bodyText.length>180||s.bodyText!==s.bodyText.trim())return false;
  if(typeof b?.名称!=='string'||!Array.isArray(b.关键词)||b.关键词.length+Number(!!s.bodyText)!==grades.indexOf(b.品阶))return false;
  生成体质(b);
  return Number.isInteger(s.bodySeed)&&s.bodySeed>=0&&s.bodySeed<=0xffffffff&&
    (s.points===null||!!s.points&&Object.keys(s.points).length===五维.length&&先天分配合规(b.品阶,s.points));
}
// 将根基和行装的随机序列隔开。调整姓名、资材、五行和翻页都不会重抽五维。
export function stats(s){
  if(s.points)return s.points;
  return 生成人物根基({种族:s.race,L:s.L,天资:'普通',体质:s.body},
    {随机:取样(['开局分点',s.bodySeed])}).先天属性;
}
export function rollBody(s,grade,seed){
  s.body=recipe(生成体质({品阶:grade},取样(['开局体质',seed])));
  s.bodySeed=seed;
  s.bodyText='';
  s.points=null;
}
// 自创文字占一个词条位，展示时只取实际选定的数值词条。
function bodyReading(s){
  const {品阶,名称,关键词}=s.body;
  const table=pool(s);
  const entries=关键词.map(w=>table.find(t=>t.名称===w)).map(t=>[t.字段,t.数值]);
  return {品阶,名称,...(entries.length?{效果:Object.fromEntries(entries)}:{}),...(s.bodyText&&{叙述效果:s.bodyText})};
}
export const foundationRecord=s=>({灵根:spiritualRoot(s),体质:bodyReading(s),先天属性:stats(s)});
export const statLine=s=>五维.map(k=>k+' '+s[k]).join('  ·  ');
const total=p=>五维.reduce((a,k)=>a+p[k],0);
const lore={
  人族:['生于烟火人间，亦可问道长生。','先天五维均衡，分点无偏向。'],
  神族:['神识初醒，便能听见星辰的回响。','凝神守一，先天分点偏向神魂。'],
  巫族:['以血承契，以身为祭，行于山泽。','筋骨天成，先天分点偏向根骨。'],
  妖族:['山禽走兽，日久成妖，化形入世。','赤尾狐、玄羽鹤'],
  灵族:['一草一木，得天地灵气而生。','青莲、千年雪松'],
  冥族:['闪避 +2，所受神识伤害提高 25%。','幽魂、白骨'],
  物化生灵:['器物历劫生心，方知天地有情。','青霜剑、古铜镜'],
  魔族:['身藏魔息，淬骨炼形。','古魔、翼魔'],
  域外异类:['域外天魔的精神与状态抵抗更高。','域外天魔、虚空巨兽']
};
export function raceNote(race){
  return 五维偏向[race]?'偏重'+五维偏向[race]:'五维均衡';
}
export const inscription=(title,input)=>'<label class="inscribe"><span>'+title+'</span>'+input+icon('edit')+'</label>';
export function raceSlip(s,field){
  const [tale,example]=lore[s.race];
  return '<div class="raceScript"><div class="raceEmblem" aria-hidden="true">'+icon(s.race)+'</div>'+
    '<div class="raceLines"><p>'+tale+'</p>'+
    (种族表[s.race].length?inscription('原身',field('origin','原身',s.origin,16,'选填，如'+example)):
      '<p class="raceHint">'+example+'</p>')+'</div></div>';
}
const statIcons={根骨:'hill',气感:'灵族',神魂:'神族',悟性:'book',机敏:'leaf'};
const symbols={研习效率:'book',增伤:'sword',命中:'域外异类',闪避:'leaf',减伤:'hill',修炼速度:'灵族',双修速度:'和合',双修分配比例:'阴阳',
  夺灵效率:'冥族',遁速:'飞羽',减少动作消耗:'沙漏',暴击倍率:'魔族',精神抵抗:'神族',叙述效果:'edit'};
const expressions={增伤:'出手更重',命中:'招式更准',闪避:'身法轻灵',减伤:'护身卸力',修炼速度:'修炼精进',
  双修速度:'双修加快',双修分配比例:'双修所得更多',夺灵效率:'夺灵更快',研习效率:'习艺更快',遁速:'飞遁如风',
  减少动作消耗:'行动省力',暴击倍率:'暴击更强',精神抵抗:'心神稳固'};
const recordArt={凡体:'cloud',灵体:'sky',道体:'snow',仙体:'ascent'};
const calligraphy={凡体:'一身凡骨，亦可叩问长生。',灵体:'清气入怀，百脉渐通。',道体:'道韵流转，心与天地相合。',仙体:'霞光入骨，举步生云。'};
export function fiveLine(points,grade){
  const cap=先天单项上限[grade];
  return '<div class="five">'+五维.map(k=>{
    const n=points[k];
    const ring='<svg class="statOrbit" viewBox="0 0 44 44" fill="none" aria-hidden="true">'+
      '<circle cx="22" cy="22" r="19" stroke="currentColor" stroke-opacity=".26"/>'+
      '<circle cx="22" cy="22" r="19" stroke="currentColor" stroke-width="2" stroke-linecap="round" pathLength="100" stroke-dasharray="'+(n*100/cap)+' 100" transform="rotate(-90 22 22)"/>'+
      '<circle cx="22" cy="3" r="2.45" fill="var(--mark)" transform="rotate('+(n*360/cap)+' 22 22)"/></svg>';
    return '<span class="virtue" title="'+k+' '+n+' / '+cap+'"><i>'+ring+icon(statIcons[k])+'</i><span>'+k+'</span><b>'+n+'</b></span>';
  }).join('')+'</div>';
}
export function bodyPanel(s,art,esc){
  const grade=s.body.品阶;
  const table=pool(s);
  const effects=s.body.关键词.map(w=>{
    const {字段:key,数值:value}=table.find(t=>t.名称===w);
    return '<span title="'+key+' '+value+'">'+icon(symbols[w]||'stars')+(expressions[w]||w)+'</span>';
  }).join('');
  const caption=s.bodyText||calligraphy[grade];
  return '<div class="phys">'+grades.map(g=>'<button data-a="body" data-v="'+g+'" aria-pressed="'+(g===grade)+'">'+g+'<small>'+gradeCost(g)+' 点</small></button>').join('')+'</div>'+
    '<div class="bodyResult" data-grade="'+grade+'" aria-live="polite">'+
    '<img class="bodyVista" alt="" src="'+art(recordArt[grade])+'">'+
    '<div class="bodyTitle"><b class="gradeSeal">'+grade+'</b><div class="bodyName"><strong>'+esc(s.body.名称)+'</strong>'+
    '<p class="bodyVerse">'+(s.bodyText?icon('edit'):'')+esc(caption)+'</p></div>'+
    (effects?'<div class="bodyMarks">'+effects+'</div>':'')+'</div>'+
    fiveLine(stats(s),grade)+'<button class="readBody" data-a="bodyDetail" aria-label="查看'+esc(s.body.名称)+'的详细效果">'+icon('book')+'</button></div>';
}
// 用角色当前品阶的单项上限作外圈，五个方向与根基页同序。
function starChart(s){
  const points=stats(s), cap=先天单项上限[s.body.品阶];
  const at=(i,r)=>{
    const a=i*Math.PI*2/5;
    return [(128+r*Math.sin(a)).toFixed(2),(105-r*Math.cos(a)).toFixed(2)];
  };
  const polygon=radius=>五维.map((k,i)=>at(i,radius(k)).join(',')).join(' ');
  const marks=五维.map((key,i)=>{
    const [x,y]=at(i,68*points[key]/cap);
    const [tx,ty]=[[128,3],[231,78],[195,180],[61,180],[25,78]][i];
    return '<circle cx="'+x+'" cy="'+y+'" r="3.5" stroke="var(--paper)" stroke-width="1.4" fill="var(--red)"/>'+
      '<text x="'+tx+'" y="'+ty+'">'+key+'<tspan x="'+tx+'" dy="17">'+points[key]+'</tspan></text>';
  }).join('');
  return '<svg class="starChart" viewBox="0 -14 256 222" role="img" aria-label="先天五维，'+statLine(points)+'，各项上限 '+cap+'">'+
    '<g fill="none" stroke="var(--etch)" stroke-width=".85">'+
    '<circle cx="128" cy="105" r="74" opacity=".4"/><circle cx="128" cy="105" r="78" stroke-dasharray="1 5.13" stroke-width="2.6" opacity=".55"/>'+
    [17,34,51,68].map(r=>'<polygon points="'+polygon(()=>r)+'" opacity="'+(r===68 ? .8 : .34)+'"/>').join('')+
    五维.map((_,i)=>'<path d="M128 105L'+at(i,68).join(' ')+'" opacity=".4"/><circle cx="'+at(i,68)[0]+'" cy="'+at(i,68)[1]+'" r="2.4" fill="var(--paper)"/>').join('')+
    '</g><polygon class="starShape" points="'+polygon(k=>68*points[k]/cap)+'"/>'+marks+'</svg>';
}
export function foundationSeal(s,esc){
  const r=spiritualRoot(s), special=rootSpecial(s);
  const roots=special?'':s.roots.map(k=>'<span data-element="'+k+'" title="'+k+'">'+coin(k)+'</span>').join('');
  const kind=r.五行[0]==='混沌'?'混沌灵根':r.品阶;
  const marks=s.body.关键词.map(k=>'<span>'+icon(symbols[k]||'stars')+(expressions[k]||k)+'</span>').join('');
  return '<section class="destiny">'+
    '<button class="rootScroll" data-a="step" data-v="3" title="修改先天根基">'+
      '<span class="sealName"><b class="gradeSeal">'+s.body.品阶+'</b><strong>'+esc(s.body.名称)+'</strong>'+icon('edit')+'</span>'+
      '<span class="inscribedRoots" aria-label="'+esc(rootTitle(s))+'">'+roots+'<b>'+kind+'</b></span>'+
      (r.变异名?'<span class="mutationTitle">'+esc(r.变异名)+'</span>':'')+
      (marks?'<span class="sealTraits">'+marks+'</span>':'')+
      (s.bodyText||!marks?'<span class="sealVerse">'+esc(s.bodyText||calligraphy[s.body.品阶])+'</span>':'')+
    '</button><button class="chartButton" data-a="bodyDetail" title="查看五维与体质词条">'+starChart(s)+
      '<span>'+icon('book')+'体质详解</span></button></section>';
}
export function bodyDetail(s,{open,esc}){
  const b=bodyReading(s);
  const marks=Object.entries(b.效果||{}).map(([key,value])=>'<p>'+esc(key)+'<b>'+esc(value)+'</b></p>').join('');
  open(esc(b.名称),'<div class="reading">'+fiveLine(stats(s),b.品阶)+
    '<p>'+esc(b.叙述效果||calligraphy[b.品阶])+'</p></div>'+
    (marks?'<div class="bill">'+marks+'</div>':''),b.品阶);
}

// 只在确认后应用，按 Esc 或点关闭均丢弃本次草稿。
export function designBody(s,{open,modal,btn,field,toast,apply}){
  const grade=s.body.品阶, slots=grades.indexOf(grade), cap=先天单项上限[grade];
  const initial=stats(s), points={...initial}, budget=total(points);
  const narrative='叙述效果';
  let words=[...s.body.关键词,...(s.bodyText?[narrative]:[])];
  const unspent=()=>budget-total(points);
  const qs=selector=>modal.querySelector(selector);
  const adjust=(key,by)=>'<button data-a="assign" data-v="'+key+'" data-by="'+by+'" aria-label="'+(by<0?'降低':'提升')+key+'">'+(by<0?'−':'＋')+'</button>';
  const trait=(word,label,detail)=>btn('trait',icon(symbols[word]||'stars')+'<span>'+label+'</span>'+icon('check','chosen'),word,'',detail);
  function refresh(){
    qs('.unspent').textContent='可分配 '+unspent()+' / '+budget;
    for(const row of modal.querySelectorAll('.attribute')){
      const key=row.dataset.key, n=points[key];
      row.querySelector('output').textContent=n;
      row.querySelector('input').value=n;
      row.style.setProperty('--ratio',(100*n/cap)+'%');
      row.querySelector('[data-by="-1"]').disabled=n===0;
      row.querySelector('[data-by="1"]').disabled=n===cap||!unspent();
    }
    qs('.slots').textContent=slots?'已选 '+words.length+' / '+slots:'凡体无常驻词条';
    for(const b of modal.querySelectorAll('[data-a="trait"]'))b.setAttribute('aria-pressed',words.includes(b.dataset.v));
    if(slots){
      qs('.slots').setAttribute('aria-label','已选 '+words.join('、'));
      qs('.traitNote').hidden=!words.includes(narrative);
    }
    qs('.ready').textContent=unspent()?'尚有 '+unspent()+' 点待分配':slots-words.length?'还可选 '+(slots-words.length)+' 条，留空随机补齐':'可先减点，再分给其他属性';
  }
  open('自创体质', '<div class="designTitle">'+inscription('体质题名',field('physName','体质名称',s.points?s.body.名称:'',16,'选填，留空依词条取名'))+'</div>'+
    '<div class="craftStats"><div class="label"><b>先天分点</b><span class="unspent"></span>'+btn('resetPoints',icon('refresh')+'还原','','quiet')+'</div>'+
    '<div class="statRows">'+五维.map(k=>'<div class="attribute" data-key="'+k+'"><span>'+icon(statIcons[k])+k+'</span><label class="scale"><input type="range" min="0" max="'+cap+'" aria-label="'+k+'分点"></label>'+adjust(k,-1)+'<output></output>'+adjust(k,1)+'</div>').join('')+
    '</div></div><div><div class="label"><b>常驻词条</b><span class="slots"></span></div>'+
    (slots?'<div class="traits">'+pool(s).map(({名称:word,字段:key,数值:value})=>trait(word,key==='双修分配比例'?'双修分配':key,key+' '+value)).join('')+
      trait(narrative,narrative,'占一条，由你书写体质的特殊表现')+
      btn('rollTraits',icon('dice')+'随机词条','','traitAction')+btn('resetTraits',icon('refresh')+'清空重选','','traitAction')+'</div>'+
      '<label class="traitNote" hidden><span>'+icon('edit')+'叙述效果<small>占一条 · 仅作叙述</small></span>'+
      '<textarea rows="2" maxlength="180" aria-label="叙述效果" placeholder="如，月光落在掌心时，能听见附近草木的低语。"></textarea></label>':'')+'</div>'+
    '<div class="designEnd"><small class="ready" role="status"></small>'+btn('applyBody',brush+'<span>定下体质</span>'+icon('next'),'','commitBody')+'</div>',grade);
  modal.dataset.panel='designer';
  modal.append(qs('.designEnd'));
  const prose=qs('.traitNote textarea');
  if(prose)prose.value=s.bodyText;
  qs('.statRows').addEventListener('input',event=>{
    const input=event.target;
    const k=input.closest('.attribute').dataset.key;
    points[k]=Math.min(points[k]+unspent(),Number(input.value));
    refresh();
  });
  refresh();
  return (action,k,by)=>{
    switch(action){
      case 'rollTraits':{
        const keep=slots>1&&words.includes(narrative);
        words=recipe(生成体质({品阶:grade})).关键词;
        if(keep)words[slots-1]=narrative;
        break;
      }
      case 'resetTraits':words=[];break;
      case 'resetPoints':Object.assign(points,initial);break;
      case 'assign':
        if((by>0&&unspent()&&points[k]<cap)||(by<0&&points[k]>0))points[k]+=by;
        break;
      case 'trait':
        if(words.includes(k))words=words.filter(x=>x!==k);
        else if(words.length<slots)words.push(k);
        else if(slots===1||k===narrative)words[slots-1]=k;
        else return toast('词条已满，请先取消一项');
        break;
      case 'applyBody':{
        if(unspent()||!先天分配合规(grade,points))return toast('请分配完剩余的 '+unspent()+' 点');
        const name=qs('[data-f="physName"]').value.trim();
        const hasNote=words.includes(narrative), note=hasNote?prose.value.trim():'';
        if(hasNote&&!note){prose.focus();return toast('请写下叙述效果，或取消这条词条')}
        try{
          const keywords=words.filter(w=>w!==narrative);
          const spec=recipe(生成体质({品阶:grade,...(name&&{名称:name}),关键词:keywords}));
          // 生成器先写指定词条，再补空位。最后一位已给玩家文字，不保留补出的数值。
          if(hasNote)spec.关键词.pop();
          s.body=spec;
        }catch(e){toast(e.message);return}
        s.bodyText=note;
        s.points={...points};
        modal.close();
        apply();
        return;
      }
    }
    refresh();
    if(k===narrative&&words.includes(narrative)){
      prose.focus({preventScroll:true});
      prose.scrollIntoView({block:'nearest'});
    }
  };
}
