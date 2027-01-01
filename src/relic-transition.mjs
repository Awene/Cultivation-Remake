// 输入为已核验的同世父子快照中的「天地灵宝」字段，undefined 表示明确未选。
// 没有可核验父档时由调用方保留首份历史依据。首次施蛊的意图和在场条件仍由行动工具负责。
export function assertRelicTransition(before,after){
  if(before?.标识!==after?.标识)
    throw Error('同一世的天地灵宝与父候选不符，不能中途获得、移除或更换。请保留原档。')
  if(before?.受蛊人!==undefined&&before.受蛊人!==after?.受蛊人)
    throw Error('问心蛊已在本世使用，不能清除或更换受蛊人。请保留原档。')
}
