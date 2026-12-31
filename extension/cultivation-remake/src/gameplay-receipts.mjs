import {actionClauses} from './action-intent.mjs'
import {authorizeWear} from './wear-intent.mjs'
import {authorizePill,capturePill,practiceIssue} from './practice-receipts.mjs'
import {allowMeditation} from './meditation-intent.mjs'
import {authorizeProduction,captureProduction,planProduction,productionIssue} from './production-receipts.mjs'
import {captureBreakthroughs,breakthroughIssue} from './breakthrough-receipts.mjs'

export const gameplayRule={
  id:'gameplay',
  authorize(step,prior){
    const {name,input,player,before,args}=step
    if(name==='meditate')allowMeditation(input,player,before,args,prior)
    authorizeWear(step)
    authorizeProduction(step,prior)
    authorizePill(step,prior)
  },
  capture(step){
    const gates=captureBreakthroughs(step)
    const production=captureProduction(step)
    const pill=capturePill(step)
    const sitting=step.name==='meditate'
    if(gates.length||production||sitting||pill)return {step:step.args.step,actor:step.player,gates,production,
      ...(pill&&{pill}),...(sitting&&{meditateSeconds:step.receipt.result.elapsedSeconds,startTime:step.before?.时间})}
  },
  plan(context,rows){
    const {player,summary,save,audience=[]}=context
    if(!rows.length)return
    planProduction(context,rows)
    const others=Object.keys(save.人物).filter(n=>n!==player&&audience.includes(save.人物[n].人物ID))
    const evidence={player,rows,others}
    compare(evidence,summary)
    return evidence
  },
  // 数量在正文完成即可核对。冲关可能有多次自动尝试，核验时按同一人物的回执连同事件核对。
  story(evidence,{text}){compare(evidence,text,true)},
  check(evidence,{memory,text}){
    compare(evidence,text)
    for(const item of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])])compare(evidence,item.summary)
  }
}

function conflict(message){
  throw Object.assign(Error(message),{code:'RECEIPT_CONFLICT'})
}

// 已发生的断言才与回执比较，保留假设、计划、上轮回顾和转述。
function claims(text){
  return actionClauses(text,{observed:true}).filter(x=>x.mode!=='reported'&&x.mode!=='conditional')
    .map(x=>x.text.replace(/[“「『"][^”」』"\n]*[”」』"]/g,'').replace(/\s/g,''))
    .filter(s=>s&&!/假使|倘使|假设|倘能|假若|若是|若能|若有|若成功|一旦|本可|本能|要想|盼望|有望|有朝一日|预计|预期|打算|计划|上次|此前|曾经|从前|能否|会不会|本该|以为|想象|万一/.test(s))
}
function compare(evidence,text,productionOnly=false){
  if(!text||!evidence.rows.some(r=>r.production||(!productionOnly&&(r.gates?.length||r.pill||r.meditateSeconds!=null))))return
  const lines=claims(text)
  const issue=productionIssue(evidence.rows,lines)||(!productionOnly&&(breakthroughIssue(evidence,lines)||practiceIssue(evidence,lines)))
  if(issue)conflict(issue)
}
