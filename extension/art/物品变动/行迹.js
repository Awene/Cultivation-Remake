// 只认 manage_inventory 的已知摘要。收转方向从玩家视角读，未识别的变化原样保留。
const 行囊变动=(()=>{
  function parse(text){
    const gain=text.match(/^(采集|探索|任务奖励|战利品|剧情发放)获得「([^「」]+)」(?:×([1-9]\d*))?$/)
    const move=text.match(/^(丢弃|从([^「」]+)收取|交给([^「」]+))「([^「」]+)」(?:×([1-9]\d*))?$/)
    if(gain||move){
      const op=gain?'获得':move[2]?'收取':move[3]?'交给':'丢弃'
      const incoming=op==='获得'||op==='收取'
      const count=BigInt((gain?gain[3]:move[5])??1)
      return {op,source:gain?.[1],who:move?.[2]||move?.[3],name:gain?gain[2]:move[4],
        delta:incoming?count:-count}
    }
    const wear=text.match(/^([^「」]+)穿戴「([^「」]+)」(，原装备留在背包)?$/)
    if(wear)return {op:'穿戴',slot:wear[1],name:wear[2],replaced:!!wear[3]}
    const off=text.match(/^从([^「」]+)卸下「([^「」]+)」$/)
    if(off)return {op:'卸下',slot:off[1],name:off[2]}
    const salvage=text.match(/^拆解「([^「」]+)」，回收([^，。]+)品回炉精粹一份$/)
    if(salvage)return {op:'拆解',name:salvage[1],grade:salvage[2]+'品',result:'回炉精粹'}
    return {op:'原文'}
  }
  const valid=n=>Number.isSafeInteger(n)&&n>=0
  function rows({panel,details}){
    const data=panel?.data
    if(panel?.type!=='scene'||data?.标题!=='物品变动'||!Array.isArray(data.变化))return []
    const result=[]
    data.变化.forEach((text,index)=>{
      if(typeof text!=='string'||!text.trim())return
      const row={text,index,...parse(text)}
      result.push(row)
      const d=details?.[index]
      if(!row.name||d?.line!==text||d.item?.def?.名称!==row.name||!d.item.info)return
      row.item=d.item
      if(row.replaced&&d.previous?.def?.名称&&d.previous.info)row.previous=d.previous
      if(row.op==='拆解'&&d.product?.def?.名称===row.result&&d.product.info&&
        d.product.def.大境界+d.product.def.品质+'品'===row.grade)row.product=d.product
      if(valid(d.before)&&valid(d.after)&&BigInt(d.after)-BigInt(d.before)===row.delta){
        row.before=d.before
        row.after=d.after
        if(valid(d.stack))row.stack=d.stack
      }
    })
    return result
  }
  // 只有逐项读数首尾相接、且同属一次结算中的同一堆叠，才合写一条行迹。
  function continuous(list){
    const first=list[0]
    return list.length>1&&list.length<=4&&first.stack!=null&&list.every((r,i)=>
      r.stack===first.stack&&r.name===first.name&&(i===0||list[i-1].after===r.before))
  }
  return {rows,continuous}
})()
