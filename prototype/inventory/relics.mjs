// 仅内核发放。开局、库存、行动、战斗以同一官方图录校验来源，不解释物品文案。
import { 物品定义 } from '../combat/items.mjs'
import { 读取配装 } from '../combat/equipment.mjs'
import { 登记装备 } from '../equipment/generate.mjs'
import { 标准 } from './generate.mjs'

function freeze(x){
  for(const child of Object.values(x))if(child&&typeof child==='object')freeze(child)
  return Object.freeze(x)
}
export const officialRelics=freeze([
  {id:'gu',idea:'一蛊定契',intro:'仅可使用一次。无视境界，令一名修士永久听命于你，仍有自己的心志。',
    def:{类型:'消耗品',形式:'蛊虫',大境界:'凡人',品质:'天',效果:{施加状态:{名称:'叙述',叙述:'问心蛊成契，仍保有自己的心志。',持续:'永久'}},名称:'问心蛊',描述:'一枚琥珀色的蛊茧。薄壳下，一点心火与持有人的脉搏相应。'}},
  {id:'furnace',idea:'一炉双成',intro:'新制与复刻必成。照常降品后升一品，天品封顶，词条预算加五成。消耗品翻倍。',
    def:{类型:'工具',子类:'器具',名称:'两仪合道炉',描述:'日月两仪同铸，丹火不熄。',生产特长:'炼丹',大境界:'凡人',品质:'天',生产词条:['精工','固本']}},
  {id:'ring',idea:'隐迹无形',intro:'佩戴即隐匿必成。声明隐身立即脱战，无人能察觉或反击你的行为。卸下仍隐身，直至主动显形。',
    def:{类型:'饰品',子类:'戒指',名称:'魔戒',描述:'一枚素净的金戒。火光拂过，内圈隐约浮出一行细字。',大境界:'凡人',品质:'凡',
      五行精华:{金:1,木:1,水:1,火:1,土:1},效果:{}}},
  {id:'field',idea:'处之平然',intro:'声明开启，周围能与你交流的人自然接纳你的干涉。只影响剧情，战时暂停，战后恢复，直至主动关闭。',
    def:{类型:'杂物',名称:'平然立场',描述:'掌中一片无纹青璃，周围人影映在其中，恍若无事。'}}
])
const definition=kind=>officialRelics.find(x=>x.id===kind)?.def
const instance=kind=>'天地灵器/'+kind
const identity=(save,who)=>who===(save.玩家名??'沈青舟')?'player':save.人物[who]?.人物ID

// 本局授权随当前候选整体保存，旧档没有来源记录就不授予特权。
export function grantRelic(save,who,kind){
  const def=definition(kind),id=instance(kind),p=save.人物[who],owner=identity(save,who)
  if(!def||!p||owner!=='player'||Object.hasOwn(save.物品库,id)||Object.keys(save.天地灵宝??{}).length||
     Object.hasOwn(p.持有.物品,id)||Object.hasOwn(p.持有.装备,id))throw Error('灵宝来源或发放对象无效，不能重复发放。')
  if(kind==='ring')p.持有.装备[id]=登记装备(save.物品库,id,{装备:def})
  else{
    save.物品库[id]=structuredClone(物品定义({[id]:def},id))
    p.持有.物品[id]=1
  }
  ;(save.天地灵宝??={})[kind]={来源:'官方开局',规则:1,实例:id,初主:owner,持有人:owner}
  return id
}
function issued(save,kind){
  const record=save.天地灵宝?.[kind],id=instance(kind),def=definition(kind)
  if(def&&record?.来源==='官方开局'&&record.规则===1&&record.实例===id&&record.初主&&
     标准(save.物品库?.[id])===标准(def))return record
}
export function heldRelic(save,who,kind,allowBroken=false){
  if(!save?.天地灵宝?.[kind])return
  const record=issued(save,kind),p=save.人物[who],id=record?.实例
  if(!id||!p||record.已用||!record.持有人||record.持有人!==identity(save,who))return
  const gear=p.持有?.装备?.[id]
  if(kind==='ring'){
    if(gear?.物品ID!==id||gear.来源!=='正式'||!(gear.完整度>=0&&gear.完整度<=100&&(allowBroken||gear.完整度>0)))return
  }else if(p.持有?.物品?.[id]!==1)return
  // 同一候选出现重复实例或同 ID 的伪造货样时，不为任一副本提供特权。
  for(const person of Object.values(save.人物)){
    if((person!==p||kind==='ring')&&Object.hasOwn(person.持有?.物品??{},id))return
    for(const [key,value] of Object.entries(person.持有?.装备??{})){
      if((key===id||value?.物品ID===id)&&!(kind==='ring'&&person===p&&key===id))return
    }
  }
  return id
}

export function equippedRelic(save,who,kind,slots){
  const id=heldRelic(save,who,kind)
  if(!id||kind!=='ring')return
  const p=save.人物[who],equipped=slots??save.战况?.参战?.[who]?.装备栏??p.战斗配装?.装备栏
  if(!equipped)return
  const gear=读取配装(p.持有.装备,{装备栏:equipped},p.持有.物品,save.物品库,p.修炼进度.大境界)
  if(gear.已装备.has(id))return id
}
// 持有人负责开启；效果随启动者的稳定身份保存，转交物品不等于转交已经开启的效果。
function active(save,who,kind){
  if(!save?.天地灵宝?.[kind]?.开启者)return false
  const actors=issued(save,kind)?.开启者
  return Array.isArray(actors)&&actors.includes(identity(save,who))
}
export function isInvisible(save,who){return active(save,who,'ring')}
export function fieldEnabled(save,who){return active(save,who,'field')}
export function fieldActive(save,who){return !save.战况&&fieldEnabled(save,who)}
function toggle(save,who,kind,on,source){
  const record=issued(save,kind),owner=identity(save,who)
  if(!owner||typeof on!=='boolean'||!record||on&&!source)throw Error(kind==='ring'?'须实际佩戴魔戒才能隐身。':'须随身持有平然立场。')
  const list=new Set(record.开启者)
  if(list.has(owner)===on)throw Error('灵宝已经处于该状态，无需重复操作。')
  if(on)list.add(owner)
  else list.delete(owner)
  if(list.size)record.开启者=[...list]
  else delete record.开启者
  return record.实例
}
export function setInvisible(save,who,on){
  return toggle(save,who,'ring',on,on&&equippedRelic(save,who,'ring'))
}
export function setField(save,who,on){
  if(save.战况)throw Error('战斗中平然立场无效。')
  return toggle(save,who,'field',on,on&&heldRelic(save,who,'field'))
}
export function prepareRelicTransfer(save,from,to,id){
  const pair=Object.entries(save.天地灵宝??{}).find(([,r])=>r.实例===id)
  if(!pair)return ()=>{}
  const [kind,record]=pair
  const nameOf=p=>Object.keys(save.人物).find(k=>save.人物[k]===p)
  const target=to&&identity(save,nameOf(to))
  if(!heldRelic(save,nameOf(from),kind,true)||to&&!target)throw Error('灵宝转交须核对原持有人和接收人正式身份。')
  return ()=>{record.持有人=target??null}
}
export function assertRelics(save){
  if(save.天地灵宝===undefined)return
  const bad=()=>{throw Error('灵宝授权、持有或作用对象不一致。')}
  if(!save.天地灵宝||typeof save.天地灵宝!=='object'||Array.isArray(save.天地灵宝)||Object.keys(save.天地灵宝).length!==1)bad()
  const names=Object.keys(save.人物)
  const known=id=>!!id&&names.filter(n=>identity(save,n)===id).length===1
  for(const kind of Object.keys(save.天地灵宝)){
    const r=issued(save,kind)
    if(!r||r.初主!=='player')bad()
    if(r.已用!==undefined||r.受蛊人!==undefined||r.施蛊人!==undefined){
      if(kind!=='gu'||r.已用!==true||r.持有人!==null||r.施蛊人!=='player'||r.受蛊人==='player'||!known(r.受蛊人))bad()
    }
    if(r.开启者!==undefined&&(!['ring','field'].includes(kind)||!Array.isArray(r.开启者)||
       new Set(r.开启者).size!==r.开启者.length||!r.开启者.every(known)))bad()
    const copies=names.filter(n=>{
      const h=save.人物[n].持有
      return Object.hasOwn(h?.物品??{},r.实例)||Object.entries(h?.装备??{}).some(([k,v])=>k===r.实例||v?.物品ID===r.实例)
    })
    if(r.持有人===null?copies.length:copies.length!==1||!known(r.持有人)||!heldRelic(save,copies[0],kind,true))bad()
  }
}
export function boundByGu(save,id){
  if(!id||id==='player'||!save?.天地灵宝?.gu?.已用)return false
  const record=issued(save,'gu')
  return record?.已用===true&&record.施蛊人==='player'&&record.受蛊人===id
}
export function useGu(save,who,id){
  const key=heldRelic(save,who,'gu')
  if(!key||identity(save,who)!=='player')throw Error('问心蛊缺失或已用。')
  if(!id||id==='player'||Object.values(save.人物).filter(p=>p.人物ID===id).length!==1)throw Error('须核对唯一目标人物 ID。')
  delete save.人物[who].持有.物品[key]
  Object.assign(save.天地灵宝.gu,{持有人:null,已用:true,施蛊人:'player',受蛊人:id})
  return key
}
