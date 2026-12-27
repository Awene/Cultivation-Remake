import { 素材类别 } from '../material-names.mjs';
import { 执行背包 } from '../tools.mjs';
import { 估值 } from '../../economy/value.mjs';
const $=id=>document.getElementById(id),who='沈青舟',friend='陆青';
const actor=()=>({修炼进度:{大境界:'筑基'},持有:{物品:{},装备:{}},战斗配装:{装备栏:{}}});
let save={人物:{[who]:actor(),[friend]:{...actor(),人物ID:'lu',npc信息:{}}},物品库:{}};
const samples=[
 ['青玉芝',{form:'素材',name:'青玉芝',element:'木'}],['回血丹',{form:'丹药',keywords:['回血']}],
 ['离霜剑',{form:'装备',subtype:'刀剑',shape:'长剑',name:'离霜剑',keywords:['冻结']}],
 ['赤饮剑',{form:'装备',subtype:'刀剑',shape:'长剑',name:'赤饮剑',keywords:['吸血']}],
 ['筑基丹',{form:'筑基丹'}],['旧信',{form:'杂物',name:'旧信',description:'封口仍有一道朱砂印。'}],
 ...素材类别.map(materialKind=>['自动拟名 · '+materialKind,{form:'素材',materialKind}])
];
$('sample').replaceChildren(...samples.map(([k],i)=>new Option(k,i)));
const query=()=>执行背包(save,who,'inspect_inventory',{});
let step=1,selected,goods;
function run(name,args){
  const request={step,...args},trace={name,request};
  try{
    const r=执行背包(save,who,name,request,['lu']);
    save=r.save;step++;
    trace.result=r.背包;
    $('status').className='';$('status').textContent=r.背包.摘要;
    if(name==='generate_item'){
      const x=r.背包.明细[0];
      if(!args.origin) goods=x.物品ID;
      else selected={id:x.装备ID??x.物品ID,owner:who};
    }
  }catch(e){$('status').className='bad';$('status').textContent=trace.error=e.message}
  $('trace').textContent=JSON.stringify(trace,null,2);
  draw();
}
const batch=(...actions)=>run('manage_inventory',{actions});
function gen(i,n,origin){
  const spec=samples[i][1];
  run('generate_item',{...(!['杂物','筑基丹'].includes(spec.form)&&{realm:'筑基',quality:'玄'}),...spec,...(origin&&{origin,quantity:n})});
}
function draw(){
  $('award').disabled=!goods;
  const all=[];
  for(const owner of [who,friend]){
    let offset=0;
    do{
      const r=执行背包(save,owner,'inspect_inventory',{offset});
      all.push(...r.列表.map(x=>({...x,owner})));
      offset=r.下一页;
    }while(offset);
  }
  const cur=all.find(x=>x.id===selected?.id&&x.owner===selected?.owner)??all[0];
  selected=cur;
  for(const [id,owner] of [['player',who],['npc',friend]]){
    const area=$(id);area.replaceChildren();
    for(const x of all.filter(x=>x.owner===owner)){
      const b=document.createElement('button'),info=document.createElement('span');
      b.textContent=x.名称+(x.数量>1?' ×'+x.数量:'');
      info.textContent=x.槽位??(x.大境界?x.大境界+x.品质+'品':x.类型);
      b.append(info);b.className=x===cur?'active':'';
      b.onclick=()=>{selected=x;$('amount').value=1;draw()};area.append(b);
    }
    if(!area.children.length) area.textContent='暂无物品';
  }
  $('actions').replaceChildren();
  if(!cur){$('selected').textContent='请先获得物品';return}
  const {kind,id,owner,完整度}=cur,gear=kind==='装备',mine=owner===who;
  const x=save.物品库[cur.物品ID??id];
  $('amount').disabled=gear;$('slot').disabled=!gear;
  const price=x.类型==='杂物'?'未定价':估值(x,{完整度}).单价+' 灵石';
  $('selected').textContent=[owner+' · '+cur.名称+' · '+price,id,x.描述].join('\n');
  const ops=!mine?['收取']:cur.槽位?['卸下']:gear?['穿戴','交给','拆解','丢弃']:['交给','丢弃'];
  for(const op of ops){
    const b=document.createElement('button');b.textContent=op;
    b.onclick=()=>batch({op,kind,id,...(!gear&&{quantity:+$('amount').value}),...(op==='穿戴'&&{slot:$('slot').value}),...(['交给','收取'].includes(op)&&{npcName:friend})});
    $('actions').append(b);
  }
}
$('sample').onchange=()=>{
  goods=undefined;$('award').disabled=true;
  $('count').disabled=samples[$('sample').value][1].form==='装备';
  $('count').value=1;
};
$('register').onclick=()=>gen(+$('sample').value);
$('find').onclick=()=>gen(+$('sample').value,+$('count').value,'探索');
$('award').onclick=()=>batch({op:'获得',origin:'任务奖励',id:goods,quantity:+$('count').value});
for(const id of ['combo','fail']) $(id).onclick=()=>{
  const old=save.人物[who].战斗配装.装备栏.武器一;
  const next=query().列表.find(x=>x.kind==='装备'&&!x.槽位);
  if(!old||!next){$('status').textContent='需要武器一已装备，并且行囊中另有一把剑。';return}
  batch({op:'卸下',id:old},{op:'交给',kind:'装备',id:old,npcName:friend},{op:'穿戴',id:next.id,slot:id==='fail'?'饰品一':'武器一'});
};
gen(0,5,'采集');gen(2,1,'探索');gen(3,1,'探索');
batch({op:'穿戴',id:selected.id,slot:'武器一'});
