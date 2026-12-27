import { 生成消耗品, 消耗品回执, 登记消耗品 } from '../generate.mjs';
import { 战斗词池, 形式表 } from '../catalog.mjs';
import { 修炼药类 } from '../pills.mjs';
import { 大境界, 品质系数 } from '../../balance/prices.mjs';
import { 五行表 } from '../../equipment/essence.mjs';
import { resolveRound } from '../../combat/round.mjs';

const $ = id=>document.getElementById(id);
const set = (id, v)=>$(id).textContent=v;
const opts = (id,values)=>values.forEach(x=>$(id).add(new Option(x||'自动',x)));
const fmt = n => n.toLocaleString('zh-CN',{maximumFractionDigits:3});
for (const id of ['user','level']) opts(id,大境界);
opts('quality',Object.keys(品质系数));
opts('form',['',...Object.keys(形式表)]);
opts('element',['',...五行表]);
opts('effect',['',...战斗词池.map(x=>x.名称),...修炼药类.map(x=>x.名称)]);
opts('price',['','无消耗','消耗灵气','消耗气血','燃寿']);
opts('side',['','自身中毒','自身流血','自身灼烧','自身蚀灵']);
$('side').options[0].text='无';
opts('target',['自己','队友','敌人','傀儡']);
opts('roll',['自然掷骰','攻 16 · 守 5','攻 1 · 守 18']);
const layouts=[
  ['越阶用符',3,1,'符箓','直接伤害','消耗灵气','','敌人',2],
  ['治疗队友',2,2,'丹药','恢复气血','无消耗','','队友',2],
  ['修为丹',2,2,'丹药','修为丹','无消耗','','自己',2],
  ['降谴丹',2,4,'丹药','降谴丹','无消耗','','自己',2],
  ['根骨洗髓',2,4,'丹药','根骨洗髓丹','无消耗','','自己',2],
  ['筑基丹',2,0,'丹药','筑基丹','无消耗','','自己',1],
  ['突破加成',2,3,'丹药','突破加成丹','无消耗','','自己',1],
  ['结丹辅助',3,4,'丹药','突破辅助丹','无消耗','','自己',2],
  ['反噬毒散',2,3,'毒物','中毒','无消耗','自身流血','敌人',2],
  ['燃寿缩地',3,2,'符箓','逃跑','燃寿','','自己',2],
  ['自用爆珠',1,2,'爆珠','直接伤害','无消耗','','自己',1],
  ['修复傀儡',2,1,'其他','修复结构','无消耗','','傀儡',2],
];
let current;
function draw() {
  const options={L:$('level').selectedIndex,Q:$('quality').selectedIndex};
  const free=['丹药','灵酒','毒物'].includes($('form').value);
  if(free) $('price').value='无消耗';
  $('price').disabled=free;
  $('high').disabled=!options.L||['无消耗','燃寿'].includes($('price').value);
  if($('high').disabled) $('high').checked=false;
  for(const [id,k] of Object.entries({form:'形式',element:'五行',title:'名称',desc:'描述'}))
    if($(id).value.trim()) options[k]=$(id).value.trim();
  options.关键词=[$('effect').value,$('price').value,$('high').checked?'高消耗':'',$('side').value].filter(Boolean);
  try {
    current=生成消耗品(options);
    $('result').hidden=$('arena').hidden=$('json').closest('details').hidden=false;
    set('error','');
    const {物品:x,五行,词条,预算:b}=current;
    set('name',x.名称);
    set('kind',[x.大境界,x.品质+'品',x.形式].join('　·　'));
    set('seal',五行);
    set('flavor',x.描述);
    set('main',词条[0]);
    set('debt',词条[1]??'');
    set('budget','费用　'+(x.消耗??'无')+'　 /　预算 '+fmt(b.总额)+'　 /　倍率 ×'+b.倍率+'　 /　返还 '+fmt(b.返还));
    const max=Math.max(...Object.values(x.五行精华));
    $('essence').replaceChildren(...Object.entries(x.五行精华).map(([k,v],i)=>{
      const box=document.createElement('div'),bar=document.createElement('i');
      box.textContent=k+' '+fmt(v);
      bar.style.background=['#b18735','#4a8663','#337295','#b55439','#997460'][i];
      bar.style.width=(v/max*100)+'%';
      box.append(bar);return box;
    }));
    set('json',JSON.stringify({入参:options,回执:消耗品回执(current),物品:x},null,2));
    trial();
  }catch(e){
    current=null;set('error',e.message);
    $('result').hidden=$('arena').hidden=$('json').closest('details').hidden=true;
  }
}
function trial() {
  if(!current)return;
  if(修炼药类.some(x=>x.名称===current.主效)) { $('arena').hidden=true; return; }
  const n=$('target').value, L=$('user').selectedIndex, B=10**L;
  const 场={类型:'死斗',人物:{},物品库:{},参战:{},功法库:{}};
  登记消耗品(场.物品库,'试用',current);
  for(const id of new Set(['自己','敌人',n])){
    const losses=id===n?Math.floor(B*0.6):0;
    const e=current.物品.效果;
    const statuses=[];
    if(id===n && e.驱散) statuses.push({名称:e.驱散.状态==='控制'?'沉默':'中毒',层数:2,效果:{},来源:'敌人'});
    场.参战[id]={阵营:id==='敌人'?'乙':'甲',装备栏:{}};
    场.人物[id]={
      修炼进度:{大境界:大境界[L],小境界:L?'前期':'凡人'},属性:{根骨:10,气感:10,机敏:10,神魂:10},
      寿元:{年龄:20,寿命:100},技艺:{战斗类:{咒法:B*40}},持有:{装备:{},物品:id==='自己'?{试用:1}:{},功法:[]},
      资源池:{气血损失:losses,灵气损失:id===n&&e.恢复灵气?B:0,战斗状态:statuses,常规状态:[]},
      ...(id==='傀儡' && {类别:'傀儡',结构上限:B*2,灵气容量:B*2,五行精华:{金:0,木:0,水:0,火:0,土:0}}),
    };
  }
  const r=resolveRound(场,{自己:{额外:{类型:'使用',物品:'试用',目标:n}}},
    {骰序:[[],[16,5],[1,18]][$('roll').selectedIndex],种子:Math.floor(Math.random()*2**32)});
  const lines=r.战报.filter(e=>e.事件!=='跳过').map(e=>e.文本);
  const before=r.轮前[n], after=r.轮后[n];
  const hp=n==='傀儡'?'结构':'气血';
  lines.push(n+'　'+hp+' '+fmt(before[hp])+' → '+fmt(after[hp])+'　灵气 '+fmt(before.灵气)+' → '+fmt(after.灵气));
  if(n!=='自己') lines.push('自己　灵气 '+fmt(r.轮前.自己.灵气)+' → '+fmt(r.轮后.自己.灵气));
  set('log',lines.join('\n'));
}
function load(i) {
  const [,l,q,f,e,c,s,n,u]=layouts[i];
  $('recipe').reset();
  $('level').selectedIndex=l;$('quality').selectedIndex=q;
  $('form').value=f;$('effect').value=e;$('price').value=c;$('side').value=s;
  $('target').value=n;$('user').selectedIndex=u;$('roll').selectedIndex=1;
  [...$('examples').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  draw();
}
layouts.forEach(([name],i)=>{
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>load(i);$('examples').append(b);
});
$('recipe').onsubmit=e=>{e.preventDefault();draw()};
$('recipe').onchange=e=>{
  if(e.target.id==='form')$('price').value='';
  for(const b of $('examples').children)b.setAttribute('aria-pressed','false');
  draw();
};
$('arena').onchange=trial;
$('try').onclick=trial;
load(0);
