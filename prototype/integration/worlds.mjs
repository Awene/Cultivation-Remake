// S6 试验。整个结构属于候选副本；时间、灵兽成长和离场者补算复用现有实现。
import {时间戳,加时,推进时间,补算离场时间} from '../growth/clock.mjs'
import {推进灵兽时间} from '../companions/growth.mjs'

const hero=s=>s.玩家名??'沈青舟'
const world=(s,id)=>{
  const w=Object.hasOwn(s.诸界.worlds,id)&&s.诸界.worlds[id]
  if(!w)throw Error('未知界域')
  return w
}
const delta=(a,b)=>时间戳(a)-时间戳(b)
const valid=n=>Number.isSafeInteger(n)&&n>=0
export function localTime(save,id) {
  const w=world(save,id)
  return 加时(w.origin,delta(w.frozen??save.时间,w.origin)-w.paused)
}

export function startTimeline(source,{timelineId,lifeId,start,worlds,links,fallback}) {
  if(source.诸界||!timelineId||!lifeId)throw Error('历史身份冲突')
  const s=structuredClone(source),seen=new Set()
  s.诸界={timelineId,lifeId,current:start,worlds:{},links:structuredClone(links),
    fallback,visits:[],activities:[],deadlines:[],holdings:{},receipts:{}}
  for(const {id,safe,residents=[]} of worlds) {
    if(!id||id in s.诸界.worlds||safe && !safe.节点)throw Error('重复世界或无效位置')
    s.诸界.worlds[id]={id,safe:structuredClone(safe),origin:s.时间,applied:s.时间,paused:0,residents:[...residents]}
    for(const uid of residents) {
      const p=Object.values(s.人物).find(x=>x.人物ID===uid && x.npc信息)
      if(!p||seen.has(uid))throw Error('留守人员缺失或同时属于两界')
      seen.add(uid)
      p.npc信息.离场={状态:'离场',离场时间:s.时间,结算至:s.时间}
      if(s.presentNpcIds)s.presentNpcIds=s.presentNpcIds.filter(x=>x!==uid)
    }
  }
  world(s,start)
  for(const [a,b] of links){world(s,a);world(s,b)}
  return s
}

// 试验只把交付成功且读回一致的整个候选交还调用方，失败不回写输入。
export async function commitWorldStep(source,transform,writeAndRead) {
  const draft=transform(structuredClone(source))
  const expected=JSON.stringify(draft)
  const actual=await writeAndRead(JSON.parse(expected))
  if(!actual||JSON.stringify(actual)!==expected)throw Error('跨界试验候选未确认')
  return actual
}

// 从起始年月日直接计算第 n 个结算点。短月策略必须由调用者指定，禁止沿用上月截短的日期。
export function monthAt(t,n,policy) {
  时间戳(t)
  if(!valid(n)||policy!=null&&!['clip','overflow'].includes(policy))throw Error('期数无效')
  const m=t.月-1+n,first={...t,年:t.年+Math.floor(m/12),月:m%12+1,日:1}
  const target=加时(first,(t.日-1)*86400)
  if(target.月===first.月 || policy==='overflow')return target
  if(policy!=='clip')throw Error('短月处理未指定')
  const next={...target,日:1}
  return 加时(first,delta(next,first)-86400)
}

export function registerHolding(source,holding) {
  const s=structuredClone(source),{id,worldId,node,owner,manager,amount,policy}=holding
  if(!id||id in s.诸界.holdings||!node||!owner||!manager||!valid(amount)||world(s,worldId).frozen)
    throw Error('产业身份或归属异常')
  s.诸界.holdings[id]={...structuredClone(holding),policy,anchor:localTime(s,worldId),periods:0,unclaimed:0}
  return s
}
function accrue(s,h) {
  const t=localTime(s,h.worldId),a=h.anchor
  let n=(t.年-a.年)*12+t.月-a.月
  if(n && delta(t,monthAt(a,n,h.policy))<0)n--
  const value=h.unclaimed+(n-h.periods)*h.amount
  if(n<h.periods||!valid(value))throw Error('生产游标不符')
  h.periods=n
  h.unclaimed=value
}
function applyLocal(s,id) {
  const w=world(s,id),now=localTime(s,id),elapsed=delta(now,w.applied)
  if(!elapsed)return
  if(elapsed<0)throw Error('地方时钟倒退')
  const residents=Object.fromEntries(Object.entries(s.人物).filter(([,p])=>w.residents.includes(p.人物ID)))
  const local={...s,人物:residents,时间:now}
  for(const name of Object.keys(residents))补算离场时间(local,name)
  推进灵兽时间(local,elapsed)
  for(const h of Object.values(s.诸界.holdings))if(h.worldId===id)accrue(s,h)
  w.applied=now
}
export function previewIncome(source,id) {
  const h=structuredClone(source.诸界.holdings[id])
  accrue(source,h)
  return h.unclaimed
}
export function collectIncome(source,id,op) {
  const s=structuredClone(source),g=s.诸界,h=g.holdings[id]
  if(g.claimsPending)throw Error('本形态的资产领取权待核')
  if(!op || Object.hasOwn(Object.prototype,op))throw Error('缺少领取操作号')
  if(Object.hasOwn(g.receipts,op)){
    if(g.receipts[op].holding!==id||g.receipts[op].owner!==g.lifeId)throw Error('凭据冲突')
    return {save:s,receipt:g.receipts[op]}
  }
  if(!h||h.owner!==g.lifeId||world(s,h.worldId).frozen||g.current!==h.worldId)throw Error('未确认本世或当地领取权')
  applyLocal(s,h.worldId)
  const held=s.人物[hero(s)].持有
  if(!valid(held.灵石+h.unclaimed))throw Error('余额异常')
  held.灵石+=h.unclaimed
  const receipt=g.receipts[op]={op,holding:id,owner:h.owner,periods:h.periods,amount:h.unclaimed}
  h.unclaimed=0
  return {save:s,receipt}
}

export function cross(source,target) {
  const s=structuredClone(source),g=s.诸界,w=world(s,target)
  if(w.frozen||!w.safe||!g.links.some(([a,b])=>a===g.current&&b===target))throw Error('当前没有可用通道')
  applyLocal(s,g.current)
  g.visits.push(g.current)
  applyLocal(s,target)
  s.地点=structuredClone(w.safe)
  g.current=target
  return s
}
export function enableWorld(source,id,enabled) {
  const s=structuredClone(source),g=s.诸界,w=world(s,id)
  if(enabled===!w.frozen)return s
  if(enabled) {
    w.paused+=delta(s.时间,w.frozen)
    delete w.frozen
  } else {
    applyLocal(s,id)
    w.frozen=s.时间
    if(g.current===id){
      w.leftAt=structuredClone(s.地点)
      const target=[...g.visits.slice().reverse(),g.fallback].find(k=>k&&g.worlds[k]?.safe&&!g.worlds[k].frozen)
      if(!target)throw Error('没有可用的安全落点，保留原档')
      g.current=target
      applyLocal(s,target)
      s.地点=structuredClone(g.worlds[target].safe)
    }
  }
  for(const job of g.activities)if(job.worldId===id) {
    if(!enabled&&job.status==='active')job.status='paused'
    else if(enabled&&job.status==='paused')job.status='review'
  }
  return s
}

export function deadline(source,{id,worldId,after}) {
  const s=structuredClone(source)
  if(!valid(after)||!id||s.诸界.deadlines.some(d=>d.id===id))throw Error('时限重复或非法')
  const now=worldId?localTime(s,worldId):s.时间
  s.诸界.deadlines.push({id,worldId,at:加时(now,after)})
  return s
}
export function advance(source,seconds) {
  if(!valid(seconds)||seconds===0)throw Error('时间跨度无效')
  const s=structuredClone(source),g=s.诸界
  const due=g.deadlines.filter(x=>!x.done&&(!x.worldId||!world(s,x.worldId).frozen))
    .map(e=>({e,remaining:Math.max(0,delta(e.at,e.worldId?localTime(s,e.worldId):s.时间))}))
    .sort((a,b)=>a.remaining-b.remaining||(a.e.id<b.e.id?-1:1))
  const span=Math.min(seconds,due[0]?.remaining??seconds)
  let elapsed=0,reason
  if(span){
    const name=hero(s)
    const step=推进时间({...s,人物:{[name]:s.人物[name]}},name,span)
    s.时间=step.save.时间
    s.人物[name]=step.save.人物[name]
    s.物品库=step.save.物品库
    s.功法库=step.save.功法库
    elapsed=step.elapsedSeconds
    reason=step.reason
  }
  applyLocal(s,g.current)
  const events=[]
  for(const {e,remaining} of due)if(remaining<=elapsed){
    if(e.worldId)applyLocal(s,e.worldId)
    e.done=true
    events.push(e.id)
  }
  return {save:s,elapsed,remaining:seconds-elapsed,reason,events}
}
