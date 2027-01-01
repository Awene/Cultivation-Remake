// 逐项按剩余权重分摊整数秒。取累计时长计算，各项均单调，短回合不会反复丢掉尾数。
export function divide(total,weights) {
  let left=Object.values(weights).reduce((a,b)=>a+b,0)
  const result={}
  for (const [key,w] of Object.entries(weights)) {
    const n=w ? Number(BigInt(total)*BigInt(w)/BigInt(left)) : 0
    result[key]=n
    total-=n
    left-=w
  }
  return result
}

export function timeBudget(record,elapsed) {
  if (elapsed<0) throw Error('离场结算时间早于离场时间')
  // 遇阻只占用事件发生后的时间。已完成的事务和收益不能倒扣。
  const wait=record.遭遇?.受阻
  const delay=wait ? Math.min(record.遭遇.累计.耽搁秒,wait.此前秒+Math.max(0,elapsed-wait.开始秒)) : 0
  elapsed-=delay
  const task=record.优先事务
  // 正文明确的休养期包含初始伤势所需时间，不能把同一段养伤排两次。
  const rest=Math.min(elapsed,Math.max(record.安排.初始休养秒,task?.活动==='养伤' ? task.时长秒 : 0))
  const reserved=task && task.活动!=='养伤' ? Math.min(elapsed-rest,task.时长秒) : 0
  const seconds={...divide(elapsed-rest-reserved,record.安排.万分比),养伤:rest,赶路:0}
  if (task) seconds[task.活动]+=reserved
  if (delay) seconds.耽搁=delay
  return seconds
}

export function allocateTime(record,elapsed) {
  record.累计秒=timeBudget(record,elapsed)
}
