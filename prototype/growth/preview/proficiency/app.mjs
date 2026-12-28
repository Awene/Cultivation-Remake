import { 大境界 } from '../../../balance/prices.mjs';
import { 难度表 } from '../../../noncombat/check.mjs';
import { 技艺基数, 技艺换算, 技艺参考 } from '../../scales.mjs';
import { 成长途径, 战斗份额, 典籍倍率, 技艺成长 } from '../../proficiency.mjs';

const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:4});
const pct=n=>fmt(100*n)+'%';
const label=n=>n>0&&n<.0001?n.toExponential(2):fmt(n);
const levels=大境界.flatMap((name,i)=>i?['前期','中期','后期'].map((s,k)=>[name+s,i+k/5]):[[name,0]]);
const options=(id,values)=>values.forEach(x=>$(id).add(new Option(x)));
options('person',levels.map(x=>x[0]));
options('source',['与人物同阶',...levels.map(x=>x[0])]);
options('route',Object.keys(成长途径));
options('grade',Object.keys(典籍倍率));
options('difficulty',Object.keys(难度表));
let remainder=0,last;

function button(id,title,click){
  const el=document.createElement('button');
  el.textContent=title;
  el.onclick=click;
  $(id).append(el);
}
const personL=()=>levels[$('person').selectedIndex][1];
for(const [名,比例] of Object.entries({未学:0,...技艺参考})){
  button('tiers',名,()=>{
    $('start').value=Math.round(技艺基数(personL())*比例);
    remainder=0;
    update();
  });
}

function routeFields(){
  const k=$('route').value,rule=成长途径[k];
  $('reading').hidden=k!=='典籍参悟';
  if($('reading').hidden && !$('wisdom').value.match(/^\d+$/)) $('wisdom').value=10;
  if($('reading').hidden && (!$('integrity').checkValidity() || !$('integrity').value)) $('integrity').value=100;
  $('practice').hidden=k!=='非战斗实践';
  $('fight').hidden=k!=='战斗实践';
  $('factor').disabled=k==='战斗实践';
  if($('factor').disabled) $('factor').value=1;
  $('rateBox').hidden=!rule.范围||k==='战斗实践';
  if(!$('rateBox').hidden){
    const [min,max]=rule.范围;
    $('rateLabel').textContent='本次系数（'+pct(min)+' ～ '+pct(max)+'）';
    $('rate').value=rule.系数*100;
    $('rate').min=min*100;
    $('rate').max=max*100;
  }
  $('unit').textContent=k==='典籍参悟'?'读成册数':k==='战斗实践'?'战斗场数':k==='生产实践'?'制成件数':k==='首次研发'?'新研发次数':'有效次数';
}

function preset(values){
  for(const [k,v] of Object.entries({person:'筑基前期',source:'与人物同阶',start:0,route:'典籍参悟',
    uses:2,allUses:2,grade:'凡',integrity:100,wisdom:10,difficulty:'寻常',outcome:'成功',count:5,factor:1,...values})) $(k).value=v;
  remainder=0;
  routeFields();
  update();
}
button('examples','五卷入专精',()=>preset({}));
button('examples','实践五百次',()=>preset({route:'非战斗实践',count:500}));
button('examples','高阶读旧书',()=>preset({person:'元婴前期',source:'筑基前期',count:10}));
button('examples','八次交手',()=>preset({route:'战斗实践',allUses:8,uses:6,count:1}));
button('examples','大师再练',()=>preset({route:'战斗实践',start:8000,count:50}));

function request(途径){
  const 人物L=personL(),来源L=levels[$('source').selectedIndex-1]?.[1]??人物L;
  const q={人物L,来源L,途径,原值:$('start').valueAsNumber,余量:remainder,倍率:$('factor').valueAsNumber};
  if(['典籍参悟','生产实践','首次研发'].includes(途径)) q.来源L=Math.floor(来源L);
  if(途径==='典籍参悟'){
    q.完整度=$('integrity').valueAsNumber;
    q.品质=$('grade').value;
    q.悟性=$('wisdom').valueAsNumber;
  }
  if(途径==='非战斗实践') q.倍率*=难度表[$('difficulty').value][1]*($('outcome').value==='大成功'?2:1);
  if(途径==='战斗实践' && 途径===$('route').value){
    const share=战斗份额($('allUses').valueAsNumber,$('uses').valueAsNumber);
    q.系数=share.系数;
    q.倍率*=share.倍率;
  }else if(途径===$('route').value && 成长途径[途径].范围) q.系数=$('rate').valueAsNumber/100;
  return q;
}

// 各途径独立从相同的永久值和余量开始。重复实践每次都用新值再算。
function run(q,count){
  const 目标=Math.round(技艺基数(q.人物L)*技艺参考.专精);
  const points=[q.原值];
  let at=q.原值>=目标?0:null,first,end;
  for(let i=1;i<=5000;i++){
    const g=技艺成长(q);
    first??=g;
    if(i<=count){end=g;points.push(g.新值);}
    if(at===null&&g.新值>=目标) at=i;
    if(i>=count&&at!==null) break;
    q={...q,原值:g.新值,余量:g.余量};
  }
  return {points,first,end,at};
}
const times=(n,k)=>n===0?'已达专精':(n===null?'超过 5,000':fmt(n))+(k==='战斗实践'?' 场':' 次');

function plot(points,base){
  const n=points.length-1,start=points[0],end=points[n];
  const delta=Math.max(1,end-start);
  const x=i=>90+510*i/n,y=t=>174-148*(t-start)/delta;
  const skip=Math.ceil(n/300);
  const path=points.map((v,i)=>i%skip&&i!==n?'':(i?'L':'M')+x(i)+' '+y(v)).join('');
  let svg='<defs><linearGradient id="tint" x2="0" y2="1"><stop stop-color="#489376" stop-opacity=".33"/><stop offset="1" stop-color="#489376" stop-opacity=".025"/></linearGradient></defs>';
  for(const f of [0,.5,1]){
    const t=start+delta*f;
    svg+='<path stroke="#dfe4d8" d="M90 '+y(t)+'H600"/><text x="82" y="'+(y(t)+5)+'" text-anchor="end">'+label(t)+'</text>';
  }
  svg+='<path fill="url(#tint)" d="'+path+'V174H90Z"/><path stroke="#17644d" stroke-width="3" fill="none" d="'+path+'"/>';
  const mark=Math.round(base*技艺参考.专精);
  if(mark>start&&mark<=end) svg+='<path d="M90 '+y(mark)+'H600" stroke="#af6529" stroke-dasharray="6 4"/><text x="94" y="'+(y(mark)-7)+'" fill="#995120">专精</text>';
  svg+='<circle cx="600" cy="'+y(end)+'" r="5" fill="#17644d"/>';
  for(const i of new Set([0,Math.floor(n/2),n])) svg+='<text x="'+x(i)+'" y="203" text-anchor="'+(i===n?'end':'middle')+'">'+i+($('route').value==='战斗实践'?' 场':' 次')+'</text>';
  $('plot').innerHTML=svg;
}

function render(){
  const count=$('count').valueAsNumber;
  if(!Number.isInteger(count)||count<1||count>5000) throw Error('请填 1 至 5,000 次。');
  const route=$('route').value,q=request(route),base=技艺基数(q.人物L);
  const {points,first,end,at}=run(q,count);
  const 生产提示=route==='生产实践'?'每件成品计一次，改铸多道工序合计一次。':route==='首次研发'?'只看新研发奖励，首件另有生产实践。正式工具取 3%。':'';
  $('hint').textContent=(生产提示||(route==='典籍参悟'?'按不同典籍逐册递减并取整。原碑与拓本只计一次。':route==='战斗实践'?'每场合计 '+pct(q.系数)+'，本门占 '+$('uses').value+' / '+$('allUses').value+'。每轮每门最多记一次。':'固定来源与结果，逐次计算递减。'))+
    ' 起始余量 '+label(remainder)+'，手动改熟练度可清零。';
  $('caption').textContent=$('person').value+'　/　'+route+'　·　累计熟练度';
  $('total').textContent=fmt(end.新值);
  $('gain').textContent='+'+fmt(end.新值-q.原值)+'　·　本境 '+pct(end.新值/base);
  $('metrics').innerHTML=[['首次收益',label(first.本次)],['末次收益',label(end.本次)],['剩余小数',label(end.余量)]]
    .map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
  $('goal').textContent='练至专精 · '+times(at,route);
  plot(points,base);
  $('formula').textContent='有效基数 '+fmt(first.有效基数)+'，'+(route==='典籍参悟'?
    '按典籍境界递减，所得比例从 '+pct(first.效率)+' 变为 '+pct(end.效率)+'，每册单独取整。':
    '单次基础收益 '+label(first.理论)+'，实践效率从 '+pct(first.效率)+' 变为 '+pct(end.效率)+'。不足 1 点的部分留到下次。')+
    (route==='非战斗实践'?'此处固定成败档位。破阵等具体场景会随熟练度重新判定。':'');
  $('legend').textContent='均从 '+fmt(q.原值)+' 点起算。典籍按'+$('grade').value+'品、完整度 '+$('integrity').value+'%、悟性 '+$('wisdom').value+'，战斗按'+(route==='战斗实践'?'当前分配':'每场单门两次')+'，非战斗按'+$('difficulty').value+$('outcome').value+'。';
  $('routes').innerHTML=Object.keys(成长途径).map(k=>{
    const row=k===route?{first,at}:run(request(k),1);
    return '<tr class="'+(k===route?'active':'')+'"><td>'+k+'</td><td>'+label(row.first.本次)+'</td><td>'+times(row.at,k)+'</td></tr>';
  }).join('');
  $('fixed').textContent='固定 '+fmt(end.新值)+' 点，比较当前及后续阶段，不再修习。';
  $('levels').innerHTML=levels.filter(([,l])=>l>=q.人物L&&(l<=Math.floor(q.人物L)+1||Number.isInteger(l))).slice(0,6).map(([name,l])=>{
    const r=技艺换算(l,end.新值);
    return '<tr class="'+(l===q.人物L?'active':'')+'"><td>'+name+'</td><td>'+pct(end.新值/技艺基数(l))+'</td><td>'+r.判定分+
      ' (+'+(r.判定分-技艺换算(l,0).判定分)+')</td><td>'+fmt(r.威力加值)+'</td></tr>';
  }).join('');
  last=end;
}
function update(){
  try{render();$('error').hidden=true;}
  catch(e){$('error').textContent=e.message;$('error').hidden=false;}
  $('results').hidden=$('comparisons').hidden=$('carry').disabled=!$('error').hidden;
}
$('carry').onclick=()=>{
  $('start').value=last.新值;
  remainder=last.余量;
  update();
};
$('controls').addEventListener('input',e=>{
  if(e.target.id==='route') routeFields();
  if(e.target.id==='start') remainder=0;
  update();
});
preset({});
