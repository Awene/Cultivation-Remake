import {修炼药类} from '../lib/consumables/pills.mjs'
import {计算时长} from '../lib/growth/clock.mjs'
import {actionFrames,inspectionOnly} from './action-intent.mjs'
import {actorsBefore} from './breakthrough-receipts.mjs'
import {additional} from './event-claims.mjs'
import {chineseNumber} from './companion-actions.mjs'

const number=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const take=/吞(?:服|下)|服(?:用|药|丹|下|了)|吃(?:下|药|丹)|服(?=[一二两三四五六七八九十\d])/
const amount=/(\d+|[一二两三四五六七八九十百千万零]+)(?:颗|粒|枚)/
const left=/(?:还剩|余下|剩下|剩余|尚余|仅余|余量|结余|余)(?:仅|为|有)?(\d+|[一二两三四五六七八九十百千万零]+)(?:颗|粒|枚)/
const negative=/(?:不|没|未|绝不|并未|拒绝|禁止|别)(?:要|打算|想|再|继续|有|曾|会|让自己)*$/
const labels=修炼药类.map(x=>x.名称).sort((a,b)=>b.length-a.length)
export const pillLabel=line=>labels.find(n=>line.includes(n))
const sequence=/第(\d+|[一二两三四五六七八九十百]+)(?:次|回|轮)/
const combined=/合计|总计|共计|累计|总共|一共|共服|共打坐/

export function pillKind(item){
  const effect=item?.效果
  if(effect?.增加修为!=null)return '修为丹'
  if(effect?.降低天谴!=null)return '降谴丹'
  if(effect?.突破强度!=null)return '突破加成丹'
  if(effect?.突破辅助!=null)return '突破辅助丹'
  if(effect?.洗髓)return (effect.洗髓.维度??'')+'洗髓丹'
}

function deny(message){
  throw Object.assign(Error(message),{code:'ACTION_DENIED'})
}

// 生产授权不贡献服药额度。对每道服药指令，仅用实际吞服的数量抵扣。
export function authorizePill({name,input,args,player,before},prior){
  if(name!=='take_cultivation_pill')return
  const pills=Object.keys(before?.人物?.[player]?.持有?.物品??{}).map(id=>before.物品库?.[id])
    .filter(p=>p?.名称&&pillKind(p)).sort((a,b)=>b.名称.length-a.名称.length)
  const item=before?.物品库?.[args.pillId]
  const orders=[]
  let constrained=false
  for(const frame of actionFrames(input,player,Object.keys(before?.人物??{}))){
    const {direct,actor,mode,undo,delegate,retain,correction}=frame
    if(retain)continue
    const line=direct.replace(/\s/g,'')
    const verb=take.exec(line)
    if(!verb){
      if(inspectionOnly(frame))constrained=true
      if(undo&&take.test(undo)){orders.pop();continue}
      if(orders.length&&mode==='act'&&actor!=='other'&&!delegate&&frame.revision?.kind==='replace'){
        const revised=/^(?:只|仅|最多)?(\d+|[一二两三四五六七八九十百千万零]+)(?:颗|粒|枚)(?:药|丹)?$/.exec(frame.revision.value)
        if(revised)orders.at(-1).count=number(revised[1])
      }
      continue
    }
    constrained=true
    if(mode==='reported'||mode==='conditional'||actor==='other'||delegate)continue
    if(mode==='cancel'||mode==='negative'||negative.test(line.slice(0,verb.index))){
      if(undo)orders.pop()
      else if(!/不再/.test(line))orders.length=0
      continue
    }
    if(correction==='replace')orders.pop()
    // 材料库存与本次剂量分开。优先取谓语后的宾语，前置时取最近一次取出的量。
    const after=line.slice(verb.index+verb[0].length),prefix=line.slice(0,verb.index)
    const dose=amount.exec(after)??[...prefix.matchAll(new RegExp(amount,'g'))].at(-1)
    const label=words=>pills.find(p=>words.includes(p.名称))?.名称??pillLabel(words)
    const target=label(after)??label(prefix)
    orders.push({target,count:dose?number(dose[1]):/全部|所有|尽数/.test(line)?Infinity:1})
  }
  if(!constrained)return
  const matches=(x,order)=>!order.target||x.name?.includes(order.target)||x.kind?.endsWith(order.target)
  for(const {pill} of prior){
    if(!pill)continue
    let due=pill.count
    for(const order of orders){
      if(!due)break
      if(!matches(pill,order))continue
      const used=Math.min(order.count,due)
      order.count-=used
      due-=used
    }
  }
  const next={name:item?.名称,kind:pillKind(item)}
  const available=orders.filter(x=>matches(next,x)).reduce((n,x)=>n+x.count,0)
  if((args.quantity??1)>available)deny('主角本轮未授权服用这一种或这一数量的'+(item?.名称??'丹药')+'，请核对当前指令和已服数量。')
}

export function capturePill({name,player,args,before,after,receipt}){
  if(name!=='take_cultivation_pill')return
  const x=receipt.result.服药,id=args.pillId
  const initial=before.人物[player].持有.物品[id]??0
  const remaining=after.人物[player].持有.物品[id]??0
  if(x?.pillId!==id||x.已服!==initial-remaining||x.剩余!==remaining||x.已服>(args.quantity??1))
    throw Error('服用丹药的实际扣减或剩余数量与回执不符。')
  return {id,name:x.名称,kind:pillKind(before.物品库?.[id])??x.类别,count:x.已服,remaining}
}

const duration=/(?:打坐|入定|吐纳|静修|冥想|排毒|闭关|修炼)(?:了|共|整整|持续|足足|合计|时长为)*(\d+|[一二两三四五六七八九十百千万零]+)个?(时辰|刻钟?|分钟?|日|天|月|年|秒)(?![半余多又])/
// 每种动作在同一来源内独立计数。复述不追加，只有明确先后关系才消费下一步。
function select(rows,line,cursor){
  const index=sequence.exec(line)
  if(combined.test(line)&&!index){
    cursor.seen=rows.length
    return rows
  }
  const next=additional.test(line)&&cursor.seen>0
  const n=index?number(index[1]):next?cursor.seen+1:1
  cursor.seen=Math.max(cursor.seen,n)
  if(n>rows.length||n<1)return null
  return index||next||rows.length===1||/先|首次|初次/.test(line)?[rows[n-1]]:[]
}

export function practiceIssue({player,rows,others=[]},lines){
  const pills=rows.flatMap(r=>r.pill?[r.pill]:[])
  const sits=rows.filter(r=>r.meditateSeconds!=null)
  if(!pills.length&&!sits.length)return
  let subjects=[player],lastDose
  const sitting={seen:0},dosing={seen:0}
  for(const line of lines){
    const dose=take.exec(line),span=duration.exec(line),stock=left.exec(line)
    const rest=/(?:打坐|入定|吐纳|静修|冥想|闭关)(?!的|时|前|法|姿势)/.exec(line)
    if(!dose&&!span&&!stock&&!rest)continue
    const at=Math.min(...[dose,span,stock,rest].filter(Boolean).map(m=>m.index))
    subjects=actorsBefore(line.slice(0,at),[player,...others],player,subjects)
    if(!subjects.includes(player)||/计划|准备|尝试|最多|至多|不超过|只需/.test(line))continue
    const deniesSit=rest&&negative.test(line.slice(0,rest.index))
    if(deniesSit&&sits.some(r=>r.meditateSeconds>0)&&!span&&!/不再|没有再|未再|尚未|未能|没能|打坐后/.test(line))
      return '主角已有实际打坐回执，不能记作未打坐。'
    if((span||rest)&&sits.length&&!negative.test(line.slice(0,(span??rest).index))){
      const chosen=select(sits,line,sitting)
      if(!chosen)return '主角打坐次数与实际回执不符。'
      if(span&&chosen[0]?.startTime){
        const value=number(span[1]),unit=({分钟:'分',刻钟:'刻',天:'日'})[span[2]]??span[2]
        const actual=chosen.reduce((n,r)=>n+r.meditateSeconds,0)
        if(Number.isSafeInteger(value)&&value>0&&计算时长(chosen[0].startTime,{duration:{value,unit}})!==actual)
          return '主角实际打坐时长为'+actual+'秒，与叙述不符。'
      }
    }
    if(!pills.length||!dose&&!stock)continue
    const kind=pillLabel(line)
    const named=pills.filter(x=>x.name&&line.includes(x.name))
    const applicable=named.length?named:kind?pills.filter(x=>x.kind?.endsWith(kind)):pills
    if(dose){
      const denied=negative.test(line.slice(0,dose.index))
      if(!applicable.length&&!denied)return '主角实际服用丹药与叙述品类不符。'
      const chosen=denied?applicable:select(pills,line,dosing)
      if(!chosen)return '主角服用丹药次数与实际回执不符。'
      if(!denied&&chosen.length===1&&!applicable.includes(chosen[0]))return '主角本次服用的丹药与实际回执不符。'
      const count=amount.exec(line.slice(dose.index,stock?.index))
      const matched=chosen.length?chosen.filter(p=>applicable.includes(p)):applicable.length===1?applicable:[]
      const paid=matched.reduce((n,p)=>n+p.count,0)
      if(matched.length&&(denied?(!count||number(count[1])===paid):count&&number(count[1])!==paid))
        return '主角实际服用'+paid+'枚，请按回执核对。'
      if(!denied)lastDose=matched.at(-1)
    }
    if(stock){
      const namedStock=kind||named.length||/丹药/.test(line)
      const sameStep=dose&&lastDose&&applicable.includes(lastDose)
      const item=sameStep?lastDose:namedStock?applicable.at(-1):/^(?:还剩|剩余|余下|尚余|仅余|剩下)/.test(line)?lastDose:undefined
      if(item&&item.remaining!==number(stock[1]))return '服用后丹药剩余数量与实际库存不符。'
    }
  }
}
