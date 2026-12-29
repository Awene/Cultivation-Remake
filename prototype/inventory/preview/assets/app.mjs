import { 执行资产,展示索引 } from '../../assets.mjs';
import { 展示卡,绑定展示 } from '../../panels.mjs';
const $=id=>document.getElementById(id),who='沈青舟';
const saves=[{人物:{[who]:{持有:{灵石:3500,物品:{},装备:{}}}},物品库:{}}];
const panels=[];
function show(id,scene,items){
  const {展示}=执行资产(saves[0],who,'show_items',{step:1,scene,items},{panels,前缀:'展'+id,在场:[]});
  panels.push(展示);
  $(id).innerHTML=展示卡(展示,def=>RemakeIcons.icon(def,{size:30}));
  绑定展示($(id),[展示],()=>$('draft'));
}
show('cards','青溪坊 · 柜上所见',[
  {form:'装备',realm:'筑基',quality:'玄',name:'寒渊剑',subtype:'刀剑',shape:'长剑',element:'水',keywords:['冻结'],quote:3200},
  {form:'丹药',realm:'筑基',quality:'黄',keywords:['回血'],quantity:5,quote:55},
  {form:'筑基丹',quote:230},
]);
show('wild','石阶旁',[{form:'素材',name:'青玉芝',element:'木',realm:'筑基',quality:'玄',intent:'拾取'}]);
function draw(msg,bad=false){
  const s=saves.at(-1),h=s.人物[who].持有;
  $('floor').textContent='第 '+saves.length+' 楼 · 资产';
  $('funds').textContent=h.灵石+' 灵石';
  $('bag').textContent=[...Object.entries(h.物品).map(([id,n])=>s.物品库[id].名称+' ×'+n),
    ...Object.values(h.装备).map(v=>s.物品库[v.物品ID].名称+'（完整度 '+v.完整度+'）')].join('　')||'行囊空空';
  $('stock').textContent=展示索引(s,panels).map(x=>x.名称+' ×'+x.剩余).join('　')||'已取完';
  $('back').disabled=saves.length===1;
  if(msg) $('status').textContent=msg;
  $('status').className=bad?'bad':'';
}
$('clear').onclick=()=>{$('draft').value='';$('price').value=''};
$('back').onclick=()=>{if(saves.length>1)saves.pop();$('trace').textContent='';draw('已退回上一楼。')};
$('send').onclick=()=>{
  const refs=Array.from($('draft').value.matchAll(/【展示 ([^】]+)】/g),m=>m[1]);
  const r=panels.flatMap(p=>p.data.条目).find(x=>x.ref===refs[0]);
  if(refs.length!==1||!r) return draw('请保留一条有效的样例意向。',true);
  const amount=$('price').value===''?r.报价??0:+$('price').value;
  if(!Number.isSafeInteger(amount)||amount<0) return draw('请填写非负整数。',true);
  const args={step:1,reason:r.意图+r.定义.名称,currency:-amount,items:[{action:'获得',ref:r.ref}]};
  $('trace').textContent=JSON.stringify({name:'change_assets',args},null,2);
  try{
    const out=执行资产(saves.at(-1),who,'change_assets',args,{panels,在场:[]});
    saves.push(out.save);$('clear').click();draw(out.背包.摘要);
  }catch(e){draw(e.message,true)}
};
draw();