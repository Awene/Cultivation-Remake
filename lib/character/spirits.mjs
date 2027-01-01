import { 读取装备, 装备类型 } from '../combat/items.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 人物气血上限 } from '../combat/rules.mjs';
import { 展开集群, 汇总集群 } from '../combat/groups.mjs';

const 文本={type:'string',minLength:1};
const 字段={器灵:文本,操作:{type:'string',enum:['绑定','离体','归器']},持有者:文本,装备ID:文本};
export const 器灵工具定义={type:'function',function:{
  name:'set_artifact_spirit',description:'物化生灵绑定正式装备时指定持有者和装备ID。附器不能独立参战。离体收起本体，持有者在场时随其入战。归器退出战斗并归还原实例。',
  parameters:{type:'object',properties:字段,required:['器灵','操作'],additionalProperties:false},
}};

const ref=x=>typeof x==='string'?x:x?.装备ID??x?.名称;
export function 附器中(p) {
  return !!p?.本源ID && !p.离体本源;
}

// 临时单位有自己的数据，不能按同名常驻人物操作。
function 常驻席位(save, name) {
  const state = save.战况;
  if (state && !Object.hasOwn(state.人物 ?? {}, name)) return state.参战?.[name];
}

function 离体入场(save, name, holder) {
  const state = save.战况, owner = 常驻席位(save, holder);
  if (!owner || owner.离场 || state.结束) return false;
  const p = save.人物[name], slot = 常驻席位(save, name);
  if (Object.hasOwn(state.人物 ?? {}, name) || Object.hasOwn(state.集群 ?? {}, name)
      || Object.hasOwn(state.阵法 ?? {}, name)) throw Error('器灵参战名已占用');
  // 只允许从归器状态复出，不能借切换重置死亡、俘获、脱战或本场已用次数。
  if (slot && slot.离场 !== '归器') return !slot.离场;
  if (!p.资源池 || !p.寿元 || p.寿元.寿命 <= p.寿元.年龄
      || p.资源池.常规状态?.some(x => x.名称 === '被拘禁')
      || p.资源池.气血损失 >= 人物气血上限(p)) return false;
  const entry = slot ?? { 装备栏: {}, ...structuredClone(p.战斗配装), 待入场: true };
  entry.阵营 = owner.阵营;
  delete entry.离场;
  state.参战[name] = entry;
  return true;
}

// 两轮之间归器。保留参战记录供战后回写，停止本人及随行单位维持的阵法。
function 附器离场(save, name) {
  const state = save.战况, slot = 常驻席位(save, name);
  if (!slot || slot.离场) return;
  const leaving = new Set([name]);
  const pet = slot.当前出战;
  if (pet && state.集群?.[pet]) {
    const members = 展开集群(state.集群[pet]);
    members.forEach(({参战}, i) => {
      if (参战.离场) return;
      参战.离场 = '收回';
      leaving.add(pet + '#' + (i + 1));
    });
    state.集群[pet] = 汇总集群(members, true);
  } else if (pet && state.参战[pet] && !state.参战[pet].离场) {
    state.参战[pet].离场 = '收回';
    leaving.add(pet);
  }
  delete slot.当前出战;
  delete slot.阵法;
  slot.离场 = '归器';
  const pool = save.人物[name].资源池;
  if (pool?.战斗状态) pool.战斗状态 = pool.战斗状态.filter(x => x.名称 !== '蓄力');
  for (const [id, f] of Object.entries(state.阵法 ?? {})) {
    if (!f.维持者?.some(n => leaving.has(n))) continue;
    f.维持者 = f.维持者.filter(n => !leaving.has(n));
    if (!f.维持者.length) delete state.阵法[id];
  }
}

function 配装列表(save,持有者) {
  return [save.人物[持有者].战斗配装,常驻席位(save,持有者)].filter(x=>x?.装备栏);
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
    if(持有者===器灵 || 附器中(存档.人物[持有者]))throw Error('本体须由独立的其他人物持有');
    for(const q of Object.values(存档.历练??{})){
      const list=存档.人物[持有者].npc信息 ? (q.委托方===持有者 && q.人物ID ? q.奖品 : null) : q.交物;
      if(list?.some(x=>x.类别==='装备' && x.编号===装备ID))throw Error('已约定交付的装备不能绑定器灵');
    }
    const item=bag[装备ID],key='器灵/'+器灵;
    if(spirit.本源ID || spirit.离体本源 || item.本源ID || 查找本源(存档,key).length)throw Error('器灵或装备已有绑定');
    if((item.来源??'正式')!=='正式' || !装备类型.includes(读取装备(item,存档.物品库).类型))throw Error('器灵只能绑定正式装备');
    附器离场(存档,器灵);
    item.本源ID=spirit.本源ID=key;
    return {器灵,持有者,装备ID,操作};
  }
  if(!spirit.本源ID)throw Error('器灵尚未绑定本体');
  const list=查找本源(存档,spirit.本源ID);
  if(操作==='离体'){
    if(spirit.离体本源)throw Error('器灵已经离体');
    if(list.length!==1)throw Error('无法唯一定位本体');
    const record=list[0],{持有者,装备ID}=record;
    const 已参战=离体入场(存档,器灵,持有者);
    for(const config of 配装列表(存档,持有者)){
      for(const [slot,value] of Object.entries(config.装备栏))if(ref(value)===装备ID){
        record.槽位=slot;
        record.设置=value;
        delete config.装备栏[slot];
      }
    }
    delete 存档.人物[持有者].持有.装备[装备ID];
    spirit.离体本源=record;
    return {器灵,操作,持有者,装备ID,已参战};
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
  let restore=装备.完整度!==0 && !!槽位 && configs.length>0 && configs.every(x=>x.装备栏[槽位]==null);
  const slot=typeof 设置==='string'?id:{...设置,[设置?.装备ID?'装备ID':'名称']:id};
  if(restore) {
    const check=读取配装({[id]:装备},{装备栏:{[槽位]:slot}},owner.持有.物品,存档.物品库,owner.修炼进度?.大境界);
    restore=!check.越阶槽.length;
  }
  附器离场(存档,器灵);
  bag[id]=装备;
  if(restore)for(const config of configs)config.装备栏[槽位]=structuredClone(slot);
  delete spirit.离体本源;
  return {器灵,操作,持有者,装备ID:id,已归位:restore};
}
