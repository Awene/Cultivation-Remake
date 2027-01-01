import {elapsedEvidence,verifyElapsed} from './elapsed-claims.mjs'
import {lifeEvidence,verifyLife} from './life-claims.mjs'

function validate(proof,save,text,panel,early){
  if(typeof text!=='string')return
  verifyLife(proof.life,save,text)
  verifyElapsed(proof.clock,text,panel,save,proof.life.player,early)
}

function story(proof,{save,prose,text},early=false){
  const segment=(s,panel)=>validate(proof,save,s,panel,early)
  // 面板是这一段结果的落点。连续面板前的合叙无唯一归属，按明示对象/合计核验。
  if(!prose)return segment(text)
  let start=0
  for(const m of prose.matchAll(/<panel\s+id=["']([^"']+)["']\s*\/>/g)){
    const end=m.index+m[0].length
    const panel=/^\s*<panel\s/.test(prose.slice(end))?undefined:m[1]
    segment(prose.slice(start,m.index).replace(/<[^>]*>/g,''),panel)
    start=end
  }
  segment(prose.slice(start).replace(/<[^>]*>/g,''))
}

// 交接、写作、结算共用只读证据。重提交接不能重计时间，记忆增改各自独立验证。
export const turnFacts={
  id:'turn-facts',
  capture({name,receipt}){
    const x=receipt.result
    if(!Number.isSafeInteger(x?.elapsedSeconds))return
    return {panel:receipt.panelId,tool:name,seconds:x.elapsedSeconds,...(x.生产?.产物?.名称&&{product:x.生产.产物.名称})}
  },
  plan(context,rows){
    const {initial,save,player,plan,given}=context
    if(!plan||!save?.人物||!initial?.人物)return
    const proof={life:lifeEvidence(initial,save,player),clock:elapsedEvidence(context,rows)}
    for(const beat of plan.beats){
      validate(proof,save,beat.summary,beat.panelId)
      for(const fact of beat.newFacts??[])validate(proof,save,fact,beat.panelId)
    }
    for(const text of [plan.stopAt,...(given??[])])validate(proof,save,text)
    return proof
  },
  story(proof,context){story(proof,context,true)},
  check(proof,context){
    story(proof,context)
    const {save,memory}=context
    for(const event of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])]){
      validate(proof,save,event.summary)
      validate(proof,save,event.quote)
      validate(proof,save,event.note)
    }
  }
}
