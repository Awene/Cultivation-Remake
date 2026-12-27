import { 原型库,品质表,字段,境界项,境界名,词组,初始,创建样本,试改,示例功法,读取功法,导出样本,复现 } from './model.mjs';
import { 身份,档案,对比 } from './views.mjs';
import { 试化形, 化形条件 } from './model.mjs';
import { icon } from '../../character/profile/icons.mjs';
import { 绘山水 } from '../../character/profile/art.mjs';
import { escape as esc } from '../../preview/ui.mjs';

const $=id=>document.getElementById(id);
for(const e of document.querySelectorAll('[data-i]')) e.outerHTML=icon(e.dataset.i);
绘山水($('land'));
const random=()=>Math.floor(Math.random()*2**32);
const text=(id,x)=>$(id).textContent=x;
const msg=(id,x='')=>{text(id,x);$(id).hidden=!x};
const btn=(id,ic,s)=>$(id).innerHTML=icon(ic)+s;
let timer;
function toast(s) {
  msg('toast',s); clearTimeout(timer); timer=setTimeout(()=>msg('toast'),3000);
}
function fill(id,choices,selected) {
  const node=$(id);
  node.replaceChildren(...choices.map(x=>Array.isArray(x)?new Option(x[1],x[0]):new Option(x,x)));
  if(selected!=null) node.value=String(selected);
}
const range=(兽,min=0)=>境界项.filter(([n])=>n>=min&&(兽||Number.isInteger(n)))
  .map(([n])=>[n,境界名(n,兽)+' · L'+n]);
const grades=(min=0)=>品质表.map((x,i)=>[i,x+'品 · Q'+i]).slice(min);
function origins(id,类别,selected,first='随机原型') {
  const list=原型库.filter(x=>x.类别===类别);
  fill(id,[['',first]]);
  for (const item of list) {
    const group=document.createElement('optgroup');
    group.label=item.形;
    for(const k of item.名) group.append(new Option(k,k));
    $(id).append(group);
  }
  $(id).add(new Option('自定义…','*'));
  const known=list.some(t=>t.名.includes(selected));
  $(id).value=selected&&!known?'*':selected??'';
  return [list.length,list.flatMap(x=>x.名).length];
}

const books=示例功法();
const histories={灵兽:{items:[],pos:-1},傀儡:{items:[],pos:-1}};
let kind='灵兽', prefs=[], dialogMode, draft, editSeed;
const history=()=>histories[kind];
const current=()=>history().items[history().pos];
const isBeast=()=>kind==='灵兽';
const onPhone=matchMedia('(max-width: 810px)');
function layout() {
  if(!onPhone.matches) $('settings').close();
  $(onPhone.matches?'mobileDock':'dock').append($('create'));
  $(onPhone.matches?'mobileReset':'formTitle').append($('reset'));
}
layout();
onPhone.addEventListener('change',layout);
function chips() {
  $('tendency').innerHTML=字段.战斗倾向.items.enum.map(x=>{
    const idx=prefs.indexOf(x);
    return `<button type="button" data-pref="${x}" aria-pressed="${idx>=0}">${x}${idx>=0?'<sup>'+(idx+1)+'</sup>':''}</button>`;
  }).join('');
  const keys=词组($('words').value);
  $('tips').innerHTML=['灼烧','范围','治疗','护盾','中毒','眩晕'].map(k=>
    `<button type="button" data-key="${k}" aria-pressed="${keys.includes(k)}">${k}</button>`).join('');
}
function setOrigin() {
  const visible=$('origin').value==='*';
  $('customBox').hidden=!visible;
  $('custom').required=visible;
}
function setForm({请求:q}) {
  const beast=isBeast();
  const [n,m]=origins('origin',kind,q.原型);
  text('count',n+' 类 · '+m+' 种');
  text('originLabel',beast?'灵兽原型':'傀儡原型');
  text('qualityLabel',beast?'血脉品质':'制造品质');
  setOrigin();
  $('custom').value=$('origin').value==='*'?q.原型:'';
  fill('level',range(beast),q.L);
  fill('quality',grades(),q.Q);
  for(const [id,k] of Object.entries({element:'五行',size:'体型',craft:'生产特长'}))
    fill(id,[['',id==='craft'?'无':'随原型'],...字段[k].enum],q[k]??'');
  fill('craftEffect',[['','自动生成'],...字段.生产词条.enum],q.生产词条??'');
  syncCraft();
  $('name').value=q.名称??'';
  $('words').value=q.关键词?.join('、')??'';
  $('description').value=q.描述??'';
  $('seed').value='';
  prefs=q.战斗倾向?.slice()??[];

  btn('make','art','生成'+kind);
  chips();
  msg('error');
}
function request() {
  const 请求={类别:kind,L:Number($('level').value),Q:Number($('quality').value)};
  for(const [k,id] of Object.entries({原型:$('origin').value==='*'?'custom':'origin',名称:'name',描述:'description',五行:'element',体型:'size',生产特长:'craft'})) {
    const value=$(id).value.trim();
    if (value) 请求[k]=value;
  }
  if(请求.生产特长 && $('craftEffect').value) 请求.生产词条=$('craftEffect').value;
  if(prefs.length) 请求.战斗倾向=[...prefs];
  if(词组($('words').value).length) 请求.关键词=词组($('words').value);
  return {请求,编号:$('seed').value===''?random():Number($('seed').value)};
}

function show() {
  const s=current(),h=history();
  $('identity').innerHTML=身份(s);
  $('body').innerHTML=档案(s);
  document.body.classList.toggle('machine',!s.兽);
  $('back').disabled=!h.pos;
  $('next').disabled=h.pos===h.items.length-1;
  text('stage',(h.pos+1)+' / '+h.items.length);
  $('diff').hidden=!h.pos;
  text('reference','L'+s.L+' · Q'+s.Q+'　'+s.记录.操作.length+' 次调整');
  msg('warning',s.未匹配.length?'未匹配的关键词　'+s.未匹配.join('、'):'');
  btn('evolve','art',s.兽?'进化试算':'改装试算');
  const limit=化形条件(s);
  $('transform').hidden=!limit;
  $('transform').disabled=!limit?.允许;
  if(limit)text('transform',limit.允许?'化形预览':limit.最低境界+'可化形');
}
function keep(s) {
  const h=history();
  h.items.splice(h.pos+1);
  h.items.push(s);
  if(h.items.length>32) h.items.shift();
  h.pos=h.items.length-1;
  show();
}
function move(offset) {
  const h=history();
  h.pos=Math.min(h.items.length-1,Math.max(0,h.pos+offset));
  setForm({请求:current().记录.生成入参}); show();
}
function swap(k) {
  kind=k;
  for(const b of $('kinds').children) b.setAttribute('aria-pressed',b.dataset.kind===k);
  if(current()) move(0);
  else {
    setForm(初始[k]);
    keep(创建样本(初始[k].请求,初始[k].编号));
  }
}
function generate(roll=false) {
  const params=request();
  if(roll) params.编号=random();
  try{
    if($('origin').value==='*'&&!params.请求.原型) throw Error('请填写自定义原型');
    const s=创建样本(params.请求,params.编号);
    keep(s);
    if(roll) $('seed').value='';
    msg('error');$('settings').close();
  } catch(e) {
    msg('error',e.message);
    if(onPhone.matches&&!$('settings').open) $('settings').showModal();
  }
}
$('kinds').onclick=e=>{const b=e.target.closest('[data-kind]');if(b&&b.dataset.kind!==kind) swap(b.dataset.kind)};
function syncCraft(){
  const disabled=!$('craft').value;
  $('craftEffect').disabled=disabled;
  $('craftEffect').options[0].text=disabled?'先选特长':'自动生成';
  if(disabled) $('craftEffect').value='';
}
$('craft').onchange=syncCraft;
$('origin').onchange=setOrigin;
$('words').oninput=chips;
$('tips').onclick=e=>{
  const k=e.target.dataset.key;
  if(!k) return;
  const old=词组($('words').value);
  $('words').value=(old.includes(k)?old.filter(t=>t!==k):[...old,k]).join('、');
  chips();
};
$('tendency').onclick=e=>{
  const k=e.target.closest('[data-pref]')?.dataset.pref;
  if(!k) return;
  if(prefs.includes(k)) prefs=prefs.filter(x=>x!==k);
  else if(prefs.length<2) prefs.push(k);
  else prefs[1]=k;
  chips();
};
$('create').onsubmit=e=>{e.preventDefault();generate()};
$('create').addEventListener('invalid',e=>{if($('more').contains(e.target))$('more').open=true},true);
$('mobile').onclick=()=>$('settings').showModal();
$('roll').onclick=()=>generate(true);
$('reset').onclick=()=>{
  setForm(初始[kind]);
  keep(创建样本(初始[kind].请求,初始[kind].编号));
  $('settings').close();
};
$('back').onclick=()=>move(-1);
$('next').onclick=()=>move(1);

// 比较用独立副本。点击应用时直接提交屏幕上这份结果。
function fillBooks(selected=0){
  const s=current();
  fill('book',books.map((a,i)=>[i,a.名称+' · '+a.大境界+a.品质+'品 · '+a.类型]),selected);
  for(const [i,opt] of [...$('book').options].entries()) {
    opt.disabled=境界项.find(([n,name])=>Number.isInteger(n)&&name.startsWith(books[i].大境界))[0]>s.L;
    if(opt.disabled) opt.textContent+='（越阶）';
  }
  if($('book').selectedOptions[0]?.disabled) $('book').value=[...$('book').options].find(x=>!x.disabled).value;
}
function launch(mode,slot,unlock=false){
  const s=current(), u=s.单位;
  dialogMode=mode;
  editSeed=random();
  draft=null;
  msg('changeError');
  const readonly=mode==='history';
  $('apply').hidden=readonly;
  text('cancel',readonly?'关闭':'取消');
  text('editTitle',s.名称+' · '+(readonly?'变化对比':mode==='slot'?'替换技能':s.兽?'进化试算':'改装试算'));
  $('changes').replaceChildren();
  if(readonly) {
    $('compare').innerHTML=对比(history().items[history().pos-1],s);
  } else if(mode==='grow') {
    $('changes').innerHTML=`<div class="pair">
      <label>目标境界<select id="toL"></select></label><label>目标品质<select id="toQ"></select></label>
      <label>五行<select id="toElement"></select></label><label>体型<select id="toSize"></select></label>
      <label>新原型<select id="toOrigin"></select></label><label>新名称<input id="toName" placeholder="保留原名" maxlength="40"></label>
      </div><label id="toCustomLabel" hidden>自定义原型<input id="toCustom" maxlength="40"></label>`;
    const lv=range(s.兽,s.L);
    fill('toL',lv,unlock?s.L:(lv[1]?.[0]??s.L));
    fill('toQ',grades(s.Q),unlock?3:lv.length===1?Math.min(4,s.Q+1):s.Q);
    for(const [id,k,val] of [['toElement','五行',u.成长.五行],['toSize','体型',u.体型]])
      fill(id,[['','保持'+val],...字段[k].enum.filter(x=>x!==val)]);
    origins('toOrigin',s.类别,null,'保留原型');
    preview();
  } else {
    $('changes').innerHTML=`<div class="pair"><label>替换槽位<select id="slot"></select></label>
      <label>方式<select id="method">${s.兽?'<option value="learn">学习已有功法</option>':''}<option value="change">按关键词改造</option></select></label></div>
      <div id="bookSection"><label>原书<select id="book"></select></label><button type="button" id="loadBook">${icon('scroll')}导入功法</button></div>
      <label id="changeKeysBox">新技能关键词<input id="changeKeys" value="${s.L===0?'迷惑':'治疗'}" placeholder="如 灼烧、范围"></label>
      <p class="hint" id="explain"></p>`;
    fill('slot',s.技能.map(({术},i)=>[i+1,(i+1)+' · '+术.名称]),slot);
    fillBooks();
    $('loadBook').onclick=()=>$('bookFile').click();
    preview();
  }
  $('edit').showModal();
  $('edit').querySelector('.scroll').scrollTop=0;
}
function preview() {
  if(dialogMode==='history') return;
  draft=null;
  $('compare').innerHTML='';
  $('apply').disabled=true;
  msg('changeError');
  const s=current(),req={};
  let book;
  try{
    if(dialogMode==='grow'){
      for(const [k,id] of [['L','toL'],['Q','toQ']]) if(+$(id).value!==s[k]) req[k]=+$(id).value;
      $('toCustomLabel').hidden=$('toOrigin').value!=='*';
      for(const [k,id] of [['体型','toSize'],['五行','toElement'],['原型',$('toCustomLabel').hidden?'toOrigin':'toCustom'],['名称','toName']]) {
        const v=$(id).value.trim();
        if(v) req[k]=v;
      }
      if(!$('toCustomLabel').hidden&&!req.原型)throw Error('请填写新原型');
      if(!Object.keys(req).length)throw Error('选择一项变化即可查看对比');
    } else {
      const learn=$('method').value==='learn';
      $('bookSection').hidden=!learn;
      $('changeKeysBox').hidden=learn;
      text('explain',learn?'可导入「功法生成预览」导出的 JSON。技能强度按灵兽的境界与品质计算，后续随灵兽成长。':'只替换选中的技能槽，其余技能与当前境界保持不变。');
      const item={槽位:+$('slot').value};
      if(learn) {
        if(!$('book').value) throw Error('请选择要学习的功法');
        book=books[+$('book').value];
      }
      else {
        item.关键词=词组($('changeKeys').value);
        if(!item.关键词.length)throw Error('请填写技能关键词');
      }
      req.技能改造=[item];
    }
    const proposed=试改(s,req,editSeed,book);
    $('compare').innerHTML=对比(s,proposed);
    if(proposed.未匹配.length)msg('changeError','未匹配的关键词　'+proposed.未匹配.join('、'));
    draft=proposed;
    $('apply').disabled=false;
  }catch(e){msg('changeError',e.message)}
}
$('changes').oninput=preview;
$('changes').onsubmit=e=>{e.preventDefault()};
$('apply').onclick=()=>{if(draft){keep(draft);$('edit').close();toast('已应用变化，可返回上一步')}};
$('diff').onclick=()=>launch('history');
$('evolve').onclick=()=>launch('grow');
$('body').onclick=e=>{
  const b=e.target.closest('button');
  if(b?.id==='unlock')launch('grow',0,true);
  else if(b?.dataset.slot)launch('slot',+b.dataset.slot);
};
function fileHandler(id,fn,fail) {
  $(id).onchange=async e=>{
    const file=e.target.files?.[0]; e.target.value='';
    if(!file)return;
    try{fn(await file.text())}catch(err){fail('载入失败 · '+err.message)}
  };
}
function bookError(message) {
  $('book').value='';
  preview();
  msg('changeError',message);
}
fileHandler('bookFile',raw=>{
  books.push(读取功法(raw));
  fillBooks(books.length-1);
  if(+$('book').value!==books.length-1) return bookError('导入的功法高于当前境界。可先突破，或选择其他功法。');
  preview();
},bookError);
fileHandler('file',raw=>{
  const s=复现(raw);
  swap(s.类别);keep(s);move(0);toast('已复现样本');
},toast);
$('load').onclick=()=>$('file').click();
$('save').onclick=()=>{
  const s=current(), link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(导出样本(s),null,2)],{type:'application/json'}));
  link.download=(s.名称+'-'+s.记录.抽样编号).replace(/[\\/:*?"<>|]/g,'_')+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
};
let transformed;
$('transform').onclick=()=>{
  try {
    transformed=试化形(current());
    fill('source',['化形人物','传承功法','化形前']);
    showJSON();$('data').showModal();
  }catch(e){toast(e.message)}
};
function showJSON(){
  const s=current();
  const parts={'完整样本':导出样本(s),'生成入参':s.记录.生成入参,'最近修改':s.记录.操作.at(-1)?.请求,'单位变量':s.单位,'当前技能':Object.fromEntries(s.技能.map(x=>[x.id,x.术]))};
  if(transformed)Object.assign(parts,{化形人物:transformed.人物,传承功法:transformed.功法库,化形前:s.单位});
  text('json',JSON.stringify(parts[$('source').value],null,2));
  $('json').scrollTop=0;
}
$('show').onclick=()=>{
  fill('source',['完整样本','生成入参',...(current().记录.操作.length?['最近修改']:[]),'单位变量','当前技能']);
  showJSON();$('data').showModal();
};
$('source').onchange=showJSON;
$('copy').onclick=async()=>{
  try {await navigator.clipboard.writeText($('json').textContent);btn('copy','copy','已复制')}
  catch{
    const range=document.createRange();range.selectNodeContents($('json'));const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
    text('copy',document.execCommand('copy')?'已复制':'已选中，请手动复制');
  }
  setTimeout(()=>btn('copy','copy','复制 JSON'),1500);
};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
for(const d of document.querySelectorAll('dialog')) d.onclick=e=>{
  const r=d.getBoundingClientRect();
  if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
};
swap('灵兽');
