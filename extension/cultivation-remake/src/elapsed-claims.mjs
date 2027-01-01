import {时间戳,加时,计算时长} from '../lib/growth/clock.mjs'
import {characterTargets,occurrences} from './action-intent.mjs'
import {amount,claimGroups,conflict} from './event-claims.mjs'

// 和修仙历共用秒、刻与月长。只有明确写出经过量才比较，时刻、数量、年龄不是用时。
const seconds={秒:1,秒钟:1,分:60,分钟:60,刻:900,刻钟:900,小时:3600,时辰:7200,日:86400,天:86400,旬:864000,年:365*86400}
const duration=/(\d+(?:\.\d+)?|[零一二两三四五六七八九十百千万]+|半)(?:个(半)?)?(时辰|小时|刻钟?|分钟?|秒钟?|旬|天|日|年|月)(半)?/g
function* spans(line){
  let span
  for(const m of line.matchAll(duration)){
    const n=(m[1]==='半'?0.5:amount(m[1]))+Number(!!(m[2]||m[4]))/2
    if(!span||!/^(?:又|零|另)?$/.test(line.slice(span.end,m.index))){
      if(span)yield span
      span={at:m.index,parts:[]}
    }
    span.parts.push([n,m[3]])
    span.end=m.index+m[0].length
  }
  if(span)yield span
}
function readSeconds(span,start){
  let sum=0
  for(const [n,unit] of span.parts){
    if(unit==='月'){
      if(!start||!Number.isSafeInteger(sum)||!Number.isSafeInteger(n)||!n||n>100000)return
      sum+=计算时长(加时(start,sum),{duration:{value:n,unit}})
    }else sum+=n*seconds[unit]
  }
  if(Number.isSafeInteger(sum))return sum
}

export function elapsedEvidence({initial,save,panels,battle,plan},rows){
  const start=initial.时间
  const total=start&&save.时间?时间戳(save.时间)-时间戳(start):plan.elapsedSeconds
  const steps=rows.map(receipt=>{
    const row={...receipt}
    const panel=panels?.[row.panel]?.production
    if(!panel)return row
    const fires=panel.trace?.batches?.map(x=>x.seconds)
    if(fires?.length&&fires.reduce((n,x)=>n+x,0)!==row.seconds)conflict('逐炉计时与工序回执不符。')
    return {...row,skill:panel.skill,product:panel.result?.名称??row.product,...(fires?.length&&{fires})}
  })
  if(battle)steps.push({panel:battle.panelId,tool:'battle',seconds:battle.elapsedSeconds})
  const panelsInOrder=plan.beats.map(x=>x.panelId).filter(Boolean)
  steps.sort((a,b)=>panelsInOrder.indexOf(a.panel)-panelsInOrder.indexOf(b.panel))
  let clock=start
  for(const s of steps){
    if(clock&&s.seconds>0){s.start=clock;clock=加时(clock,s.seconds)}
  }
  return {start,total,steps}
}

const times=/(?:时长|用时|用了|用去|花了|花费|花去|耗费|耗去|耗时|历时|经过|过了|过去了?|费时|持续|前后|总计|共计|合计|一共|共用|总共|共|等待|等了|静候|运转|打坐|入定|静修|修炼|闭关|双修|交手|切磋|炼制|炼丹|铸剑|炼器|锻造|开炉)(?:为|了|整整|足足|共|达|是|仅|只|又|再|实际|:|：)*$/
const ends=/^(?:过去|已过|已逝|流逝|过后|之后|以后|后(?!再|才会|将|要|可)|火毕|出炉|成丹|收火|方成|才成|炼成|告成|铸成)/
const combined=/整轮|全程|本轮共|总用时|前后|总共|总计|合计|一共|两(?:次|道|段|批|项)/
const patterns={
  meditate:/打坐|入定|静修|吐纳|闭关/,
  dual_cultivate:/双修/,
  advance_scene:/静候|等候|等待|赶路|行路/,
  battle:/交手|切磋|对战|交锋|交战/
}
const ordinal=/第([一二三四五六七八九十两百零\d]+)(?:道|个|次)?(工序|步骤|批|段|炉)/
const sum=rows=>rows.reduce((n,x)=>n+x.seconds,0)
const cooking=s=>s.skill||s.product
function related(steps,line){
  const named=steps.filter(s=>s.product&&line.includes(s.product))
  if(named.length)return named
  return steps.filter(s=>s.skill&&line.includes(s.skill)||patterns[s.tool]?.test(line))
}

// 一条明示用时只能与它自己的工序对账。优先用面板和成品，邻句只补充同一事件省略的对象。
// 一道工序可含多炉，缺逐炉记录时不把整批秒数摊给每炉。
function expected(proof,panel,line,context){
  const {steps,start,total}=proof
  const all={seconds:total,start}
  const bound=panel&&steps.find(s=>s.panel===panel)
  const named=related(steps,line)
  const rows=named.length?named:related(steps,context)
  const order=ordinal.exec(line)
  if(order&&order[2]!=='炉'){
    const pool=order[2]==='批'?steps.filter(cooking):steps.filter(s=>s.seconds>0)
    const item=pool[amount(order[1])-1]
    if(item){
      if(named.length&&!named.includes(item))conflict('工序序号与计时对象不符，请按实际工序逐项核对。')
      return [item]
    }
  }
  const batch=steps.filter(cooking)
  if(/每炉|单炉|一炉用时/.test(line)||order?.[2]==='炉'){
    const picked=rows.length?rows:bound?[bound]:batch
    if(!picked.length||picked.some(r=>!r.fires))return []
    const fires=picked.flatMap(s=>s.fires.map(seconds=>({seconds})))
    return order?[fires[amount(order[1])-1]].filter(Boolean):fires
  }
  if(/各(?:自)?(?:用时|耗时|花费|用了)/.test(line)){
    if(rows.length)return rows
    if(/工序|批|炼制/.test(line))return batch
    return []
  }
  if(combined.test(line)||/共(?:耗时|用时)/.test(line)){
    if(/全程|整轮|本轮/.test(line))return [all]
    if(/整批|本批|这批|这道|本次/.test(line)&&bound)return [bound]
    if(named.length===1)return named
    if(rows.length>1)return [{seconds:sum(rows),start:rows[0].start}]
    if(/两批|两道工序|全部工序/.test(line)&&batch.length)return [{seconds:sum(batch),start:batch[0].start}]
    return [all]
  }
  if(rows.length===1){
    if(bound&&cooking(bound)&&cooking(rows[0])&&bound!==rows[0]&&named.length)
      conflict('计时对象与工序面板不符，请按实际工序逐项核对。')
    return rows
  }
  if(bound&&(!rows.length||rows.includes(bound)))return [bound]
  if(rows.length>1)return [] // 同名且没有分段标识，不能任选一条。
  if(steps.filter(s=>s.seconds>0).length<=1||/本轮|全程|总计/.test(line))return [all]
  return []
}

// 同楼出现旁人的独立动作时，不能用玩家面板或全局时钟证明他个人的耗时。
function otherActor(left,save,player){
  const names=[...characterTargets(save,player).keys(),player,'主角','你','我'].filter(Boolean)
  const actor=occurrences(left,names).at(-1)
  if(!actor||[player,'主角','你','我'].includes(actor.label))return false
  return !/[和与同向对给随跟]$/.test(left.slice(0,actor.at))&&!/切磋|交锋|交手|双修/.test(left)
}
export function verifyElapsed(proof,text,panel,save,player,early){
  if(!text||!/[时刻分秒旬日天年月]/.test(text))return
  for(const lines of claimGroups(text)){
    for(const [i,line] of lines.entries()){
      const durations=[...spans(line)]
      for(const [j,span] of durations.entries()){
        const left=line.slice(durations[j-1]?.end??0,span.at)
        const right=line.slice(span.end,durations[j+1]?.at)
        if(/(?:约|近|将近|大约|不到|差不多|不足|尚需|还需|至少|至多|不满|不及|第|每隔|未满|再过|还要|好像|仿佛)$/.test(left)||
           /^(?:多|余|左右|不到|上下|前|之前|后再|后将|后要|后才会|后可|的约定|之内|内)/.test(right))continue
        if(!times.test(left)&&!ends.test(right))continue
        if(/未(?:曾)?|没有|不曾|并非|不是|尚需|原本|预计|还要|只需|约定|如果|似乎|仿佛|明日/.test(left))continue
        if(left&&otherActor(left,save,player))continue
        const local=left+line.slice(span.at,span.end)+(times.test(left)?'':right)
        const context=durations.length===1?lines.slice(Math.max(0,i-1),i+2).join(''):''
        for(const row of expected(proof,panel,local,context)){
          // 沿用修炼核验的顺序：主体、自动冲关与打坐次数在拿到结算后一起对账。
          if(early&&row.tool==='meditate')continue
          const stated=readSeconds(span,row.start)
          if(stated!=null&&Number.isSafeInteger(row.seconds)&&stated!==row.seconds)
            conflict((row.panel?'面板 '+row.panel:'本段')+'实际用时 '+row.seconds+' 秒，叙述折合 '+stated+' 秒。请按实际回执修正或略去时长，不要重做行动。')
        }
      }
    }
  }
}
