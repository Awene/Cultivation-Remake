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

  // 已通过幂等检查的新步骤才进授权。域只读此前已接受的回执，失败不得占用一次名额。
  function authorize(step) {
    for(const rule of rules) rule.authorize?.(step,receipts.get(rule.id))
  }

  function record(step) {
    // 在正式替换暂存副本之前全部通过，拒绝的步骤既不占序号，也不污染后续回执。
    const pending=[]
    for (const rule of rules) {
      const fact=rule.capture?.(step,receipts.get(rule.id))
      if (fact!=null) pending.push([rule.id,structuredClone(fact)])
    }
    for(const [id,fact] of pending)receipts.get(id).push(fact)
  }

  // 允许居后的核验域只读前面已有的凭据。未通过的交接不替换上一份凭据。
  const lookup=rows=>id=>structuredClone(rows?.find(r=>r.id===id)?.value)

  function plan(context) {
    const rows=[],read=lookup(rows)
    for (const rule of rules) {
      const value=rule.plan(context,receipts.get(rule.id),read)
      if (value!=null) rows.push({id:rule.id,value:structuredClone(value)})
    }
    evidence={version:1,rows}
  }

  function verify(stage,context) {
    const read=lookup(evidence?.rows)
    for (const {id,value} of evidence?.rows??[]) domains.get(id)[stage]?.(value,context,read)
  }

  return {
    authorize,record,plan,verify,
    settle:()=> (evidence?.rows??[]).flatMap(({id,value})=>domains.get(id).settle?.(value)??[]),
    writer:()=> (evidence?.rows??[]).flatMap(({id,value})=>domains.get(id).writer?.(value)??[]),
    export:()=>structuredClone(evidence)
  }
}
