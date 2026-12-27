import { 生产辅助 } from '../../crafting/production.mjs';
import { 生产词条表 } from '../../combat/items.mjs';
import { escape as esc, fmt, tone } from '../../preview/ui.mjs';
import { icon } from '../../character/profile/icons.mjs';

const mark = (k,i='')=>`<span class="mark" style="${tone(k)}">${i?icon(i):esc(k)}</span>`;
const num = n=>fmt(n);
const summary = (s)=>[s.境界,s.单位.品质+'品',s.单位.成长.五行+'系',s.单位.体型].join(' · ');
const quality={凡:'#d5dfda',黄:'#f0cb79',玄:'#aed7ef',地:'#f5d397',天:'#ffc5a1'};
export function 身份(s) {
  const u=s.单位, a=u.成长;
  return `<div class="title-line"><span class="kind">${s.类别}</span>${s.名称!==a.原型 ? '<strong>'+esc(a.原型)+'</strong>' : ''}<span class="seedLabel">样本 № ${s.记录.抽样编号}</span></div>
  <div class="name"><h2>${esc(s.名称)}</h2><span class="seal" style="color:${quality[u.品质]}">${u.品质}品</span></div>
  <div class="meta">${[s.境界,u.体型,a.五行+'系',u.生产特长?'擅长'+u.生产特长+(u.生产词条?' · '+u.生产词条:''):''].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')}</div>
  <p>${esc(u.描述)}</p>`;
}
function 基础(术){
  return Object.entries(术.基础数值??{}).filter(([,n])=>n>0).map(([k,n])=>`<span>${k} <b>${num(n)}</b></span>`).join('');
}
function 词条(x){
  return x.词条.map(v=>'<li>'+esc(v)+'</li>').join('') + (x.代价?'<li class="negative">代价 · '+esc(x.代价)+'</li>':'');
}
function 卡片(s,x,i) {
  const a=x.术;
  return `<article class="spell" style="${tone(a.五行)}"><div class="line">
    <div class="skillTitle">${mark(a.五行)}<div><h3>${esc(a.名称)}</h3>
    <small>${a.类型} · ${a.大境界}${a.品质}品 · ${x.耗费}</small></div></div>
    <button class="link" data-slot="${i+1}">${s.兽?'换招':'改装'} ${icon('right')}</button></div>
    <p>${esc(a.描述)}</p><div class="chips stats">${基础(a)}</div>
    <ul>${词条(x)}</ul></article>`;
}
function 部件(s) {
  return `<section class="panel parts"><div class="line"><h2>${icon('lotus')}五行精华</h2><small>${s.兽?'天然攻防':'机体攻防共用'}</small></div>
    ${s.部件.map((x,i)=>`<div class="part">
      <div class="line"><b>${icon(i?'shield':s.兽?'sword':'skills')}${esc(x.名称)}</b><small>${x.五行}系 · 共 ${num(x.总量)}</small></div>
      <div class="essence">${Object.entries(x.五行精华).map(([k,n])=>`<i style="${tone(k)};width:${100*n/x.总量}%"></i>`).join('')}</div>
      <div class="breakdown">${Object.entries(x.五行精华).map(([k,n])=>`<span style="${tone(k)}"><i></i>${k} <b>${num(n)}</b></span>`).join('')}</div></div>`).join('')}
    ${s.兽?'':'<p class="subnote">木精华提高结构上限，水精华提高灵气容量。主动动作可向主人借灵，受击偏转仅用机体储备。</p>'}</section>`;
}
function 根基(s) {
  const u=s.单位;
  return `<section class="panel base"><div class="line"><h2>${icon('skills')}${s.兽?'五维属性':'机体属性'}</h2>
    <small>${s.兽?'修炼进度 '+u.修炼进度.修炼进度+'%':'完整度 '+s.v.完整度+'%'}</small></div>
    <div class="attributes">${Object.entries(s.属性).map(([k,n])=>`<div>${k}<strong>${num(n)}</strong></div>`).join('')}</div>
    <div class="line"><h3>战斗技艺</h3><small>${s.兽?'主修 · '+u.特长[0]+(u.特长[1]?'　副修 · '+u.特长[1]:''):'按品质统一计算'}</small></div>
    <div class="proficiency">${Object.entries(s.v.技艺).map(([k,n])=>`<div class="line">${k}<b>${num(n)}</b></div>`).join('')}</div>
    ${!s.兽?'<small>配招倾向　'+u.成长.战斗倾向.join('、')+'</small>':''}</section>`;
}
function 生产卡(s) {
  const u=s.单位, 词=u.生产词条;
  if(!u.生产特长) return '';
  const a=生产辅助(Math.floor(s.L),u.生产特长,{[s.类别]:u});
  const [值,单位,说明]=生产词条表[词]??[];
  const 数值=词?Number((值*a.词条强度[词]*(单位==='%'?100:1)).toFixed(2)):'';
  return '<section class="panel craft-summary"><div class="line"><h2>'+icon('art')+'生产辅助</h2><small>独立于战斗技能槽</small></div>'+
    '<div class="line"><b>'+esc(u.生产特长)+' · 同境辅助 +'+Number(a.合计.toFixed(3))+'</b>'+
    '<strong>'+esc(词??'未指定词条')+'</strong></div>'+
    (词?'<div>'+esc(说明)+' '+数值+单位+'。<small>低于产物一境、两境时分别保留 50%、25%，低三境起不生效。</small></div>':'')+'</section>';
}
export function 档案(s) {
  const v=s.v, u=s.单位;
  const data=[
    [s.兽?'气血上限':'结构上限',num(v.气血上限),'heart','火'],
    [s.兽?'灵气上限':'灵气容量',num(v.灵气上限),'drop','水'],
    ['遁速',num(v.遁速),'wind','木'],
    s.兽?['年龄 / 寿命',num(u.寿元.年龄)+' <em>/ '+num(u.寿元.寿命)+'</em>','lotus','金']:['完整度',v.完整度+'%','shield','金']
  ];
  return `<div class="panel numbers">${data.map(([k,n,i,c])=>`<div>${mark(c,i)}<div><small>${k}</small><strong>${n}</strong></div></div>`).join('')}</div>
    <section class="panel skills"><div class="line"><h2>${icon('arts')}${s.兽?'灵兽技能':'内置技能'}</h2><small>已用 ${s.技能.length} / ${s.Q>=3?2:1} 槽</small></div>
    <div class="duo">${s.技能.map((x,i)=>卡片(s,x,i)).join('')}${s.技能.length===1?
      `<div class="locked"><span>${icon('plus')}</span><b>第二技能槽</b><small>品质提升至地品时开启</small><button class="link" id="unlock">试升地品 ${icon('arrow')}</button></div>`:''}</div></section>
    ${生产卡(s)}
    <div class="duo">${根基(s)}${部件(s)}</div>`;
}
function 对照技能(x) {
  if(!x) return '<small>未开启</small>';
  return `<b>${esc(x.术.名称)}</b><small>${x.术.类型} · ${x.耗费}</small><div class="chips stats">${基础(x.术)}</div><ul>${词条(x)}</ul>`;
}
export function 对比(a,b) {
  const fields=s=>({名称:s.名称,原型:s.单位.成长.原型,体型:s.单位.体型,五行:s.单位.成长.五行,...s.数值,
    ...Object.fromEntries(s.部件.map((x,i)=>[s.兽?(i?'天然防御':'天然攻击'):'机体精华',
      Object.entries(x.五行精华).map(([k,n])=>k+num(n)).join(' ') ]))});
  const x=fields(a),y=fields(b);
  const val=v=>typeof v==='number'?num(v):esc(v);
  const items=Object.keys(x).filter(k=>x[k]!==y[k]).map(k=>`<div class="compareRow"><span>${k}</span>
    <div>${val(x[k])}</div><div>${val(y[k])}</div></div>`);
  return `<h3>变化对比</h3><div class="compareRow rowHead"><span></span><b>变化前</b><b>变化后</b></div>
    <div class="compareRow"><span>档案</span><div>${summary(a)}</div><div>${summary(b)}</div></div>
    ${items.join('')}
    ${b.技能.map((t,i)=> JSON.stringify(t.术)===JSON.stringify(a.技能[i]?.术)?'':`<div class="compareRow"><span>槽位 ${i+1}</span>
    <div>${对照技能(a.技能[i])}</div><div>${对照技能(t)}</div></div>`).join('')}`;
}
