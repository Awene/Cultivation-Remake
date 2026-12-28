import { 生产词条表, 生产词条池, 生产词条预算 } from '../../combat/items.mjs';
import { 分析生产, 生产计划, 生产成长说明, 生成生产工具 } from '../production.mjs';
import { 大境界, 品质系数 } from '../../balance/prices.mjs';
const $=id=>document.getElementById(id);
const 品质=Object.keys(品质系数), 环='木火土金水';
const select=(id,items)=>'<select aria-label="'+id+'" id="'+id+'">'+items.map(x=>'<option>'+x+'</option>').join('')+'</select>';
const row=(k,s)=>'<div class="row">'+k+s+'</div>';
const 伙伴=['工具','火焰','灵兽','傀儡'], 其他=['功法','阵法','设施'];
$('person').innerHTML=row('境界',select('人物',大境界)+'<input class="wide" id="熟练度" aria-label="炼丹熟练度" type="number" min="0" max="1000000000000">')+'<p>右侧为实际炼丹熟练度。</p>';
const 是工具=k=>k==='工具'||k==='火焰';
$('helpers').innerHTML=伙伴.map(k=>{
  const 品阶=select(k+'境',['无',...大境界])+select(k+'品',品质);
  const 分数='<output id="'+k+'分"></output>';
  if(!是工具(k)) return row(k,品阶+select(k+'词',['无',...生产词条池])+分数);
  return '<div class="implement">'+row(k==='工具'?'器具':k,品阶+分数)+
    '<div class="allocation" id="'+k+'配置">'+select(k+'词',生产词条池)+select(k+'副词',生产词条池)+
    '<output id="'+k+'点"></output></div></div>';
}).join('')+
其他.map(k=>row(k,'<input class="wide" aria-label="'+k+'" id="'+k+'" type="range" min="0" max="100"><output id="'+k+'分"></output>')).join('');
$('mats').innerHTML=[...环].map((_,i)=>row(i?'辅材 '+i:'主材',select('五行'+i,i?['无',...环]:[...环])+select('境界'+i,大境界)+select('品质'+i,品质))).join('');
function 效果行(k,强度=1){
  const [值,单位,说明]=生产词条表[k];
  const 数值=Number((值*强度*(单位==='%'?100:1)).toFixed(2));
  return '<div class="effect"><span>'+k+'</span><span>'+说明+'</span><strong>'+数值+单位+'</strong></div>';
}
$('catalog').innerHTML=生产词条池.map(k=>效果行(k)).join('');
function render(){
  const 辅助={},素材=[];
  for(const k of 伙伴){
    const x={生产特长:'炼丹',大境界:$(k+'境').value,品质:$(k+'品').value};
    if(是工具(k)) $(k+'配置').hidden=x.大境界==='无';
    if(x.大境界==='无') continue;
    const 第一=$(k+'词').value;
    if(!是工具(k)){
      辅助[k]={...x,生产词条:第一==='无'?undefined:第一};
      continue;
    }
    const 副=$(k+'副词'),双=生产词条预算(x.品质).条数===2;
    副.hidden=!双;
    for(const option of 副.options) option.disabled=option.value===第一;
    if(副.value===第一) 副.value=生产词条池.find(v=>v!==第一);
    辅助[k]=生成生产工具({...x,子类:k==='工具'?'器具':'火焰',名称:k,描述:'',
      生产词条:双?[第一,副.value]:[第一]});
  }
  for(const k of 其他) 辅助[k]=Number($(k).value)/100;
  for(let i=0;i<5;i++){
    const 行=$('五行'+i).value;
    if(行!=='无') 素材.push({物品ID:String(i),大境界:$('境界'+i).value,品质:$('品质'+i).value,
      五行精华:Object.fromEntries([...环].map(x=>[x,Number(x===行)]))});
  }
  const a=分析生产({人物L:$('人物').selectedIndex,熟练度:Math.min(1e12,Math.max(0,Math.floor(Number($('熟练度').value)))),技艺:'炼丹',辅助,素材});
  for(const [k,v] of Object.entries(a.助力.明细)) $(k+'分').textContent='+'+Number(v.toFixed(4));
  for(const [k,b] of Object.entries(a.助力.工具预算)){
    $(k+'点').textContent=b.总额+' 点 · '+b.条数+' 条，每条 '+b.每条+' × '+b.效率*100+'% = '+b.有效点+' 点';
  }
  const 参数={首次研发:$('首次研发').checked};
  for(const input of $('planInputs').querySelectorAll('input')){
    参数[input.id]=Math.min(+input.max,Math.max(+input.min,input.id==='余量'?+input.value:Math.floor(+input.value)));
  }
  const plan=生产计划(a,参数);
  const r=plan.研发;
  $('plan').innerHTML=[['实际产出',plan.成品数+' 颗'],['总炉数',plan.总炉数],['总耗时',plan.总分钟+' 分钟'],['技艺收益','+'+plan.技艺收益]].map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('');
  $('gain').textContent=plan.成品数?生产成长说明(plan.成长):'没有成品，技艺与余量保持不变。';
  $('batch').textContent='单炉 '+plan.单炉分钟+' 分钟 · '+(plan.复刻?.可复刻?'复刻容量 '+plan.单炉容量+' 颗 · 复刻表现 '+plan.复刻.表现:'未执行复刻')+'。杂质难度 '+a.杂质难度.toFixed(2)+'，共鸣加分 '+a.共鸣加分.toFixed(2)+'。';
  const stats=[['研发结果',r.成功?r.境界+' · '+r.品质+'品':'失败'],['炼制表现',r.表现],['辅助合计','+'+Number(a.助力.合计.toFixed(4))],['五行共鸣',a.共鸣.toFixed(3)]];
  $('stats').innerHTML=stats.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('');
  $('detail').textContent='炼制能力 '+a.能力.toFixed(2)+'　·　目标境界 '+大境界[a.L]+'　·　投入 '+素材.length+' 种';
  $('result').textContent=r.成功?'效果预算 '+r.效果预算.toLocaleString('zh-CN')+'　｜　修正 '+(r.额外百分比>0?'+':'')+r.额外百分比+'%　｜　'+(r.复刻.可复刻?'可复刻':'暂不可复刻'):'未成器，距离成功还差 '+(-r.表现)+' 分。';
  $('limits').textContent=r.成功?'工艺 '+r.工艺档*10+'%　材料 '+r.材料档*10+'%　主材上限 '+大境界[a.L]+品质[a.Q]+'品':'本次无产物。';
  $('effects').innerHTML=a.助力.生效.map(k=>效果行(k,a.助力.词条强度[k])).join('')||'无生效词条';
}
function sample(index){
  const j=index===5?0:index;
  $('首次研发').checked=true;
  for(const input of $('planInputs').querySelectorAll('input')) input.value=input.defaultValue;
  $('人物').value=['筑基','大乘','大乘','大乘','炼气'][j];
  $('熟练度').value=[8000,0,0,0,50][j];
  for(const k of 伙伴){$(k+'境').value=j===4?'无':'筑基';$(k+'品').value='天';$(k+'词').value=({工具:'精工',火焰:'提纯',灵兽:'调和',傀儡:'固本'})[k]}
  $('工具副词').value='固本';
  $('火焰副词').value='调和';
  for(const k of 其他) $(k).value=j===4?0:100;
  for(let i=0;i<5;i++){
    $('五行'+i).value=[环,'木','木土水火金',环,'木'][j][i]??'无';
    $('境界'+i).value=j===3?(i===1?'炼气':'化神'):'筑基';
    $('品质'+i).value=j===4?'凡':j===3&&i!==1?'地':'天';
  }
  if(index===5){
    $('工具词').value='增产'; $('工具副词').value='熟制';
    $('火焰词').value='熟练'; $('火焰副词').value='传承';
    $('灵兽词').value='精研'; $('傀儡词').value='化杂';
  }
  document.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===index));
  render();
}
['五行顺生','高阶单材','五行相克','主材封顶','越阶试炼','批量炼丹'].forEach((s,j)=>{
  const b=document.createElement('button');b.textContent=s;b.onclick=()=>sample(j);$('samples').append(b);
});
document.addEventListener('input',()=>{document.querySelector('button.active')?.classList.remove('active');render()});
sample(0);
