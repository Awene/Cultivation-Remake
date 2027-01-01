import { icon } from './icons.mjs';
import { 出招读数 } from './model.mjs';
import { 实力档位 } from '../biography.mjs';
import { 穿搭概览 } from '../outfit.mjs';
import { 五维偏向, 种族加成 } from '../races.mjs';
import { 速度分, 徒手威力 } from '../../combat/rules.mjs';
import { 阵法维持费 } from '../../combat/arts.mjs';

const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=x=>x.toLocaleString('zh-CN',{maximumFractionDigits:3});
const sum=obj=>Object.values(obj).reduce((a,b)=>a+b,0);
const status=v=>v===null?'无':v?'保有':'已失';
const grade=q=>`<span class="grade q${q}">${q}品</span>`;
const element=x=>`<span class="element el${x}">${x}</span>`;
const details=(obj={},unit='')=>Object.entries(obj).map(([k,v])=>`<span>${k} <b>${typeof v==='number'?fmt(v):esc(v)}${unit}</b></span>`).join('');
const tag=x=>`<span class="pill">${esc(x)}</span>`;
const empty=(ico,txt)=>`<div class="card empty">${icon(ico)}<p>${txt}</p></div>`;
const title=(ico,name,extra='')=>`<div class="row title"><h3>${icon(ico)}${name}</h3>${extra}</div>`;
const more=tab=>`<button class="link" data-tab="${tab}">查看全部 ${icon('right')}</button>`;
const table=(labels,items)=>`<div class="overflow"><table class="${labels.length>5?'long':''}"><thead><tr>${labels.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${items.map(row=>'<tr>'+row.map((x,i)=>'<td data-field="'+labels[i]+'">'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const panel=(ico,text,content,extra='')=>`<section class="card panel">${title(ico,text,extra)}${content}</section>`;
const gem=(key,q)=>`<span class="gem q${q}">${icon(key)}</span>`;
const gearIcon=x=>({武器:'sword',足部:'feet',典籍:'scroll'})[x.类型]??'gear';
const artIcon=x=>({心法:'lotus',护体:'shield',身法:'wind',近身:'battle',御物:'sword',阵法:'skills',辅助:'drop'})[x.类型]??'art';
const amt=费用=>Object.entries(费用).filter(([,v])=>v).map(([k,v])=>k+' '+fmt(v)+(k==='寿命'?' 年':'')).join(' · ')||'无消耗';
const lines=词条=>`<ul class="effects">${词条.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>`;

export function 身份({p,结果}) {
  const {大境界,小境界}=p.境界;
  return `<div class="who"><h2>${esc(p.姓名)}</h2><span>${大境界}${大境界==='凡人'?'':小境界}</span></div>
    <div class="identityLine"><span><b>${esc(p.种族)}</b>${p.原身?' · '+esc(p.原身):''}</span>${五维偏向[p.种族]?'<span>偏'+五维偏向[p.种族]+'</span>':''}
    ${Object.entries(种族加成(p)).map(([k,v])=>'<span>'+(k==='神识受伤倍率'?'神识易伤 +'+Math.round((v-1)*100)+'%':k+' +'+v+(k==='状态抵抗'?'%':''))+'</span>').join('')}</div>
    <div class="identityLine"><span>天资 <b>${p.天资}</b></span><span>同阶 <b>${p.同阶实力}</b></span><span><b>${fmt(p.寿元.年龄)}</b> 岁</span><span>余寿 <b>${fmt(结果.剩余寿命)}</b> 年</span></div>
    <div class="tags">${(p.生平.length?p.生平:['无特殊经历']).map(tag).join('')}</div>`;
}

function resources({p,战斗:v}){
  const item=(key,label,n,max)=>`<div class="resource ${key}"><div>${icon(key)}${label}</div>
    <strong>${fmt(n)}${max===100&&key==='lotus'?'%':''}</strong>${max&&key!=='lotus'?'<small> / '+fmt(max)+'</small>':''}
    ${max?`<div class="bar"><i style="width:${Math.min(100,n/max*100)}%"></i></div>`:''}</div>`;
  return `<div class="card resources">${item('heart','气血',v.气血,v.气血上限)}${item('drop','灵气',v.灵气,v.灵气上限)}${item('lotus','修炼进度',p.修炼进度.修炼进度,100)}${item('coin','随身灵石',p.持有.灵石)}</div>`;
}

function radar(p) {
  const keys=Object.keys(p.属性);
  const max=Math.max(20,Math.ceil(Math.max(...Object.values(p.属性))/5)*5);
  const point=(i,r)=>[165+Math.sin(i*Math.PI*.4)*r,113-Math.cos(i*Math.PI*.4)*r];
  const polygon=(mult,cls)=>`<polygon class="${cls}" points="${keys.map((k,i)=>point(i,78*mult(k)).join(',')).join(' ')}"/>`;
  return `<svg class="radar" viewBox="0 0 330 222" role="img" aria-label="先天与当前五维属性对照，外圈 ${max} 点">
    <title>${keys.map(k=>k+' '+p.先天属性[k]+' → '+p.属性[k]).join('，')}</title>
    ${[1,.8,.6,.4,.2].map(n=>polygon(()=>n,'gridline')).join('')}
    ${keys.map((k,i)=>`<path d="M165 113L${point(i,78).join(' ')}" class="ray"/>`).join('')}
    ${polygon(k=>p.属性[k]/max,'current')+polygon(k=>p.先天属性[k]/max,'innate')}
    ${keys.map((key,i)=>{
      const [x,y]=point(i,78*p.属性[key]/max);
      const [u,v]=point(i,101);
      const anchor=i===0?'middle':i<=2?'start':'end';
      return `<g><title>${key}　先天 ${p.先天属性[key]}　当前 ${p.属性[key]}</title>
      <circle cx="${x}" cy="${y}" r="3.6"/><text x="${u}" y="${v+5}" text-anchor="${anchor}">${key} <tspan>${p.属性[key]}</tspan></text></g>`;
    }).join('')}
    </svg>`;
}

function brief(x,idx,arts) {
  const a=x.定义;
  return `<button class="brief" data-tab="${arts?'arts':'gear'}" data-idx="${idx}">
    ${gem(arts?artIcon(a):gearIcon(a),a.品质)}<span class="slot">${arts?a.类型:x.槽}</span>
    <b>${esc(a.名称)}</b>${grade(a.品质)}${icon('right')}</button>`;
}
function overview(s){
  const {p,装备,功法,结果,战斗:v}=s;
  const {体质:t,灵根:r,修炼进度:j}=p;
  const gain=sum(p.属性)-sum(p.先天属性);
  const row=(label,value)=>`<div class="pairline"><span>${label}</span><div>${value}</div></div>`;
  const root=row('灵根',r.品阶+(v.L?' '+r.五行.map(element).join(''):''))
    +row('体质',t.名称+' <span class="trait">'+t.品阶+'</span>')
    +row('体质效果',Object.entries(t.效果??{}).map(([k,val])=>k+' '+val).join(' · ')||'无')
    +row('寿元',fmt(p.寿元.年龄)+' / '+fmt(p.寿元.寿命)+' 年')
    +row('元阴 / 元阳',status(t.元阴)+' / '+status(t.元阳))
    +row('丹毒 / 天谴',j.丹毒+' / '+j.天谴);
  const chart=panel('skills','五维属性',radar(p)+`<div class="legend"><span>先天 ${sum(p.先天属性)}</span><span>当前 ${sum(p.属性)}</span></div>`,
    `<small>成长 +${gain}</small>`);
  const worn=panel('gear','穿戴装备',装备.map((x,i)=>brief(x,i,false)).join(''),more('gear'));
  const learned=panel('arts','所学功法',功法.length?功法.slice(0,4).map((x,i)=>brief(x,i,true)).join(''):'<p class="hint">凡人初始没有已学功法。</p>',more('arts'));
  const banner=结果.功法搭配.联动.length ? `<button class="combo" data-tab="arts">${icon('art')} 功法联动 <b>${结果.功法搭配.联动.join(' → ')}</b>${icon('right')}</button>` : '';
  const pet=s.伙伴[0];
  const 随行=pet?`<button class="combo" data-tab="companions">${icon('companions')}${p.出战配置?'出战':'随行'}${pet.类别}
    <b>${esc(pet.名称)}</b><span>${esc(pet.单位.成长.原型)} · ${pet.境界}</span>${grade(pet.单位.品质)}${icon('right')}</button>`:'';
  return resources(s)+随行+`<div class="grid2">${chart}${panel('lotus','修行根基',root)}${worn}${learned}</div>`+banner;
}

function skillView(s){
  const {技艺,战斗:v,p}=s;
  const group=(战技)=>{
    const list=战技?技艺.战斗类:技艺.生产类;
    const cols=战技?['技艺','熟练度','实战值','判定分','威力加值']:['技艺','熟练度','判定分'];
    const rows=list.map(t=>{
      const name=(t.顺位?`<em>${t.顺位}</em>`:'')+t.名称;
      return [name,fmt(t.熟练度),...(战技?[`<span class="${t.有效!==t.熟练度?'changed':''}">${fmt(t.有效)}</span>`]:[]),t.判定分,...(战技?['+'+fmt(t.威力加值)]:[])];
    });
    return panel(战技?'battle':'scroll',战技?'战斗技艺':'生产技艺',table(cols,rows),'<small>数字标记修习顺序</small>');
  };
  const readings={遁速:v.遁速,速度分:速度分(v),徒手威力:徒手威力(v),护体减免:v.护体?.基础数值?.减免??0,护体灵防:v.护体?.基础数值?.灵防??0};
  const stats=panel('wind','战斗读数',`<div class="readings">${details(readings)}</div><p class="hint">实战值计入当前配装、体质与运转功法。护体栏只显示护体功法的基础值。</p>`);
  const attacks=出招读数(s).map(x=>[esc(x.名称)+(x.蓄力?' · 蓄力':''),x.方式,esc(x.武器||'—'),fmt(x.攻击),fmt(x.穿透),fmt(x.灵穿),amt(x.费用)]);
  const actions=panel('sword','出招试算',table(['招式','方式','武器','攻击','穿透','灵穿','动作消耗'],attacks)+
    '<p class="hint">按当前配装计算直接攻击的面板值。未计暴击、蓄力、条件触发及目标防御。幻术、辅助和阵法详见功法页。</p>');
  const dims=Object.keys(p.属性);
  return stats+group(true)+actions+group(false)+panel('skills','五维成长',table(['属性','先天','成长','当前'],dims.map(k=>[k,p.先天属性[k],'+'+(p.属性[k]-p.先天属性[k]),p.属性[k]])));
}

function cardTop(ico,a,sub){
  return `<div class="itemHeading">${gem(ico,a.品质)}<div><h4>${esc(a.名称)}</h4><small>${esc(sub)}</small></div>${grade(a.品质)}</div>`;
}
function gearCard(x,i,bag=false) {
  const a=x.定义;
  const acts=Object.entries(a.攻击动作??{}).map(([k,v])=>k+' · '+esc(v)).join('　');
  return `<article tabindex="-1" id="item${i}" class="card item">
    ${cardTop(gearIcon(a),a,[x.槽??a.类型,a.子类,a.大境界,x.五行+'系'].join(' · '))}
    <p class="desc">${esc(a.描述)}</p>
    <div class="essence">${Object.entries(a.五行精华).map(([k,v])=>`<span>${element(k)}<b>${fmt(v)}</b></span>`).join('')}</div>
    <div class="row minor"><span>完整度 ${x.完整度}%</span><span>${bag?'仅持有':a.类型==='饰品'?'仅提供词条':acts||'参与防守'}</span></div>
    ${lines(x.词条)}
  </article>`;
}
function equipment(s) {
  const {衣样,配装档}=s.结果;
  const dress=`<div class="card band"><span class="palette">${衣样.色样.map(c=>'<i style="background:#'+c+'"></i>').join('')}</span>
    <b>${穿搭概览(衣样,s.装备.map(x=>x.槽))}</b><span>${衣样.风格} · ${衣样.适用}</span><small>配装档　${实力档位[配装档]??'顶配'}　<a href="人物穿搭预览.html" target="_blank" rel="noopener">试穿搭配 ↗</a></small></div>`;
  return dress+'<div class="grid2">'+s.装备.map((x,i)=>gearCard(x,i)).join('')+'</div>';
}

function artCard(x,i,book) {
  const a=x.定义;
  const sub=[a.类型,a.大境界,a.五行+'系',book?'未习得':x.运转?'运转中':'已学'].join(' · ');
  const cost=x.运转?'':a.类型==='阵法'? '每轮耗灵气 '+fmt(阵法维持费(a)) : esc(a.消耗??'无消耗');
  const fields=details(a.基础数值)+(cost?'<span>'+cost+'</span>':'')+(a.消耗蓄力?'<span>消耗蓄力 '+a.消耗蓄力+'</span>':'');
  return `<article tabindex="-1" id="item${i}" class="card item">
    ${cardTop(book?'scroll':artIcon(a),book?{...a,名称:book}:a,sub)}
    <p class="desc">${esc(a.描述)}</p>
    ${fields?'<div class="fields">'+fields+'</div>':''}
    ${lines(x.词条)}
  </article>`;
}
function arts(s){
  if(!s.功法.length) return empty('arts','凡人初始没有已学功法。');
  const {功法搭配}=s.结果;
  const sections=[true,false].map(passive=>{
    const list=s.功法.map((x,i)=>x.运转===passive?artCard(x,i):'').filter(Boolean);
    return `<section>${title(passive?'lotus':'sword',passive?'运转功法':'招式与阵法','<small>'+list.length+' 门</small>')}<div class="grid2">${list.join('')}</div></section>`;
  });
  const combo=功法搭配.联动.length?'自动联动　'+功法搭配.联动.join(' → '):'';
  const keys=s.数据.生成入参.关键词?.length?'指定关键词　'+esc(s.数据.生成入参.关键词.join('、')):'';
  return (combo||keys?`<div class="card band">${icon('art')}<b>${combo||keys}</b></div>`:'')+sections.join('');
}
function inventory({p,行囊}) {
  const items=行囊.map((x,i)=>{
    const a=x.定义;
    if (a.类型==='消耗品') return `<article tabindex="-1" id="item${i}" class="card item">
      ${cardTop('drop',a,[a.形式,a.大境界,x.五行+'系'].join(' · '))}
      <p class="desc">${esc(a.描述)}</p>
      <div class="row minor"><span>持有 ×${x.数量}</span><span>${esc(a.消耗??'无消耗')}</span></div>
      ${lines(x.词条)}</article>`;
    return x.记载?artCard({定义:x.记载,词条:x.词条},i,a.名称):gearCard(x,i,true);
  });
  return `<div class="card band">${icon('coin')}<b>${fmt(p.持有.灵石)} 灵石</b><small>已穿戴物品见装备页</small></div>`+
    (items.length?'<p class="hint">战斗中使用消耗品占用一次额外动作。越阶传承仅存放在行囊中。</p><div class="grid2">'+items.join('')+'</div>':empty('bag','除灵石外，行囊中暂无其他物品。'));
}

function companions({p,伙伴,结果}) {
  const {概率,依据,占档}=结果.伙伴搭配;
  const a=伙伴[0];
  const change='<button class="link" data-life>选择经历 '+icon('right')+'</button>';
  if(!a) {
    const reason=p.生平.includes('独行')?'生平选择了独行。':!概率?'凡人默认独行。':'本次携带概率为 '+概率+'%，未抽中伙伴。';
    return panel('companions','随行伙伴','<p>'+reason+'</p><p class="hint">可在生平中选择「驯兽师」或「机关师」查看战斗搭配，也可以选择「生产灵兽」查看随行特长。</p>',change);
  }
  const u=a.单位, v=a.v;
  const 说明=占档?'开战自动放出，主人按个人档分配战斗技艺、装备和功法品质。':
    (依据==='生产灵兽'?'以协助生产为主。':'整队预算不足以安排同阶伙伴。')+'只随行，开战时留在持有栏。';
  const 顶部=panel('companions',p.出战配置?'出战伙伴':'随行伙伴',`
    <div class="itemHeading">${gem(a.兽?'companions':'skills',u.品质)}
    <div><h4>${esc(a.名称)}</h4><small>${a.类别} · ${esc(u.成长.原型)} · ${a.境界} · ${u.体型} · ${u.成长.五行}系</small></div>
    ${grade(u.品质)}</div>
    <p class="desc">${esc(u.描述)}</p>
    <div class="fields">${details({搭配依据:依据,携带概率:概率+'%',整队:p.同阶实力,主人:结果.主人档,伙伴占用:占档+' 档'})}</div>
    <p class="hint">${说明}</p>`,change);
  const readings={
    [a.兽?'气血上限':'结构上限']:v.气血上限,[a.兽?'灵气上限':'灵气容量']:v.灵气上限,遁速:v.遁速,
    ...(a.兽?{'年龄 / 寿命':u.寿元.年龄+' / '+u.寿元.寿命}:{完整度:v.完整度+'%'})
  };
  const stats=panel('battle','战斗读数',`<div class="readings">${details(readings)}</div>
    <p class="hint">战斗倾向　${(u.特长??u.成长.战斗倾向).join('、')}${u.生产特长?'　生产特长　'+u.生产特长:''}</p>
    <div class="fields">${details(v.技艺)}</div>`);
  const parts=panel('skills',a.兽?'天然攻防':'机体精华',a.部件.map(x=>`
    <div class="row minor"><span>${esc(x.名称)}</span><span>${x.五行}系 · 共 ${fmt(x.总量)}</span></div>
    <div class="essence">${Object.entries(x.五行精华).map(([k,n])=>'<span>'+element(k)+'<b>'+fmt(n)+'</b></span>').join('')}</div>`).join(''));
  const skills=a.技能.map((x,i)=>`<article class="card item">
    ${cardTop(artIcon(x.术),x.术,'槽位 '+(i+1)+' · '+x.术.类型+' · '+x.术.五行+'系 · '+x.耗费)}
    <p class="desc">${esc(x.术.描述)}</p>
    <div class="fields">${details(x.术.基础数值)}${x.术.消耗蓄力?'<span>消耗蓄力 '+x.术.消耗蓄力+'</span>':''}</div>
    ${lines(x.代价?[...x.词条,'代价 · '+x.代价]:x.词条)}</article>`).join('');
  return 顶部+'<div class="grid2">'+stats+parts+'</div><section>'+title('arts','伙伴技能','<small>'+a.技能.length+' 个技能槽</small>')+
    (a.技能.length>1?'<div class="grid2">'+skills+'</div>':skills)+'</section>';
}

export const 视图={
  overview:['总览',overview], battle:['战斗与技艺',skillView], gear:['装备',equipment,'装备'], arts:['功法',arts,'功法'], companions:['伙伴',companions,'伙伴'], bag:['行囊',inventory,'行囊'],
};
