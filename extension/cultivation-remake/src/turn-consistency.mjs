// 只采集已执行的工具。规划失败可以重新交接，不能把失败的交接或模型自述当作凭据。
// 各域只保存下一步需要的 ID、数量等；草稿沿用宿主的父楼、操作 ID 和整包校验。
export function createTurnConsistency(rules, restored) {
  const domains=new Map(rules.map(rule=>[rule.id,rule]))
  if (domains.size!==rules.length) throw Error('回合校验域重复')
  const receipts=new Map(rules.map(rule=>[rule.id,[]]))
  let evidence
  if (restored!=null) {
    if (restored.version!==1 || !Array.isArray(restored.rows) ||
        restored.rows.some(row=>!domains.has(row?.id) || row.value==null))
      throw Error('当前内核不能核对这份回合凭据，请保留草稿并回到原版。')
    evidence=structuredClone(restored)
  }

  function record(step) {
    // 在正式替换暂存副本之前全部通过，拒绝的步骤既不占序号，也不污染后续回执。
    const pending=[]
    for (const rule of rules) {
      const fact=rule.capture?.(step)
      if (fact!=null) pending.push([rule.id,structuredClone(fact)])
    }
    for(const [id,fact] of pending)receipts.get(id).push(fact)
  }

  function plan(context) {
    const rows=[]
    for (const rule of rules) {
      const value=rule.plan(context,receipts.get(rule.id))
      if (value!=null) rows.push({id:rule.id,value:structuredClone(value)})
    }
    evidence={version:1,rows}
  }

  function verify(stage,context) {
    for (const {id,value} of evidence?.rows??[]) domains.get(id)[stage]?.(value,context)
  }

  return {
    record,plan,verify,
    settle:()=> (evidence?.rows??[]).flatMap(({id,value})=>domains.get(id).settle?.(value)??[]),
    writer:()=> (evidence?.rows??[]).flatMap(({id,value})=>domains.get(id).writer?.(value)??[]),
    export:()=>structuredClone(evidence)
  }
}
