import { 判定,场景表,规则,技艺表,来源表,难度表 } from '../check.mjs';
import { 五维 } from '../../growth/scales.mjs';
import { 大境界 } from '../../balance/prices.mjs';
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
    '<div id="'+i+'skill">'+技艺表.map(k=>field(i+k,k+' · 永久熟练度',0)).join('')+'</div>'+
    '<div class="fields">'+来源表.map(k=>field(i+k,k+'分值','')).join('')+'</div>'+
    field(i+'time','状态剩余秒数',7200)+'<small>同源多项用逗号分隔，例如 2, 3, -1</small></div>';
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
  const time=num('time');
  if(!Number.isSafeInteger(time)||time<0) throw Error('状态时间须为非负整数');
  const 辅助={};
  for(const k of 来源表){
    辅助[k]=$(i+k).value.split(/[,，、\s]+/).filter(Boolean).map(v=>({场景:q.scene,分值:Number(v),剩余秒数:time}));
  }
  return {修炼进度,属性:Object.fromEntries(五维.map(k=>[k,num(k)])),技艺:{战斗类:技艺?{[技艺]:num(技艺)}:{}},辅助};
}
const signed=n=>n>=0?'+'+n:String(n);
function detail(x){
  return (x.技艺?'技艺':'境界')+' '+x.基础+'　'+(x.辅助?'属性':'难度')+' '+signed(x.修正)+
    (x.辅助?来源表.map(k=>'　'+k+' '+signed(x.辅助[k])).join(''):'')+'　＝ '+x.合计;
}
function update(){
  const out=$('result');
  try{
    const q=query(),对抗=规则(q).对抗;
    $('mode').disabled=!对抗;
    if(!对抗) $('mode').value='静态挑战';
    const dynamic=$('mode').value==='动态对抗';
    $('level').hidden=dynamic;
    const r=判定(q,read('a',q),read('d',dynamic?{...q,scene:对抗}:null));
    $('ascore').textContent=detail(r.主动方);
    $('dscore').textContent=detail(r.目标);
    const g=r.成长;
    out.className=r.差值<0?'bad':'';
    out.innerHTML='<div class="score"><strong>'+r.结果+'</strong><span>主动方 '+r.主动方.合计+'　 /　目标 '+r.目标.合计+'　 ·　差值 '+signed(r.差值)+'</span></div><p>'+
      (g?r.胜者+' · '+g.技艺+' +'+g.实得+'　'+g.原值+' → '+g.新值+'　理论 +'+g.理论+'　实践上限 '+g.上限+(g.实得<g.理论?'（已达上限）':''):
      r.胜者==='无'?'挑战失败，未获得熟练度。':r.胜者+'胜出，纯属性判定无技艺成长。')+'</p>';
  }catch(e){
    $('ascore').textContent=$('dscore').textContent='';
    out.className='bad';out.textContent=e.message;
  }
}
const cases=[
  ['隐身潜入','隐匿',{a机敏:14,a功法:'2,3',a装备:1,a状态:3,drealm:'金丹'}],
  ['破阵临界','破解阵法',{a阵法:1995,difficulty:'困难'}],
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
