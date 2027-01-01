// 开局能力只属于当前候选的主角。图录仅供显示，数值与行为在各系统按标识执行。
export const officialRelics=Object.freeze([
  {id:'gu',名称:'问心蛊',idea:'一蛊定契',intro:'一生一次。点名施蛊，无视境界必中。受蛊者永久听你号令，仍有自己的心志。'},
  {id:'furnace',名称:'两仪合道炉',idea:'一炉双成',intro:'新制与复刻必成。正常降品后升一品，天品封顶，词条预算加五成。消耗品翻倍，可叠加普通器具。'},
  {id:'ring',名称:'魔戒',idea:'隐迹无形',intro:'隐匿判定必成。战外可在行动中叙述隐身，战斗中无效。'},
  {id:'field',名称:'平然立场',idea:'处之平然',intro:'战外，附近能交流的智慧生物自然接纳你的干涉。仅影响剧情，战时无效。'}
].map(Object.freeze))

export const relicName=kind=>officialRelics.find(x=>x.id===kind)?.名称
const hero=save=>save.玩家名??'沈青舟'
function official(r){
  return r?.来源==='官方开局'&&r.规则===2&&!!relicName(r.标识)
}
export function grantRelic(save,who,kind){
  if(!relicName(kind)||who!==hero(save)||!Object.hasOwn(save.人物,who)||save.天地灵宝!==undefined)
    throw Error('须为主角选择一项官方灵宝，不能重复授予。')
  save.天地灵宝={来源:'官方开局',规则:2,标识:kind}
  return kind
}
export function hasRelic(save,who,kind){
  const r=save?.天地灵宝
  return official(r)&&r.标识===kind&&who===hero(save)&&Object.hasOwn(save.人物,who)
}
function validNpc(save,id){
  return typeof id==='string'&&!!id.trim()&&id!=='player'&&
    Object.entries(save.人物).filter(([n,p])=>n!==hero(save)&&p.人物ID===id&&p.npc信息).length===1
}
export function assertRelics(save){
  const r=save.天地灵宝
  if(r===undefined)return
  if(!official(r)||!hasRelic(save,hero(save),r.标识)||
    Object.keys(r).some(k=>!['来源','规则','标识','受蛊人'].includes(k))||
    Object.hasOwn(r,'受蛊人')&&(r.标识!=='gu'||!validNpc(save,r.受蛊人)))
    throw Error('天地灵宝的版本、授权或作用对象不一致，请核对开局和候选。')
}
export function boundByGu(save,id){
  return !!id&&hasRelic(save,hero(save),'gu')&&save.天地灵宝.受蛊人===id
}
// 受蛊人的稳定 ID 同时是唯一的使用凭据，避免库存、次数和契约不同步。
export function useGu(save,who,id){
  if(!hasRelic(save,who,'gu')||save.天地灵宝.受蛊人)throw Error('未获得问心蛊或已使用。')
  if(!validNpc(save,id))throw Error('须核对唯一的目标人物 ID。')
  save.天地灵宝.受蛊人=id
}
