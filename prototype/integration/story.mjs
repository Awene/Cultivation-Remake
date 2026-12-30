// S8 离线最小场景。固定场次与效果由试验定义，外部输入仅能提出方向。
import {hashText} from '../settlement/mvu-commit.mjs'
import {时间戳} from '../growth/clock.mjs'
import {artGroup} from '../../extension/cultivation-remake/src/art-packs.mjs'

const revision=s=>hashText(JSON.stringify(s))
function state(s) {
  const a=s.剧情,g=s.诸界
  if(!a||a.life!==g.lifeId||a.timeline!==g.timelineId||a.form!==(g.formId??null))
    throw Error('剧情不属于当前人生与世界历史')
  return a
}

export function startStory(save,{branch,opponent,investigator}) {
  if(save.剧情||!branch||!opponent||!investigator||opponent===investigator)throw Error('剧情身份不完整或重复')
  const s=structuredClone(save),g=s.诸界
  const line=(id,node,actors)=>({id,node,actors,entry:1,status:'active',locals:{}})
  s.剧情={branch,timeline:g.timelineId,life:g.lifeId,form:g.formId??null,world:g.current,place:s.地点.节点,
    facts:[],effects:[],directions:[],lines:[
      line('duel','比试开场',['player',opponent]),line('investigation','查访',[investigator]),
      {...line('fire','救火',['player']),status:'waiting'}]}
  return s
}

// 提案留在调用方。手动采纳、撤回均写独立修订，旧答复不可覆盖新方向。
export function suggest(s,source,direction) {
  state(s)
  if(!['DS','player'].includes(source)||typeof direction!=='string'||!direction.trim()||
    direction.length>600||/[<>\u0000-\u001f]|\{\{|\}\}/.test(direction))throw Error('只接受纯文本方向')
  return {basis:revision(s),source,direction}
}
export function revise(s,proposal) {
  if(proposal&&proposal.basis!==revision(s))throw Error('神谕依据已变化')
  const next=structuredClone(s),a=state(next)
  const {source,direction}=proposal?suggest(s,proposal.source,proposal.direction):{source:'player',direction:null}
  a.directions.push({source,direction,number:a.directions.length+1})
  return next
}
export function beforePlan(s,{oracle=true}={}) {
  const a=state(s)
  return structuredClone({facts:a.facts,lines:a.lines,direction:oracle?a.directions.at(-1)?.direction??null:null})
}

// 同一时段独占同一演员。priority 由样例内核给出，未裁定的同级冲突留给上层。
export function allocate(requests) {
  const accepted=[],blocked=[],busy=new Map()
  for(const r of [...requests].sort((a,b)=>b.priority-a.priority)) {
    const conflicts=r.actors.map(id=>busy.get(id)).filter(Boolean)
    if(conflicts.some(x=>x.priority===r.priority))throw Error('同级冲突待裁定')
    if(conflicts.length) {
      if(!r.interruptible)throw Error('不可打断的现场待裁定')
      blocked.push({id:r.id,by:conflicts[0].id})
    } else {
      accepted.push(r.id)
      for(const id of r.actors)busy.set(id,r)
    }
  }
  return {accepted,blocked}
}

export function stage(s,{alarm=false,opponentPresent=false,arenaOpen=false,detour=false}={}) {
  const a=state(s),g=s.诸界
  const local=g.current===a.world&&!g.worlds[a.world].frozen&&s.地点.节点===a.place
  const [duel,investigation,fire]=a.lines
  const requests=[]
  if(local) {
    if(arenaOpen&&opponentPresent&&duel.status!=='done')requests.push({...duel,priority:1,interruptible:true})
    if(investigation.status==='active')requests.push({...investigation,priority:1,interruptible:true})
    if(alarm&&fire.status!=='done')requests.push({...fire,priority:2,interruptible:true})
  }
  if(detour)requests.push({id:'depart',actors:['player'],priority:3})
  return {basis:revision(s),...allocate(requests)}
}

// 核验由试验替身提供。试验只消费固定火灾事实，调查的线索与一次性收益在同一副本上落账。
export function settleScene(s,options,receipt) {
  const a=state(s),[duel,investigation,fire]=a.lines
  if(!receipt?.candidateId||receipt.verdict!=='OK'||typeof receipt.fire!=='boolean')
    throw Error('需要核验回执')
  const prior=a.facts.find(f=>f.candidate===receipt.candidateId)
  if(prior) {
    if(prior.basis!==receipt.basis||prior.plan!==receipt.plan||prior.fire!==receipt.fire)throw Error('同候选回执冲突')
    return structuredClone(s)
  }
  const plan=stage(s,options)
  if(receipt.basis!==plan.basis||receipt.plan!==revision(plan))throw Error('现场或规划依据已变化')
  if(receipt.fire&&!plan.accepted.includes(fire.id))throw Error('火灾不在本轮有效现场')
  const next=structuredClone(s),b=state(next)
  const match=b.lines[0],inquiry=b.lines[1],rescue=b.lines[2]
  if(plan.accepted.includes(duel.id)) {
    match.status='active'
    delete match.pause
  }
  const interruption=plan.blocked.find(x=>x.id===duel.id)
  if(interruption&&(interruption.by!=='fire'||receipt.fire)){
    match.status='paused'
    match.pause={by:interruption.by,requires:['原场地可用','对手到场']}
  }
  b.facts.push({candidate:receipt.candidateId,basis:receipt.basis,plan:receipt.plan,fire:receipt.fire,at:时间戳(s.时间)})
  if(receipt.fire) {
    rescue.status='done'
    // 只允许火灾 → 调查这一跳。效果编号不依赖提交次数或候选文本。
    if(plan.accepted.includes(investigation.id)) {
      const key=JSON.stringify([b.branch,inquiry.id,inquiry.node,inquiry.entry,'burnt-note'])
      if(!b.effects.some(x=>x.key===key)) {
        const h=next.人物[next.玩家名??'沈青舟'].持有
        if(!Number.isSafeInteger(h.灵石+1))throw Error('无效余额')
        h.灵石++
        inquiry.locals.clue='烧焦的字条'
        b.effects.push({key,candidate:receipt.candidateId,amount:1})
      }
    }
  }
  return next
}

export function sceneReceipt(plan,candidateId,fire) {
  return {basis:plan.basis,plan:revision(plan),candidateId,verdict:'OK',fire}
}

// 只有已经公开的候选段落可配图。归档只含索引，资源从当前显示层读取。
export function pinImage({meta,text},paragraph,asset) {
  const {candidateId,textHash}=meta
  if(!candidateId||meta.verdict!=='OK'||hashText(text)!==textHash||!Number.isInteger(paragraph)||
     !text.split('\n')[paragraph]?.trim()||artGroup(asset.path)!=='prose'||!/^[0-9a-f]{64}$/.test(asset.version))
    throw Error('正文或图包锚点无效')
  return {candidateId,textHash,paragraph,path:asset.path,version:asset.version,pinned:true}
}
export function picture({meta,text},pin,pack) {
  if(!pin||!Number.isInteger(pin.paragraph)||!text.split('\n')[pin.paragraph]?.trim()||meta.candidateId!==pin.candidateId||meta.textHash!==pin.textHash||
    meta.verdict!=='OK'||hashText(text)!==pin.textHash||pack?.version!==pin.version||
    !pack.publicPaths.has(pin.path))return null
  const url=pack.art.url(pin.path,null)
  return url?{paragraph:pin.paragraph,url}:null
}
