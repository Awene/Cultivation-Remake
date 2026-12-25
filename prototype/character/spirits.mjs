import { 读取装备, 装备类型 } from '../combat/items.mjs';
import { 读取配装 } from '../combat/equipment.mjs';

const 文本={type:'string',minLength:1};
const 字段={器灵:文本,操作:{type:'string',enum:['绑定','离体','归器']},持有者:文本,装备ID:文本};
export const 器灵工具定义={type:'function',function:{
  name:'set_artifact_spirit',description:'物化生灵绑定正式装备时指定持有者和装备ID。离体时收起本体，归器时归还实例。',
  parameters:{type:'object',properties:字段,required:['器灵','操作'],additionalProperties:false},
}};

const ref=x=>typeof x==='string'?x:x?.装备ID??x?.名称;
function 配装列表(save,持有者) {
  return [save.人物[持有者].战斗配装,save.战况?.参战?.[持有者]].filter(x=>x?.装备栏);
}
function 查找本源(save,key) {
  const list=[];
  for(const [持有者,p] of Object.entries(save.人物)) {
    for(const [装备ID,item] of Object.entries(p.持有?.装备??{}))
      if(item.本源ID===key)list.push({持有者,装备ID,装备:item});
  }
  return list;
}

// 身份绑定在实例上。离体期间，唯一的实例随器灵保管，不进入任何人的持有表或装备候选。
export function 调整器灵(请求,{存档}={}) {
  const {器灵,操作}=请求??{};
  if(!存档 || !器灵 || !字段.操作.enum.includes(操作) || Object.keys(请求).some(k=>
    !Object.hasOwn(字段,k) || typeof 请求[k]!=='string' || !请求[k].trim()))throw Error('器灵参数无效');
  const spirit=Object.hasOwn(存档.人物??{},器灵) && 存档.人物[器灵];
  if(spirit?.种族!=='物化生灵')throw Error('请指定物化生灵人物');
  if(操作==='绑定') {
    const {持有者,装备ID}=请求;
    const bag=存档.人物[持有者]?.持有?.装备;
    if(!持有者 || !装备ID || !Object.hasOwn(bag??{},装备ID))throw Error('请指定持有者和实际装备ID');
    const item=bag[装备ID],key='器灵/'+器灵;
    if(spirit.本源ID || spirit.离体本源 || item.本源ID || 查找本源(存档,key).length)throw Error('器灵或装备已有绑定');
    if((item.来源??'正式')!=='正式' || !装备类型.includes(读取装备(item,存档.物品库).类型))throw Error('器灵只能绑定正式装备');
    item.本源ID=spirit.本源ID=key;
    return {器灵,持有者,装备ID,操作};
  }
  if(!spirit.本源ID)throw Error('器灵尚未绑定本体');
  const list=查找本源(存档,spirit.本源ID);
  if(操作==='离体'){
    if(spirit.离体本源)throw Error('器灵已经离体');
    if(list.length!==1)throw Error('无法唯一定位本体');
    const record=list[0],{持有者,装备ID,装备}=record;
    if(装备.完整度===0)throw Error('本体已损坏');
    for(const config of 配装列表(存档,持有者)){
      for(const [slot,value] of Object.entries(config.装备栏))if(ref(value)===装备ID){
        record.槽位=slot;
        record.设置=value;
        delete config.装备栏[slot];
      }
    }
    delete 存档.人物[持有者].持有.装备[装备ID];
    spirit.离体本源=record;
    return {器灵,操作,持有者,装备ID};
  }
  const record=spirit.离体本源;
  if(!record || record.装备.本源ID!==spirit.本源ID || list.length)throw Error('离体记录与本源不符');
  const {持有者,装备ID,装备,槽位,设置}=record;
  const owner=存档.人物[持有者],bag=owner?.持有?.装备;
  if(!bag)throw Error('本体原持有者不存在');
  // 战斗期间原 ID 可能被转入的同名装备占用。保留两件，绑定仍以本源 ID 为准。
  let id=装备ID;
  for(let i=2;Object.hasOwn(bag,id);i++)id=装备ID+'_'+i;
  const configs=配装列表(存档,持有者);
  let restore=!!槽位 && configs.length>0 && configs.every(x=>x.装备栏[槽位]==null);
  const slot=typeof 设置==='string'?id:{...设置,[设置?.装备ID?'装备ID':'名称']:id};
  if(restore) {
    const check=读取配装({[id]:装备},{装备栏:{[槽位]:slot}},owner.持有.物品,存档.物品库,owner.修炼进度?.大境界);
    restore=!check.越阶槽.length;
  }
  bag[id]=装备;
  if(restore)for(const config of configs)config.装备栏[槽位]=structuredClone(slot);
  delete spirit.离体本源;
  return {器灵,操作,持有者,装备ID:id,已归位:restore};
}
