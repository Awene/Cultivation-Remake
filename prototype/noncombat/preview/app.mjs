import { 判定,场景表,规则,技艺表,来源表,难度表 } from '../check.mjs';
import { 五维 } from '../../growth/scales.mjs';
import { 大境界 } from '../../balance/prices.mjs';
import { 对照,参考档,试填 } from './analysis.mjs';
const $=id=>document.getElementById(id);
const options=xs=>xs.map(x=>'<option>'+x+'</option>').join('');
const field=(id,label,items)=>'<label>'+label+(Array.isArray(items)?'<select id="'+id+'">'+options(items)+'</select>':'<input id="'+id+'" '+(typeof items==='number'?'type="number" min="0" value="'+items+'"':'placeholder="0"')+'>')+'</label>';
for(const g of new Set(Object.values(场景表).map(x=>x.分类))){
  $('scene').innerHTML+='<optgroup label="'+g+'">'+options(Object.keys(场景表).filter(k=>场景表[k].分类===g))+'</optgroup>';
}
$('scene').innerHTML+=options(['属性判定','技艺判定']);
$('difficulty').innerHTML=options(Object.keys(难度表));
function panel(i){
  $(i).innerHTML='<h2 id="'+i+'title"></h2><p id="'+i+'rule"></p><output id="'+i+'score"></output>'+
    '<div class="fields">'+field(i+'realm','境界',大境界)+field(i+'stage','阶段',['前期','中期','后期'])+'</div>'+
    '<div id="'+i+'person"><div class="fields stats">'+五维.map(k=>field(i+k,k,10)).join('')+'</div>'+
    '<div id="'+i+'skill">'+技艺表.map(k=>field(i+k,k+' · 永久熟练度',0)).join('')+'<div id="'+i+'tiers" class="tiers"></div></div>'+
    '<div id="'+i+'assist"><div class="fields">'+来源表.map(k=>field(i+k,k+'分值','')).join('')+'</div>'+
    field(i+'time','状态剩余秒数',7200)+'<small id="'+i+'hint"></small></div></div>';
}
function query(){
  const scene=$('scene').value;
  const type=scene==='属性判定'?'attribute':scene==='技艺判定'?'skill':'';
  $('extra').hidden=!type;
  if($('key').dataset.type!==type){
    $('key').dataset.type=type;
    $('key').innerHTML=options(type==='attribute'?五维:技艺表);
  }
  return type?{scene,[type]:$('key').value}:{scene};
}
function read(i,q){
  const 大=$(i+'realm').value;
  $(i+'stage').parentElement.hidden=大==='凡人';
  const 修炼进度={大境界:大,小境界:$(i+'stage').value};
  $(i+'person').hidden=!q;
  $(i+'title').textContent=i==='a'?'主动方':q?'防守方':'静态目标';
  if(!q){
    $(i+'rule').textContent='按目标境界和所选难度计算';
    return {修炼进度,难度:$('difficulty').value};
  }
  const {属性,技艺}=规则(q);
  $(i+'rule').textContent=q.scene+' · '+(属性.length===2?属性[0]+' 70% ＋ '+属性[1]+' 30%':属性[0])+(技艺?' ＋ '+技艺:'');
  for(const k of 五维) $(i+k).parentElement.classList.toggle('used',属性.includes(k));
  for(const k of 技艺表) $(i+k).parentElement.hidden=k!==技艺;
  const num=k=>$(i+k).valueAsNumber;
  const fixed=Object.hasOwn(场景表,q.scene);
  $(i+'assist').hidden=!fixed;
  $(i+'hint').textContent=q.scene+'判定 · 同源多项用逗号分隔，例如 1, 2';
  const time=fixed?num('time'):0;
  if(!Number.isSafeInteger(time)||time<0) throw Error('状态时间须为非负整数');
  const 辅助={};
  if(fixed) for(const k of 来源表){
    辅助[k]=$(i+k).value.split(/[,，、\s]+/).filter(Boolean).map(v=>{
      if(!(k==='状态'?/^[+-]?[12]$/:/^\+?[12]$/).test(v) && v!=='0') throw Error(k+'分值应为 1 或 2，只有状态可填负值。清空或填 0 表示无加成。');
      return {场景:q.scene,分值:Number(v),剩余秒数:time};
    });
  }
  const p={修炼进度,属性:Object.fromEntries(五维.map(k=>[k,num(k)])),辅助};
  return 技艺?试填(p,技艺,num(技艺)):p;
}
const signed=n=>n>=0?'+'+n:String(n);
function detail(x){
  return (x.技艺?'技艺':'境界')+' '+x.基础+'　'+(x.辅助?'属性':'难度')+' '+signed(x.修正)+
    (x.辅助?来源表.map(k=>'　'+k+' '+signed(x.辅助[k])).join(''):'')+'　＝ '+x.合计;
}
const fmt=n=>n.toLocaleString('zh-CN');
function fillButton(i,技艺,n,label,难度){
  const b=document.createElement('button');
  b.textContent=label;
  b.onclick=()=>{
    if(难度) $('difficulty').value=难度;
    $(i+技艺).value=n;
    update();
  };
  return b;
}
function tiers(i,x){
  const box=$(i+'tiers');
  box.replaceChildren();
  if(!x.技艺) return;
  const entries=Object.entries(参考档(x.L)).sort((a,b)=>a[1]-b[1]);
  for(const [label,n] of entries){
    const b=fillButton(i,x.技艺,n,label+' '+fmt(n));
    b.setAttribute('aria-pressed',String(n===x.永久));
    box.append(b);
  }
}
function compare(q,a,d){
  const rows=对照(q,a,d);
  $('bench').hidden=!rows.length;
  $('rows').replaceChildren();
  if(!rows.length) return;
  const notes=[];
  for(const x of rows){
    const i=x.方==='主动方'?'a':'d';
    const tr=$('rows').insertRow();
    const active=x.难度?x.难度===d.难度:x.获胜;
    tr.classList.toggle('selected',active);
    tr.insertCell().textContent=x.难度||x.方+' · '+x.技艺;
    for(const [label,n] of [['胜出',x.胜出],['大胜',x.大胜]]){
      const cell=tr.insertCell();
      if(n===null){cell.textContent='不可达';continue;}
      const b=fillButton(i,x.技艺,n,fmt(n),x.难度);
      b.title='代入'+x.技艺+'熟练度 '+fmt(n);
      b.setAttribute('aria-label',(x.难度||x.方)+label+'，'+b.title);
      cell.append(b);
    }
    tr.insertCell().textContent=signed(x.实得);
    tr.insertCell().textContent=x.次数===null?'当前无法胜出':x.次数===0?'已达专精':x.次数>5000?'超过 5,000 次':fmt(x.次数)+' 次';
    if(x.难度&&!active) continue;
    const prefix=(x.难度?'':x.方)+x.技艺+' '+fmt(x.永久);
    notes.push(prefix+' · '+(x.获胜?'已胜出':x.胜出===null?'无法靠熟练度胜出':
      '还差 '+fmt(x.胜出-x.永久)+' 点胜出'));
  }
  $('insight').textContent=notes.join('　/　');
}
function update(){
  const out=$('result');
  try{
    const q=query(),对抗=规则(q).对抗;
    $('mode').disabled=!对抗;
    if(!对抗) $('mode').value='静态挑战';
    const dynamic=$('mode').value==='动态对抗';
    $('level').hidden=dynamic;
    const a=read('a',q),d=read('d',dynamic?{...q,scene:对抗}:null);
    const r=判定(q,a,d);
    tiers('a',r.主动方);tiers('d',r.目标);
    compare(q,a,d);
    $('ascore').textContent=detail(r.主动方);
    $('dscore').textContent=detail(r.目标);
    const g=r.成长;
    out.className=r.差值<0?'bad':'';
    out.innerHTML='<div class="score"><strong>'+r.结果+'</strong><span>主动方 '+r.主动方.合计+'　 /　目标 '+r.目标.合计+'　 ·　差值 '+signed(r.差值)+'</span></div><p>'+
      (g?r.胜者+' · '+g.技艺+' +'+g.实得+'　'+g.原值+' → '+g.新值+'　实践效率 '+(100*g.效率).toFixed(2)+'%　余量 '+Number(g.余量.toPrecision(5)):
      r.胜者==='无'?'挑战失败，未获得熟练度。':r.胜者+'胜出，纯属性判定无技艺成长。')+'</p>';
  }catch(e){
    $('bench').hidden=true;
    $('ascore').textContent=$('dscore').textContent='';
    out.className='bad';out.textContent=e.message;
  }
}
const cases=[
  ['从零破阵','破解阵法',{}],
  ['借器破阵','破解阵法',{difficulty:'困难',a功法:1,a装备:'1,2',a状态:-1,atime:30}],
  ['极难门槛','破解阵法',{a阵法:2000,difficulty:'极难'}],
  ['隐身潜入','隐匿',{a机敏:14,a功法:2,a装备:1,a状态:2,drealm:'金丹',d装备:1}],
  ['大师实践','破解阵法',{a阵法:8000,difficulty:'困难'}],
  ['守方识破','幻术迷惑',{a幻术:10,d神识:1500,d神魂:17}],
  ['凡人盗取','盗取',{arealm:'凡人',drealm:'炼气',a机敏:15,d神魂:8,a装备:2,a状态:2}]
];
function preset([,scene,values]){
  panel('a');panel('d');
  for(const [k,v] of Object.entries({scene,arealm:'筑基',drealm:'筑基',mode:'动态对抗',difficulty:'寻常',...values})) $(k).value=v;
  update();
}
for(const c of cases){
  const b=document.createElement('button');b.textContent=c[0];b.onclick=()=>preset(c);$('cases').append(b);
}
document.addEventListener('input',update);
preset(cases[0]);
