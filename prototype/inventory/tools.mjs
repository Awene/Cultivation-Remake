import { 装备入库 } from './stock.mjs';
import { 装备类型, 穿戴部位, 读取装备, 读取物品, 物品定义 } from '../combat/items.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import { 成品精华 } from '../crafting/production.mjs';
import { 估值 } from '../economy/value.mjs';
import { 生成字段, 生成定义, 登记物品, 品质表, 文字, 选项 } from './generate.mjs';

const 槽位=[...穿戴部位,'武器一','武器二','饰品一','饰品二'];
const 步={type:'integer',minimum:1};
const 数量={...步,maximum:9999};
const 来源=选项(['采集','探索','任务奖励','战利品','剧情发放']);
const 动作={
  type:'object',additionalProperties:false,required:['op','id'],properties:{
    op:选项(['获得','交给','收取','穿戴','卸下','丢弃','拆解']),
    id:{...文字,description:'获得填已登记物品ID，其他操作按持有表填物品ID或装备实例ID。'},
    kind:选项(['物品','装备']),quantity:数量,slot:选项(槽位),npcName:文字,origin:来源,
  }
};
export function 工具(name,description,properties,required){
  return {type:'function',function:{name,description,parameters:{type:'object',additionalProperties:false,properties,required}}};
}
export const 背包工具集=[
  工具('inspect_inventory','查询玩家背包和装备栏，可用 search 按名称或ID筛选。核对在场NPC明确交出的物品时必须给 npcName 与准确名称或ID。每页20项。',{npcName:文字,search:文字,kind:动作.properties.kind,offset:{type:'integer',minimum:0}},[]),
  工具('generate_item','登记新物品，默认不交付。确有外部获得时填 origin 可同时入包。素材、装备和消耗品需 realm、quality，杂物需 name，筑基丹仅用固定 form。已登记物品直接用 manage_inventory。',{step:步,...生成字段,origin:来源,quantity:数量},['step','form']),
  工具('manage_inventory','依序处理一批战外变动。获得只用于已确认的外部来源，须填 origin。交给/收取须填 npcName。交接和丢弃须填 kind。穿戴填 slot，按实例卸下。装备一次一件，先卸下再转出或拆解。不得代替购买、使用、生产、战斗结算。',{step:步,actions:{type:'array',minItems:1,maxItems:20,items:动作}},['step','actions']),
];
export const 背包行动=背包工具集.slice(1).map(t=>t.function.name);
export function 检查(v,d,k){
  if(d.type==='object'){
    if(!v||typeof v!=='object'||Array.isArray(v)) throw Error(k+'应为对象');
    for(const f of d.required) if(!Object.hasOwn(v,f)) throw Error('缺少 '+f);
    for(const [f,x] of Object.entries(v)){
      if(!Object.hasOwn(d.properties,f)) throw Error('不接受参数 '+f);
      检查(x,d.properties[f],f);
    }
  }else if(d.type==='array'){
    if(!Array.isArray(v)||v.length<d.minItems||v.length>d.maxItems) throw Error('无效列表 '+k);
    for(const x of v) 检查(x,d.items,k);
  }else if(d.type==='integer'?(!Number.isSafeInteger(v)||v<d.minimum||v>(d.maximum??Number.MAX_SAFE_INTEGER)):
    d.enum?!d.enum.includes(v):typeof v!=='string'||!v||v.trim()!==v||v.length>d.maxLength)
    throw Error('无效参数 '+k);
}
const 自有=(o,k)=>Object.hasOwn(o??{},k)?o[k]:undefined;
const 槽中=x=>typeof x==='string'?x:x?.装备ID??x?.名称;
const 已穿=(p,id)=>Object.entries(p.战斗配装?.装备栏??{}).find(([,v])=>槽中(v)===id)?.[0];
export function 同行(save,姓名,在场){
  const p=自有(save.人物,姓名);
  if(!p?.npc信息||!在场.includes(p.人物ID)) throw Error('仅可与在场 NPC 交接');
  return p;
}
function 查包(save,p,a){
  if(a.npcName&&!a.search) throw Error('NPC 仅可按准确名称或 ID 核对交接物');
  const h=p.持有,offset=a.offset??0,列表=[];
  for(const kind of a.kind?[a.kind]:['物品','装备']){
    for(const [id,v] of Object.entries(h[kind]??{})){
      const gear=kind==='装备';
      if(gear&&(v.来源??'正式')!=='正式') continue;
      const def=gear?save.物品库[v.物品ID]:save.物品库[id];
      const match=s=>a.npcName?s===a.search:s?.includes(a.search);
      if(a.search&&!match(id)&&!match(def?.名称)) continue;
      const x=gear?读取装备(v,save.物品库):读取物品(h.物品,id,save.物品库);
      const item={kind,id,名称:x.名称,类型:x.类型,数量:gear?1:x.数量,大境界:x.大境界,品质:x.品质};
      if(gear) Object.assign(item,{物品ID:v.物品ID,完整度:v.完整度,槽位:已穿(p,id),绑定:!!v.本源ID});
      if(a.search) item.详情=def;
      列表.push(item);
    }
  }
  return {总项数:列表.length,列表:列表.slice(offset,offset+20),...(列表.length>offset+20&&{下一页:offset+20}),
    ...(!a.npcName&&{灵石:h.灵石,装备栏:p.战斗配装?.装备栏??{}})};
}
function 增减(h,id,n){
  const x=自有(h.物品,id)??0;
  if(!Number.isSafeInteger(x)||x+n<0||!Number.isSafeInteger(x+n)) throw Error('库存不足或数量越界 '+id);
  if(x+n===0) delete h.物品[id];
  else Object.defineProperty(h.物品,id,{value:x+n,writable:true,enumerable:true,configurable:true});
}
export function 获得(save,p,id,n,来源){
  if(!来源) throw Error('获得须说明外部来源');
  const x=物品定义(save.物品库,id);
  const h=p.持有;
  if(装备类型.includes(x.类型)){
    if(n!==1) throw Error('装备一次领取一件');
    const [key]=装备入库(save,h,id);
    return {摘要:来源+'获得「'+x.名称+'」',装备ID:key,物品ID:id};
  }
  增减(h,id,n);
  return {摘要:来源+'获得「'+x.名称+'」×'+n,物品ID:id,剩余:h.物品[id]};
}

function 拆解(save,p,id,x){
  const h=p.持有;
  if(Object.values(save.配方库??{}).some(r=>r.来源==='特殊'&&r.产物ID===h.装备[id].物品ID)||x.价值!=null)
    throw Error('特殊配方或作者定价装备不能自动拆解');
  const L=大境界.indexOf(x.大境界),Q=品质表.indexOf(x.品质);
  const 比例=[...'木火土金水'].map(k=>x.五行精华?.[k]??0);
  if(L<0||Q<0||!比例.some(Boolean)) throw Error('装备缺少有效品阶或精华');
  const 物品ID=登记物品(save,{名称:'回炉精粹',描述:'从旧装备中提取的五行精粹。',类型:'素材',
    大境界:x.大境界,品质:x.品质,五行精华:成品精华([{比例,权重:1}],精华总量(L,Q))});
  增减(h,物品ID,1);
  delete h.装备[id];
  return {摘要:'拆解「'+x.名称+'」，回收'+x.大境界+x.品质+'品回炉精粹一份',装备ID:id,物品ID};
}
export function 操作(save,player,a,在场){
  const {op,id,npcName,quantity:n=1,slot,origin}=a;
  const 交接=op==='交给'||op==='收取',穿脱=op==='穿戴'||op==='卸下';
  if(交接!==!!npcName||!!origin!==(op==='获得')||!!slot!==(op==='穿戴')) throw Error('请核对操作、交接对象、获得来源与槽位');
  if(op==='获得'){
    if(a.kind) throw Error('获得按物品定义自动识别类别');
    // 外部奖励仅引用生成器或预设的货样，不能凭 NPC 的实例编号复制装备。
    if(!/^(物品|制造|特殊|典籍|药材)\//.test(id)) throw Error('外部获得须引用已登记的货样，NPC 持物请用收取');
    return 获得(save,player,id,n,origin);
  }
  const gear=穿脱||op==='拆解'||a.kind==='装备';
  if(gear&&(n!==1||a.kind==='物品')||(!穿脱&&op!=='拆解'&&!a.kind)) throw Error('装备按实例操作，交接和丢弃需明确 kind');
  const npc=交接?同行(save,npcName,在场):null;
  const from=op==='收取'?npc:player,to=op==='交给'?npc:player;
  const h=from.持有,目标=to.持有;
  const 动词=op==='收取'?'从'+npcName+'收取':op==='交给'?'交给'+npcName:op;
  if(!gear){
    const x=读取物品(h.物品,id,save.物品库);
    if(!x||x.数量<n) throw Error('物品未持有或数量不足 '+id);
    const 占用=Object.values(h.装备??{}).filter(v=>v.来源==='素材'&&v.素材ID===id).length;
    if(x.数量-n<占用) throw Error('素材正在作为装备使用');
    增减(h,id,-n);
    if(交接) 增减(目标,id,n);
    // 返还、借用或寄存可能共用原随身物品 ID。来源混合时，离场险情不得扣这一叠。
    if(op==='交给' && [to.人物ID,npcName].some(k=>k && id===k+'/随身1')){
      const guarded=to.npc信息.外来随身品??=[];
      if(!guarded.includes(id)) guarded.push(id);
    }
    return {摘要:动词+'「'+x.名称+'」×'+n,物品ID:id,转出后:h.物品[id]??0,...(交接&&{转入后:目标.物品[id]})};
  }
  const v=自有(h.装备,id);
  if(!v||!v.物品ID||(v.来源??'正式')!=='正式') throw Error('未持有该正式装备实例 '+id);
  const x=读取装备(v,save.物品库),旧槽=已穿(from,id);
  if(穿脱){
    const 配装=from.战斗配装??={},栏=配装.装备栏??={};
    if(op==='卸下'){
      if(!旧槽) throw Error('该装备未穿戴');
      delete 栏[旧槽];
      return {摘要:'从'+旧槽+'卸下「'+x.名称+'」',装备ID:id};
    }
    if(旧槽) throw Error('该件已在'+旧槽+'，换槽请先卸下');
    const 旧件=槽中(栏[slot]);
    栏[slot]=id;
    const 结果=读取配装(h.装备,配装,h.物品,save.物品库,from.修炼进度.大境界);
    if(!结果.已装备.has(id)) throw Error('不能穿戴越阶装备');
    return {摘要:slot+'穿戴「'+x.名称+'」'+(旧件?'，原装备留在背包':''),装备ID:id,卸下ID:旧件};
  }
  if(旧槽||v.本源ID) throw Error('请先卸下装备并解除器灵绑定');
  if(op==='拆解') return 拆解(save,from,id,x);
  if(交接){
    const 库=目标.装备??={};
    if(Object.hasOwn(库,id)) throw Error('接收方已有相同实例编号');
    Object.defineProperty(库,id,{value:v,writable:true,enumerable:true,configurable:true});
  }
  delete h.装备[id];
  return {摘要:动词+'「'+x.名称+'」',装备ID:id,完整度:v.完整度};
}

export function 执行背包(input,who,name,args,在场=[]){
  const schema=背包工具集.find(t=>t.function.name===name)?.function.parameters;
  if(!schema) throw Error('未知背包工具');
  检查(args,schema,name);
  if(name==='inspect_inventory') return structuredClone(查包(input,args.npcName?同行(input,args.npcName,在场):input.人物[who],args));
  if(input.战况) throw Error('战斗中请用战斗指令处理物品');
  const save=structuredClone(input),p=save.人物[who];
  const 明细=[];
  if(name==='generate_item'){
    if(args.quantity&&!args.origin) throw Error('仅入包时指定数量');
    const id=生成定义(save,args),x=save.物品库[id];
    const 结果=args.origin?获得(save,p,id,args.quantity??1,args.origin):{物品ID:id,摘要:'登记「'+x.名称+'」，未交付'};
    明细.push({...结果,定义:x,...(x.类型!=='杂物'&&{单价:估值(x).单价})});
  }else{
    for(const [i,a] of args.actions.entries()){
      try{明细.push(操作(save,p,a,在场))}
      catch(e){throw Error('第'+(i+1)+'项失败，整批未执行。'+e.message)}
    }
  }
  return {save,elapsedSeconds:0,变化:{},背包:{摘要:明细.map(r=>r.摘要).join('；'),明细}};
}
