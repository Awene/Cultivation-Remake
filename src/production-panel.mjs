// 每次投料只截取公开图鉴字段。不要把实例、配方库或战斗规则对象带入聊天。
const pick=(source,keys)=>Object.fromEntries(keys.filter(k=>source?.[k]!=null).map(k=>[k,source[k]]))
const itemFields=['类型','名称','子类','形式','描述','大境界','品质','五行','五行精华','制造加成','灵炉加成','消耗','攻击动作']
const status=s=>pick(s,['名称','状态','层数'])
function item(def,integrity){
  if(!def?.名称)return null
  const visible=pick(def,itemFields)
  if(integrity!=null)visible.完整度=integrity
  if(def.效果){
    const e=def.效果
    visible.效果=pick(e,['恢复气血','突破门槛'])
    if(e.施加状态)visible.效果.施加状态=status(e.施加状态)
    if(Array.isArray(e.附加状态))visible.效果.附加状态=e.附加状态.map(status)
  }
  if(Array.isArray(def.触发效果))visible.触发效果=def.触发效果.filter(t=>t?.吸血).map(t=>pick(t,['触发','吸血']))
  return visible
}
const tools=new Set(['craft_item','craft_batch','evolve_equipment','process_material'])
function replay(d,record,out){
  const x=out.生产
  if(!Number.isFinite(record.门槛)||!Number.isFinite(x.表现)||!out.elapsedSeconds)return
  const trace={seconds:out.elapsedSeconds,plannedSeconds:record.计划秒,
    check:{ability:record.能力,threshold:record.门槛,score:x.灵炉?.原表现??x.表现,aid:record.辅助,tool:record.器具||0,
      resonance:record.共鸣||0,extra:x.附加难度||0}}
  if(d.operations||d.tool==='process_material'){
    if(!d.operations&&(!d.element||!d.result))return
    trace.batches=[{kind:d.operations?'改铸':'加工',paid:d.paid,count:d.count,seconds:out.elapsedSeconds,
      interrupted:!!out.reason,...(d.gain!=null&&{gain:d.gain})}]
  }else{
    if(!record.炉次?.length||record.逐件.length!==d.count)return
    let at=0
    trace.batches=record.炉次.map(batch=>{
      let gain=0
      for(let i=0;i<batch.count;i++)gain+=record.逐件[at++]
      return {...batch,gain}
    })
    trace.baseCapacity=record.基础炉量
    trace.capacity=record.容量*(x.灵炉?.倍数??1)
    if(record.品质)trace.quality=record.品质
  }
  return trace
}
export function productionPanel(tool,args,before,who,out,record={}){
  if(!tools.has(tool))return
  const x=out.生产
  const ids=x.材料??[args.materialId]
  if(!Array.isArray(ids)||!ids.length)return
  const mats=ids.map(id=>item(before.物品库[id]))
  if(mats.some(m=>!m))return
  const data={tool,mats,paid:x.消耗,count:x.实际,planned:args.quantity??1,skill:x.技艺??'炼器'}
  if(x.灵炉){
    data.furnace=pick(x.灵炉,['来源','原表现','终表现','原品','预算加成','倍数','专用'])
    data.plannedInputs=data.planned
    data.planned*=x.灵炉.倍数
  }
  if(x.实际)data.result=item(x.产物,x.完整度)
  if(out.reason)data.reason=out.reason
  if(x.完炉!=null)data.rounds=x.完炉
  if(x.术法辅助)data.aids=x.术法辅助.map(v=>pick(v,['类型','名称','分数']))
  if(x.技艺收益!=null)data.gain=x.技艺收益
  if(x.成长)data.growth=pick(x.成长,['原值','新值','研发所得','实践所得','首件效率','余量'])
  if(tool==='evolve_equipment'){
    data.asset=item(x.原件,before.人物[who].持有.装备[args.equipmentId]?.完整度)
    data.operations=args.operations
  }else if(tool==='process_material'){
    if(args.element)data.element=args.element
    if(x.成功!=null)data.success=x.成功
  }else if(x.实际&&(x.首次登记||tool==='craft_batch')){
    data.recipe=x.名称
    data.newRecipe=!!x.首次登记
  }
  const trace=replay(data,record,out)
  if(trace)data.trace=trace
  return structuredClone(data)
}
