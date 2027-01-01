import {eventTexts} from './event-claims.mjs'
import {compareGameplay} from './gameplay-claims.mjs'
import {authorizePill,capturePill} from './practice-receipts.mjs'
import {authorizeWear} from './wear-intent.mjs'
import {allowMeditation} from './meditation-intent.mjs'
import {authorizeProduction,captureProduction,planProduction} from './production-receipts.mjs'
import {captureBreakthroughs} from './breakthrough-receipts.mjs'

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
    // 空回执也有意义。只留主角名与有无交锋，供正文、记忆核对明确的当轮结果。
    if(!rows.length)return player?{player,rows,noBattle:!context.battle}:undefined
    planProduction(context,rows)
    const others=Object.keys(save.人物).filter(n=>n!==player&&audience.includes(save.人物[n].人物ID))
    const evidence={player,rows,others,noBattle:!context.battle}
    compareGameplay(evidence,[summary])
    return evidence
  },
  // 数量在正文完成即可核对。冲关可能有多次自动尝试，核验时按同一人物的回执连同事件核对。
  story(evidence,{text}){compareGameplay(evidence,[text],true)},
  check(evidence,{memory,text}){
    compareGameplay(evidence,[text])
    compareGameplay(evidence,eventTexts(memory))
  }
}
