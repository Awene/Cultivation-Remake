import { 字段, 境界项, 示例, 创建样本, 复现参数, 随机姓名 } from './model.mjs';
import { 身份, 视图 } from './views.mjs';
import { 绘山水 } from './art.mjs';
import { icon } from './icons.mjs';
import { 伙伴经历,随行经历 } from '../companions.mjs';
import { 种族表 } from '../races.mjs';

const el=id=>document.getElementById(id);
const controls=el('controls');
for(const node of document.querySelectorAll('[data-i]'))node.outerHTML=icon(node.dataset.i);
绘山水(el('mountains'));
const opt=(id,values)=>values.forEach(([key,v])=>el(id).add(new Option(v,key)));
opt('realm',境界项);
opt('race',字段.种族.enum.map(name=>[name,name]));
function origins(){
  el('origins').replaceChildren(...种族表[el('race').value].map(x=>new Option(x,x)));
}
el('race').oninput=()=>{el('origin').value='';origins()};
const fields={talent:'天资',power:'同阶实力',element:'五行倾向'};
for (const [id,k] of Object.entries(fields)) opt(id,[['','随机'],...字段[k].enum.map(s=>[s,s])]);
for (const id of ['yin','yang'])opt(id,[['','自动'],['true','保有'],['false','已失'],['null','无']]);
opt('examples',示例.map(([label],i)=>[i,label]));
opt('examples',[['file','从 JSON 复现…']]);

let sample,tab='overview',timer;
const selected={战斗倾向:[],生产倾向:[]};
const words=text=>[...new Set(text.split(/[、，,;；\n]/).map(k=>k.trim()).filter(Boolean))];
const counter=k=>['','一','二','三','四','五','六'][k];
const show=(id,txt)=>{
  el(id).textContent=txt;
  el(id).hidden=!txt;
};
function toast(txt){
  show('notice',txt);
  clearTimeout(timer);
  timer=setTimeout(()=>show('notice',''),2200);
}
function paintChoice(box,k) {
  for(const button of box.children){
    const n=selected[k].indexOf(button.value)+1;
    button.setAttribute('aria-pressed',n>0);
    button.textContent=button.value;
    button.title=n?'第'+counter(n)+'倾向，点击取消':'加入倾向';
    if(n){
      const badge=document.createElement('em');
      badge.textContent=n;
      button.prepend(badge);
    }
  }
}
const groups={fight:'战斗倾向',craft:'生产倾向'};
for(const [id,k] of Object.entries(groups)){
  const box=el(id);
  for(const key of 字段[k].items.enum) {
    const b=document.createElement('button');
    b.type='button';
    b.value=key;
    b.onclick=()=>{
      const list=selected[k],i=list.indexOf(key);
      if(i<0)list.push(key);
      else list.splice(i,1);
      paintChoice(box,k);
      render();
    };
    box.append(b);
  }
}
function readRequest(){
  const req={姓名:el('name').value.trim(),L:Number(el('realm').value)};
  if(el('race').value!=='人族')req.种族=el('race').value;
  if(el('origin').value.trim())req.原身=el('origin').value.trim();
  for (const [id,k] of Object.entries(fields))if(el(id).value)req[k]=el(id).value;
  for (const [id,k] of [['yin','元阴'],['yang','元阳']])
    if(el(id).value)req[k]=JSON.parse(el(id).value);
  for(const [k,list] of Object.entries(selected))if(list.length)req[k]=[...list];
  const bio=el('life').value.trim();
  if(bio) req.生平=bio==='[]'?[]:words(bio);
  const list=words(el('words').value);
  if(list.length)req.关键词=list;
  return req;
}

function loadForm([,seed,req]){
  el('name').value=req.姓名;
  el('race').value=req.种族??'人族';
  el('origin').value=req.原身??'';
  origins();
  el('realm').value=req.L;
  el('seed').value=seed;
  for(const [id,k] of Object.entries(fields))el(id).value=req[k]??'';
  for(const [id,k] of [['yin','元阴'],['yang','元阳']]) el(id).value=req[k]===undefined?'':String(req[k]);
  for(const [id,k] of Object.entries(groups)){
    selected[k]=[...(req[k]??[])];
    paintChoice(el(id),k);
  }
  el('life').value=req.生平?.join('、')??'';
  if(req.生平?.length===0) el('life').value='[]';
  el('words').value=req.关键词?.join('、')??'';
  render();
}

const tabs=el('sections');
for (const [id,[title]] of Object.entries(视图)){
  const b=document.createElement('button');
  b.dataset.tab=id;
  b.innerHTML=icon(id)+'<span>'+title+'</span><small></small>';
  tabs.append(b);
}
function renderView(){
  for(const b of tabs.children){
    const key=b.dataset.tab;
    b.setAttribute('aria-current',key===tab?'page':'false');
    const countKey=视图[key][2];
    if(countKey)b.querySelector('small').textContent=sample[countKey].length;
  }
  el('content').innerHTML=视图[tab][1](sample);
}
function render(){
  try {
    const result=创建样本(readRequest(),el('seed').valueAsNumber);
    sample=result;
    el('identity').innerHTML=身份(sample);
    renderView();
    show('error','');
    show('fileError','');
    const skipped=result.结果.功法搭配.未匹配;
    show('warning',skipped.length?'未匹配的功法关键词　'+skipped.join('、')+'。请检查境界、招式类型和效果预算。':'');
    el('sampleInfo').textContent='抽样编号 '+sample.编号;
    el('report').classList.remove('stale');
    el('data').disabled=el('download').disabled=false;
    el('done').disabled=false;
  }catch(e){
    show('error',e.message);
    show('warning','输入有误，仍显示上次生成的样本。');
    el('report').classList.add('stale');
    el('data').disabled=el('download').disabled=el('done').disabled=true;
  }
}
el('report').addEventListener('click',e=>{
  const target=e.target.closest('[data-tab]');
  if(!target)return;
  tab=target.dataset.tab;
  renderView();
  const node=target.dataset.idx!==undefined?el('item'+target.dataset.idx):null;
  if (node){
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'center'});
    node.classList.add('spot');
  }else{
    // 分类栏吸顶后自身的 top 恒为零，根据内容区还原新页起点。
    const offset=el('content').getBoundingClientRect().top-tabs.offsetHeight-parseFloat(getComputedStyle(tabs).marginBottom);
    if (offset<0) window.scrollBy(0,offset);
  }
});
controls.oninput=e=>{
  if(!e.isComposing && !['examples','file'].includes(e.target.id))render();
};
controls.oncompositionend=render;
controls.onsubmit=e=>{e.preventDefault();render()};
el('reset').onclick=()=>{tab='overview';loadForm(示例[0])};
el('examples').onchange=e=>{
  if(e.target.value==='')return;
  if(e.target.value==='file')el('file').click();
  else {
    const example=示例[Number(e.target.value)];
    tab=随行经历(example[2].生平)?'companions':'overview';
    loadForm(example);
  }
  e.target.value='';
};
el('file').onchange=async e=>{
  const f=e.target.files[0];
  if(!f)return;
  e.target.value='';
  try{loadForm(复现参数(await f.text()))}
  catch(err){show('fileError',err.message)}
};
const draw=()=>Math.floor(Math.random()*4294967296);
const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
function changeSeed(n){el('seed').value=n>>>0;render()}
el('prev').onclick=()=>changeSeed(Number(el('seed').value)-1);
el('next').onclick=()=>changeSeed(Number(el('seed').value)+1);
el('reroll').onclick=el('rollMobile').onclick=()=>changeSeed(draw());
el('random').onclick=()=>loadForm([null,draw(),{姓名:随机姓名(),L:pick(字段.L.enum)}]);

const options=[
  ['随行伙伴',伙伴经历.join(' ')],
  ['出身与家境','名门弟子 世家子弟 散修出身 失去传承 家境贫寒 家境富裕 家道中落 商贾出身 败家成性'],
  ['修行经历','奇遇连连 苦修之士 大器晚成 久困瓶颈 多次突破失败 根基深厚 曾经洗髓 丹药堆砌 掠夺修行'],
  ['实战与技艺','身经百战 生死搏杀 养尊处优 常年逃亡 潜心钻研 匠人传承 常年采集 专精一道 博采众长 百艺傍身'],
  ['境况与装扮','身负重伤 屡次燃寿 服用延寿丹 寿元将尽 衣着朴素 衣着华贵 常年披甲 舞姬 隐藏身份 男扮女装 女扮男装'],
];
let chosen;
const picker=el('lifeDialog');
for(const [label,names] of options){
  const group=document.createElement('div');
  group.innerHTML='<b>'+label+'</b>';
  for(const name of names.split(' ')){
    const b=document.createElement('button');
    b.textContent=b.value=name;
    b.onclick=()=>{
      if(chosen.has(name))chosen.delete(name);
      else {
        if(伙伴经历.includes(name)) for(const k of chosen) if(随行经历([k])) chosen.delete(k);
        if(name==='男扮女装')chosen.delete('女扮男装');
        if(name==='女扮男装')chosen.delete('男扮女装');
        chosen.add(name);
      }
      markLife();
    };
    group.append(b);
  }
  el('experiences').append(group);
}
function markLife(){
  for(const b of el('experiences').querySelectorAll('button'))b.setAttribute('aria-pressed',chosen.has(b.value));
}
el('pickLife').onclick=()=>{
  chosen=new Set(words(el('life').value).filter(s=>s!=='[]'));
  markLife();
  picker.showModal();
  picker.scrollTop=0;
};
el('content').addEventListener('click',e=>{
  if(e.target.closest('[data-life]')) el('pickLife').click();
});
function setLife(value) {
  el('life').value=value;
  picker.close();
  render();
}
el('emptyLife').onclick=()=>setLife('[]');
el('applyLife').onclick=()=>setLife([...chosen].join('、'));

const dialog=el('settingsDialog');
el('edit').onclick=()=>{
  el('settingsBody').append(controls);
  dialog.showModal();
  dialog.scrollTop=0;
};
el('done').onclick=()=>dialog.close();
dialog.onclose=()=>el('rail').append(controls);
matchMedia('(min-width: 921px)').addEventListener('change',e=>{if(e.matches)dialog.close()});
for (const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{
  const r=d.getBoundingClientRect();
  if(e.target===d && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
});

const part=()=>el('source').value==='完整样本'?sample.数据:sample.数据[el('source').value];
function showJSON(){
  el('json').value=JSON.stringify(part(),null,2);
  el('json').scrollTop=0;
}
el('source').onchange=showJSON;
el('data').onclick=()=>{showJSON();el('jsonDialog').showModal()};
el('copy').onclick=async ()=>{
  const node=el('json');
  try {await navigator.clipboard.writeText(node.value)}
  catch {
    node.select();
    if(!document.execCommand('copy')){el('copy').textContent='请手动复制';return}
  }
  el('copy').textContent='已复制';
  setTimeout(()=>{el('copy').innerHTML=icon('copy')+'复制'},1300);
};
function download(obj,suffix){
  const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;
  link.download=(sample.p.姓名+'-'+suffix+'-'+sample.编号).replace(/[\\\/:*?"<>|]/g,'_')+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
el('savePart').onclick=()=>download(part(),el('source').value);
el('download').onclick=()=>{download(sample.数据,'完整样本');toast('已生成样本 JSON')};
loadForm(示例[0]);
