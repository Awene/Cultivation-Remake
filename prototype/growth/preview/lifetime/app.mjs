import { 寿元试算, 分配方式 } from '../../lifetime.mjs';
import { 灵根倍率 } from '../../cultivation.mjs';
import { 技艺参考 } from '../../scales.mjs';

const $=id=>document.getElementById(id);
const f=x=>x.toLocaleString('zh-CN',{maximumFractionDigits:2});
const pct=x=>f(100*x)+'%';
const text=(id,v)=>$(id).textContent=v;
for(const k of Object.keys(灵根倍率)) $('root').add(new Option(k));
for(const k of Object.keys(分配方式)) $('split').add(new Option(k));
const labels=['尚无','一门','两门','三门及以上'],colors=['#99aaa5','#80d4ae','#f2ce84','#d38e78'];
const read=id=>$(id).valueAsNumber;
const threshold=技艺参考.专精;
function render(){
  for(const k of ['sit','share','books','cost']) text(k+'Value',read(k)+(k==='books'?' 册':'%'));
  const q={灵根:$('root').value,环境:$('air').value,打坐:read('sit')/100,技艺:read('share')/100,
    分配:$('split').value,新书:read('books'),专精占比:read('cost')/100};
  const [a,b]=分配方式[q.分配];
  text('weights',q.分配.includes('均分')?'每门分配 '+pct(a)+'。':'主修 '+pct(a)+'，次修 '+pct(b)+'，其余十门平分 '+pct(1-a-b)+'。');
  const r=寿元试算(q),s=r.阶段.at(-1);
  text('rate',pct(r.占比[1]+r.占比[2]));
  text('end',f(s.年龄)+' 岁 · '+s.大境界+s.小境界+(s.寿尽?'寿尽':'修满'));
  $('bar').innerHTML=r.占比.map((v,i)=>'<span style="background:'+colors[i]+';width:'+100*v+'%"></span>').join('');
  $('legend').innerHTML=r.占比.map((v,i)=>'<span><i style="background:'+colors[i]+'"></i>'+labels[i]+' '+pct(v)+'</span>').join('');
  $('budget').innerHTML=[['打坐',r.打坐年],['习艺',r.自练年+r.读书年],['其他',r.其他年]].map(([k,n])=>
    '<div>'+k+'<i><b style="width:'+100*n/r.历年+'%"></b></i><span>'+f(n)+' 年</span></div>').join('');
  text('budgetNote','入道后共 '+f(r.历年)+' 年。习艺中自练 '+f(r.自练年)+' 年，读书 '+f(365*r.读书年)+' 日。');
  $('price').innerHTML=r.阶段.filter(t=>t.小境界==='前期').map(t=>
    '<tr><td>'+t.大境界+'前期</td><td>'+f(t.专精年)+' 年</td><td>'+f(t.首日)+'</td><td>'+f(t.K*threshold)+'</td></tr>').join('');
  const skill=(t,i)=>'<td class="'+(t.熟练度[i]+1e-7>=t.K*threshold?'met':'')+'">'+pct(t.熟练度[i]/t.K)+'</td>';
  $('ledger').innerHTML=r.阶段.map(t=>'<tr><td>'+t.大境界+t.小境界+'</td><td>'+f(t.年龄)+' / '+f(t.寿命)+'</td>'+
    [t.历年,t.打坐年,t.自练年+t.读书年,t.其他年].map(x=>'<td>'+f(x)+'</td>').join('')+
    skill(t,0)+skill(t,1)+'<td>'+t.专精数+'</td></tr>').join('');
}
function preset(q){
  for(const [k,v] of Object.entries({root:'三灵根',air:'供需相等',sit:40,share:10,split:'主次分明',books:2,cost:8,...q})) $(k).value=v;
  render();
}
for(const [k,q] of Object.entries({基准:{},无书自练:{books:0},凡界常地:{air:'凡界'},苦修赶境:{sit:65,share:5},两门并重:{split:'两门并重'},博而不专:{split:'十二门均分',books:0}})){
  const el=document.createElement('button');el.textContent=k;el.onclick=()=>preset(q);$('examples').append(el);
}
$('controls').oninput=render;
preset({});
