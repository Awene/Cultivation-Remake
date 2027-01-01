import {actionFrames,characterTargets} from './action-intent.mjs'
import {计算时长} from '../lib/growth/clock.mjs'
import {chineseNumber} from './companion-actions.mjs'

const practice=/打坐|入定|冥想|吐纳|静修|修炼|排毒|闭关/
const watch=/警戒|守卫|巡逻|放哨|护法|站岗|望风|守夜|把风|守门/
const duration=/^(?:的|时间|时长|只限|限制为|限定为|限时|限|持续|整整|最多|至多|只用|只|仅|共|了|不超过|一共|连续)*(\d+|[一二两三四五六七八九十百千万零]+)个?(时辰|刻钟?|分钟?|日|天|年|秒)(?![半余多]|又)/
function seconds(words,time){
  const m=duration.exec(words)
  if(!m||!time)return
  const value=Number(m[1])||chineseNumber(m[1])
  const unit=({分钟:'分',刻钟:'刻',天:'日'})[m[2]]??m[2]
  if(Number.isSafeInteger(value)&&value>0)return 计算时长(time,{duration:{value,unit}})
}
function deny(text){
  throw Object.assign(Error(text),{code:'ACTION_DENIED'})
}

// meditate 只能结算主角。发现明确的修炼语境时，单独核对主角保留的时段；
// 交班后的本人动作可以重建授权，别人继续修炼也不会清掉主角的早先时段。
export function allowMeditation(input,player,before,args={},prior=[]){
  const names=before?.人物?[...characterTargets(before,player).keys(),...Object.keys(before.人物)]:[]
  const slots=[]
  let constrained=false,subject,overall
  for(const frame of actionFrames(input,player,names)){
    const {mode,actor,delegate,direct,text,reset}=frame
    if(reset)subject=undefined
    const line=direct.replace(/\s/g,'')
    const match=practice.exec(line)
    if(practice.test(text)||watch.test(line))constrained=true
    if(mode==='reported'||mode==='conditional'||frame.retain)continue
    if(actor!=='implicit')subject=actor
    const cap=line.match(/(?:总时长|合计|共计|总计|累计|总共)(?:时长)?(?:为)?(.+)/)
    if(cap&&!delegate&&subject!=='other'&&(match||slots.length)){
      const bound=seconds(cap[1],before?.时间)
      if(bound!==undefined){
        overall=bound
        if(slots.length)continue
      }
    }
    if(mode==='cancel'&&actor!=='other'&&!delegate){
      if(match)slots.length=0
      else if(frame.undo&&practice.test(frame.undo))slots.pop()
      continue
    }
    // 省略动词时，明确的时段补正只能回指现有的本人修炼时段。
    if(!match){
      if(frame.correction==='replace'&&slots.length&&subject!=='other'&&!delegate){
        const tail=frame.revision?.value??line.split(/调整为/).at(1)
        const revised=tail&&seconds(tail,before?.时间)
        if(revised)slots[slots.length-1]=revised
      }
      continue
    }
    const prefix=line.slice(0,match.index)
    if(names.some(n=>n!==player&&prefix.endsWith(n)&&/(?:等|等待|待|看|护送|陪着|直到|让|护持)/.test(prefix.slice(0,-n.length))))continue
    if(delegate||subject==='other'||/同伴|伙伴|其余|同门|众人|他们|她们|你们/.test(prefix)&&actor!=='group'&&!/一起|我也/.test(prefix))continue
    if(mode==='negative'||/(?:不|不要|不再|拒绝|停止|没有|没)(?:再|去|继续|想|打算)?$/.test(prefix)){
      slots.length=0
      continue
    }
    if(/(?:询|请教|预估|试算|计划|准备|将来|打算以后|提醒|告知|告诉|说服|让|命令|嘱咐)/.test(prefix))continue
    const span=seconds(line.slice(match.index+match[0].length),before?.时间)
    if(frame.correction==='replace'&&slots.length)slots.pop()
    slots.push(span)
  }
  if(constrained&&!slots.length)deny('本次未指派主角打坐。meditate 只结算主角，旁观或警戒可用等待，指令不清时先询问。')
  if(slots.length&&(overall!=null||slots.every(Number.isFinite))&&before?.时间&&(args.duration||args.until)){
    const paid=prior.reduce((n,r)=>n+(r.meditateSeconds??0),0)
    const limit=Math.min(overall??Infinity,slots.every(Number.isFinite)?slots.reduce((a,b)=>a+b,0):Infinity)
    if(paid+计算时长(before.时间,args)>limit)deny('本轮主角打坐时长超过授权，已用'+paid+'秒，上限'+limit+'秒。')
  }
}
