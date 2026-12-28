import { 生成定义, 生成字段, 登记物品, 文字, 选项 } from './generate.mjs';
import { 工具, 检查, 同行, 操作, 获得 } from './tools.mjs';
import { 装备类型, 物品定义, 读取装备, 读取物品 } from '../combat/items.mjs';
import { 估值 } from '../economy/value.mjs';
import { 筑基丹ID } from '../consumables/foundation.mjs';
import { 搜刮遗留 } from './loot.mjs';

const step={type:'integer',minimum:1},quantity={...step,maximum:9999};
const 数组=(properties,required=[])=>({type:'array',minItems:1,maxItems:12,items:{
  type:'object',additionalProperties:false,properties,required
}});
const kind=选项(['物品','装备']);
export const 资产工具集=[
  工具('show_items','展示一批物品。每项选生成参数、已登记货样 id、在场 NPC 私物 npcName+kind+id 或旧 ref 之一。quote 为剧情单件报价，可省略。默认仅存楼层快照，明确预订或寄存才用保留，原 ref 配临时可解除保留。',{
    step,scene:文字,items:数组({...生成字段,id:文字,kind,npcName:文字,ref:文字,quantity,
      quote:{type:'integer',minimum:0},intent:选项(['购买','拾取','询问']),storage:选项(['临时','保留'])})
  },['step','scene','items']),
  工具('change_assets','一次结算玩家净变动。currency 是有符号灵石总额，收入正、支出负，纯灵石可省略 items。外部获得用 ref，失去用 kind+id。正式 NPC 交易须填 npcName 并从双方真实持有转移。只按已成立的剧情结算。',{
    step,reason:文字,currency:{type:'integer',minimum:-Number.MAX_SAFE_INTEGER},npcName:文字,
    items:数组({action:选项(['获得','失去']),ref:文字,kind,id:文字,quantity},['action'])
  },['step','reason']),
  工具('collect_loot','玩家发来【搜刮 …】标记且现场允许取走时使用一次。只填 step，程序从本次玩家输入核对战后清单、原主与数量。不可另外生成或转账。',{step},['step']),
];
export const 资产行动=资产工具集.map(t=>t.function.name);
const 同定义=(a,b)=>{
  const key=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  return key(a)===key(b);
};
const own=(o,k)=>Object.hasOwn(o??{},k)?o[k]:undefined;

// 当前候选楼层只传入最近的展示快照。原快照不扣量，核销记录跟随新楼的 MVU。
export function 可用展示(save,panels){
  const out=new Map();
  for(const panel of panels){
    if(panel?.type!=='items') continue;
    for(const item of panel.data.条目) out.set(item.ref,item);
  }
  for(const item of Object.values(save.保留展示??{})) out.set(item.ref,item);
  const result=new Map();
  for(const [ref,row] of out){
    const 剩余=row.数量-(own(save.展示已取,ref)??0);
    if(剩余>0) result.set(ref,{...row,剩余});
  }
  return result;
}
export function 展示索引(save,panels){
  return [...可用展示(save,panels).values()].map(x=>({
    ref:x.ref,场景:x.场景,名称:x.定义.名称,境界:x.定义.大境界,品质:x.定义.品质,剩余:x.剩余,
    报价:x.报价,参考价:x.参考价,持有者:x.持有者,持有ID:x.持有ID,类别:x.类别
  }));
}
function 引用(save,panels,ref,n){
  const row=可用展示(save,panels).get(ref);
  if(!row||row.剩余<n) throw Error('展示已失效、已取完或数量不足，请核对当前候选与引用');
  return row;
}

function 展示一项(save,a,scene,ref,panels,在场,临时){
  const {id,kind,npcName,quantity=1,quote,intent,storage}=a;
  const 参数=Object.keys(生成字段).filter(k=>Object.hasOwn(a,k));
  if(a.ref){
    if(Object.keys(a).some(k=>!['ref','storage','quote','intent'].includes(k))) throw Error('再次展示只传原 ref 和展示选项');
    const {剩余,保留,...old}=引用(save,panels,a.ref,1);
    if(old.持有者) throw Error('NPC 私物须按当前持有重新展示');
    return {...old,场景:scene,报价:quote??old.报价,意图:intent??old.意图};
  }
  if(id&&参数.length||!id&&!a.form||!!npcName!==!!kind||npcName&&!id)
    throw Error('展示须选一组生成参数、货样 ID 或真实 NPC 持有项');
  let x,完整度,物品ID;
  if(npcName){
    const h=同行(save,npcName,在场).持有;
    if(kind==='装备'){
      const v=own(h.装备,id);
      if(!v||(v.来源??'正式')!=='正式') throw Error('没有该正式装备');
      x=物品定义(save.物品库,v.物品ID);
      完整度=读取装备(v,save.物品库).完整度;
    }else{
      const v=读取物品(h.物品,id,save.物品库);
      if(!v||v.数量<quantity) throw Error('NPC 库存不足');
      x=物品定义(save.物品库,id);
    }
  }else if(id){
    if(!/^(物品|制造|特殊|典籍|药材)\//.test(id)) throw Error('请使用货样 ID，NPC 私物须核对持有');
    x=物品定义(save.物品库,id);
    物品ID=id;
  }else{
    const key=生成定义(临时,a);
    x=临时.物品库[key];
    if(key===筑基丹ID){物品ID=key;x=own(save.物品库,key)??x}
  }
  if(装备类型.includes(x.类型)&&quantity!==1) throw Error('每件装备单独展示');
  if(npcName&&storage==='保留') throw Error('NPC 私物由当前库存管理');
  return {ref,场景:scene,定义:structuredClone(x),数量:quantity,报价:quote,意图:intent??(quote!=null?'购买':'询问'),
    参考价:x.类型==='杂物'&&x.价值==null?undefined:估值(x,{完整度}).单价,完整度,物品ID,
    ...(npcName&&{持有者:npcName,持有ID:id,类别:kind})};
}

function 灵石(h,n){
  const old=h.灵石??0;
  if(!Number.isSafeInteger(old)||!Number.isSafeInteger(old+n)||old+n<0) throw Error('灵石不足或余额越界');
  h.灵石=old+n;
}

function 交割(save,p,a,npcName,panels,在场){
  const {action,ref,kind,id,quantity:n=1}=a;
  if(ref){
    if(action!=='获得'||id||kind) throw Error('展示引用仅用于获得，不可另填 ID');
    const row=引用(save,panels,ref,n);
    if(row.持有者!==npcName) throw Error('展示持有者与交易方不符');
    let result;
    if(npcName){
      const h=同行(save,npcName,在场).持有;
      const def=row.类别==='装备'?own(h.装备,row.持有ID)?.物品ID:row.持有ID;
      if(!同定义(own(save.物品库,def),row.定义)||
        row.类别==='装备'&&h.装备[row.持有ID]?.完整度!==row.完整度) throw Error('NPC 持有物已变动，请重新展示');
      result=操作(save,p,{op:'收取',kind:row.类别,id:row.持有ID,npcName,quantity:n},在场);
    }else{
      let key=row.物品ID;
      if(!key) key=登记物品(save,structuredClone(row.定义));
      else if(!Object.hasOwn(save.物品库,key)&&key===筑基丹ID) save.物品库[key]=structuredClone(row.定义);
      else if(!同定义(own(save.物品库,key),row.定义)) throw Error('货样定义已改变，须重新展示');
      result=获得(save,p,key,n,'交割');
    }
    const 已取=save.展示已取??={};
    已取[ref]=(已取[ref]??0)+n;
    if(n===row.剩余&&save.保留展示) delete save.保留展示[ref];
    return {...result,ref,剩余展示:row.剩余-n};
  }
  if(!kind||!id) throw Error('实际库存操作须提供 kind 和 id');
  if(!npcName&&action==='获得') throw Error('外部获得须引用展示条目');
  const op=npcName?(action==='获得'?'收取':'交给'):'丢弃';
  const r=操作(save,p,{op,kind,id,quantity:n,npcName},在场);
  if(!npcName) r.摘要=r.摘要.replace(/^丢弃/,'移出');
  return r;
}

export function 执行资产(input,who,name,args,{panels,在场,前缀,玩家输入}){
  const schema=资产工具集.find(t=>t.function.name===name).function.parameters;
  检查(args,schema,name);
  if(name==='collect_loot') return 搜刮遗留(input,who,panels,玩家输入);
  const save=structuredClone(input),p=save.人物[who];
  if(input.战况) throw Error('战斗中不能操作场外资产');
  const out={save,elapsedSeconds:0,变化:{}};
  if(name==='show_items'){
    const 临时={物品库:{}};
    const 条目=args.items.map((a,i)=>{
      const row=展示一项(save,a,args.scene,前缀+'-'+(i+1),panels,在场,临时);
      if(a.storage==='临时'&&save.保留展示) delete save.保留展示[row.ref];
      if(a.storage==='保留'||own(save.保留展示,row.ref)) (save.保留展示??={})[row.ref]=structuredClone(row);
      return row;
    });
    if(new Set(条目.map(x=>x.ref)).size!==条目.length) throw Error('同一展示引用不可重复');
    const data={标题:args.scene,条目:条目.map(row=>({...row,保留:!!own(save.保留展示,row.ref),剩余:row.数量-(save.展示已取?.[row.ref]??0)}))};
    out.展示={type:'items',data};
    const 说明=data.条目.map(x=>[x.持有者,'「'+x.定义.名称+'」×'+x.剩余,
      x.定义.大境界&&x.定义.大境界+x.定义.品质+'品',x.报价!=null?'单件报价 '+x.报价+' 灵石':'',
      x.保留?'保留此物':''].filter(Boolean).join('，'));
    out.背包={摘要:args.scene+'展示'+说明.join('、')+'。本次展示未交付。',明细:data.条目};
    return out;
  }
  const {currency=0,npcName,items=[],reason}=args;
  if(!currency&&!items.length) throw Error('没有资产变动');
  const npc=npcName?同行(save,npcName,在场):null;
  const 明细=items.map(a=>交割(save,p,a,npcName,panels,在场));
  if(currency){
    灵石(p.持有,currency);
    if(npc) 灵石(npc.持有,-currency);
  }
  if(currency) 明细.push({摘要:(npcName?('与'+npcName+'结算，'):'')+'灵石 '+(currency>0?'+':'')+currency+'，余额 '+p.持有.灵石});
  out.背包={摘要:reason+'，'+明细.map(x=>x.摘要).join('，'),明细,灵石变化:currency,余额:p.持有.灵石};
  return out;
}
