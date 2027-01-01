import {transferFrames,characterTargets,occurrences} from './action-intent.mjs'
import {quantity} from './trade-intent.mjs'

const give=/交给|交予|转交|送给|还给|递给|赠给|交还|交到|转给|给了?|递了?/
const take=/收取|收回|收下|收到|收了|接到|接过|拿到/
const keep=/留下|留给自己|留在|留着|不交|收回成命|自己保管|放回/
const declined=/(?:没|未|不|(?<!分)别|拒绝)(?:曾|有|再|肯|愿|要|打算|能|会)?(?:给|转交|交|还给|递|送|收|接|拿到)/
const inactive=/打算|准备|佯装|想要|本来|下次|说过|说他|说她|答应以后|打比方/
const unitsBefore=s=>/([零一二两三四五六七八九十百千万亿\d]+)(?:件|份|个|枚|颗|张|瓶|把|本|只|块|套|柄|株|包|粒)[「“『"]?$/.exec(s)?.[1]
const reject=message=>{throw Object.assign(Error(message),{code:'ACTION_DENIED'})}
const groupByName=(save,text)=>{
  const groups=new Map()
  for(const [item,def] of Object.entries(save.物品库??{})){
    if(!def.名称||!text.includes(def.名称))continue
    if(!groups.has(def.名称))groups.set(def.名称,[])
    groups.get(def.名称).push({item,description:def.描述})
  }
  return groups
}
export function sharedMark(desc,other,text){
  for(let size=Math.min(desc.length,8);size>=2;size--){
    for(let i=0;i+size<=desc.length;i++){
      const mark=desc.slice(i,i+size)
      if(!other.includes(mark)&&text.includes(mark))return mark
    }
  }
}


// 只把有动作和物品的同一事件配成一笔。金额、话语中的要求和过去的交割不授予当前物品。
export function handoverIntent(input,save,player,narration=false){
  const groups=groupByName(save,input)
  if(!groups.size)return
  const index=characterTargets(save,player)
  const names=[...index.keys()].filter(n=>input.includes(n))
  const labels=[...groups.keys()].sort((a,b)=>b.length-a.length)
  const orders=[]
  let constrained=false,lastPerson,lastMove
  for(const frame of transferFrames(input,player,names)){
    const {actor,delegate,mode,undo,retain}=frame
    if(retain)continue
    const s=frame.text.replace(/\s/g,'')
    const items=occurrences(s,labels)
    const direct=frame.direct.replace(/\s/g,'')
    const who=occurrences(direct,names)
    // 只有连续列名且明示均分，才把一份数量分给每位收件人。见证人、转告对象不分摊。
    const joint=who.length>1&&who.slice(1).every((x,i)=>/^(?:和|及|与|跟|、|以及)$/.test(direct.slice(who[i].at+who[i].label.length,x.at)))&&
      /^(?:各|每人|一人)/.test(direct.slice(who.at(-1).at+who.at(-1).label.length))
    const distribution=joint&&/各得|每人得/.test(direct)&&!narration&&lastMove==='allocate'
    const transfer=give.exec(direct)||distribution,accept=take.exec(direct)
    if(!narration&&mode==='act'&&actor==='self'&&/分出|分给|分配/.test(direct))lastMove='allocate'
    const specified=who.at(-1)?.label
    const destination=specified??(/(?:给|交给|递给|送给)(?:了)?(?:她|他|对方)/.test(direct)?lastPerson:undefined)
    if(!narration&&undo&&orders.at(-1)?.event===undo){orders.pop();continue}
    if(!narration&&mode==='cancel'&&orders.length&&/(?:上一|最后一)(?:次|件|笔|项)/.test(direct)&&
      !/灵石|付款|转账/.test(direct)&&lastMove==='goods'){orders.pop();continue}
    if(!narration&&mode==='act'&&/灵石|付款|转账/.test(direct))lastMove='money'
    if(!narration&&lastMove==='goods'&&frame.correction==='replace'&&orders.length&&!items.length&&transfer&&specified&&!/灵石|款|钱/.test(s)){
      if(mode==='act'&&actor!=='other'&&!delegate){
        const key=index.get(specified)
        orders.at(-1).id=key?save.人物[key].人物ID:null
      }
      continue
    }
    if(!narration&&mode==='act'&&actor!=='other'&&specified&&!delegate)lastPerson=specified
    if(!items.length){
      // 补正只修改上一笔同类动作。仍按最后的明确数量，不得改动另一笔灵石。
      if(!narration&&lastMove==='goods'&&mode==='act'&&actor!=='other'&&!delegate&&
        frame.correction==='replace'&&orders.length){
        const token=unitsBefore(s)
        if(token)orders.at(-1).units=quantity(token)
      }
      continue
    }
    const negative=declined.test(direct)||keep.test(direct)||mode==='negative'||mode==='cancel'
    if(!transfer&&!accept&&!negative){
      if(!narration&&/(?:(?:交|送|还|递)给|给了|转交)/.test(s))constrained=true
      continue
    }
    if(!narration)constrained=true
    if(mode==='reported'||mode==='conditional'||inactive.test(direct)||!narration&&delegate)continue
    // 叙述中“甲收下”与“你交给甲”同向。玩家下令“甲将物品给我”不能凭空代甲操作。
    const byOther=actor==='other'&&!narration&&!distribution
    if(byOther)continue
    const inbound=transfer?/(?:给|交到)(?:了)?(?:我|你|主角|本人)(?:手|怀|$|[一二两三四五六七八九十\d])/.test(direct):
      !specified||/^(?:我|你|主角|本人|从|由)/.test(direct)
    const key=index.get(destination)
    const id=key?save.人物[key].人物ID:null
    for(const {label,at} of items){
      const n=unitsBefore(s.slice(0,at))
      const units=n?quantity(n):undefined
      if(!narration&&(negative||frame.correction==='replace')){
        const i=orders.findLastIndex(x=>x.name===label&&(!negative||!destination||id===x.id))
        if(i>=0)orders.splice(i,1)
      }
      if(!narration&&negative)continue
      if(!transfer&&!accept)continue
      const variants=groups.get(label),marked=variants.filter(v=>v.description&&
        (s.includes(v.description)||variants.length>1&&sharedMark(v.description,variants.filter(x=>x!==v).map(x=>x.description).join('，'),s)))
      const available=narration?[]:variants.filter(x=>{
        const held=save.人物[inbound?key:player]?.持有
        return held?.物品?.[x.item]>0||Object.values(held?.装备??{}).some(r=>r.物品ID===x.item)
      })
      const ids=(marked.length?marked:available.length?available:variants).map(x=>x.item)
      // “店主”等未登记称呼仅可回指本次唯一的已在册交付约定，不覆盖显式人物或同名冲突。
      const quests=destination||inbound||!/(?:委托|交差|交货|交付|报酬)/.test(input)?[]:
        Object.values(save.历练??{}).filter(q=>q.人物ID&&q.目标?.includes(label)&&save.人物[q.委托方]?.人物ID===q.人物ID)
      const recipient=quests.length===1?quests[0].人物ID:id
      lastMove='goods'
      const recipients=joint&&!inbound?[...new Set(who.map(p=>save.人物[index.get(p.label)]?.人物ID??null))]:[recipient]
      for(const target of recipients)orders.push({event:frame.direct,name:label,ids,id:target,inbound,units,negative,
        additional:/再次|又(?:把|将|交|收|给|送)|第二(?:次|回)/.test(s)})
    }
  }
  if(constrained||orders.length)return {orders}
}

function transfers(name,args){
  if(name==='manage_inventory')return (args.actions??[]).map((a,i)=>({...a,i})).filter(a=>a.op==='交给'||a.op==='收取')
  if(name==='change_assets'&&args.npcName)return (args.items??[]).map((a,i)=>({...a,i,npcName:args.npcName,op:a.action==='获得'?'收取':'交给'}))
  return []
}
const bag=(save,key)=>save.人物[key]?.持有
const stock=(save,key,r)=>r.gear?Number(bag(save,key)?.装备?.[r.gear]?.物品ID===r.item):bag(save,key)?.物品?.[r.item]??0
function consume(intent,rows){
  if(!intent)return
  const remaining=intent.orders.map(o=>({...o}))
  for(const r of rows){
    const i=remaining.findIndex(o=>o.id&&o.id===r.id&&o.inbound===r.inbound&&o.ids.includes(r.item)&&
      (o.units==null||o.units>=r.units))
    if(i<0)reject('物品交割未获授权，请逐件核对目标、方向、物品和数量。')
    const slot=remaining[i]
    if(slot.ids.length>1)reject('同名物品无法唯一识别，请先核实具体物品。')
    if(slot.units==null||slot.units===r.units)remaining.splice(i,1)
    else slot.units-=r.units
  }
  return remaining
}
function capture({name,args,initial,before,after,player,input,receipt},prior){
  if(name==='manage_quest'&&args.op==='交付'){
    // 自动交付不另调背包工具。读取该步双方的真实增减，不能把整轮的变化重复记作交货。
    const q=before.历练?.[args.title],key=q?.委托方,id=q?.人物ID
    if(!id||before.人物[key]?.人物ID!==id)return
    const moved=[]
    for(const item of Object.keys(bag(before,player)?.物品??{})){
      const units=stock(before,player,{item})-stock(after,player,{item})
      if(units>0&&stock(after,key,{item})-stock(before,key,{item})===units)
        moved.push({panelId:receipt.panelId,key,id,item,name:before.物品库[item].名称,units,inbound:false})
    }
    return moved.length?moved:undefined
  }
  const actions=transfers(name,args)
  if(!actions.length)return
  const rows=[]
  for(const a of actions){
    const line=receipt.result.背包.明细[a.i]
    const inbound=a.op==='收取',key=a.npcName,id=before.人物[key]?.人物ID
    const gear=line?.装备ID
    const item=gear?bag(before,inbound?key:player)?.装备?.[gear]?.物品ID:line?.物品ID
    const units=a.quantity??1
    if(!id||!item||!Number.isSafeInteger(units)||units<=0||gear&&units!==1||
      a.id&&a.id!==(gear??item)||a.ref&&a.ref!==line.ref)reject('物品交割回执缺少真实对象或实例。')
    const r={panelId:receipt.panelId,id,key,item,name:before.物品库[item].名称,units,inbound,...(gear&&{gear})}
    if(!gear){
      const earlier=rows.filter(x=>!x.gear&&x.item===item)
      const delta=xs=>xs.reduce((sum,x)=>sum+(x.inbound?1:-1)*x.units,0)
      // 同一步可以先采集、再给出、再丢弃。只消费本行之前同一物品的实际明细。
      const lines=receipt.result.背包.明细
      const index=lines.findLastIndex((x,i)=>i<a.i&&!x.装备ID&&x.物品ID===item)
      const previous=lines[index]
      const wasInbound=args.actions?args.actions[index]?.op==='收取':args.items[index]?.action==='获得'
      const value=previous?.剩余??(wasInbound?previous?.转入后:previous?.转出后)
      const mine=(value??stock(before,player,r)+delta(earlier))+(inbound?units:-units)
      const theirs=stock(before,key,r)-delta(earlier.filter(x=>x.id===id))+(inbound?-units:units)
      if(line.转出后!==(inbound?theirs:mine)||line.转入后!==(inbound?mine:theirs))
        reject('双方物品变化与交割明细不符。')
    }
    rows.push(r)
  }
  for(const r of rows){
    const moved=rows.filter(x=>x.id===r.id&&x.gear===r.gear&&x.item===r.item)
      .reduce((sum,x)=>sum+(x.inbound?-1:1)*x.units,0)
    const last=receipt.result.背包.明细.findLast(x=>x.物品ID===r.item&&!x.装备ID)
    const lastIndex=receipt.result.背包.明细.indexOf(last)
    const toPlayer=args.actions?args.actions[lastIndex]?.op==='收取':args.items[lastIndex]?.action==='获得'
    const end=last?.剩余??(toPlayer?last?.转入后:last?.转出后)
    if(!r.gear&&end!=null&&stock(after,player,r)!==end)reject('交割后玩家实际持有与物品回执不符。')
    if(stock(after,r.key,r)-stock(before,r.key,r)!==moved)reject('收件人物品与实际交割回执不符。')
  }
  const intent=handoverIntent(input,initial,player)
  if(!intent&&/(?:只|仅)(?:付|交|给|转).{0,15}灵石/.test(input)&&
    !/买|卖|购|换|交货|交差|交付|委托/.test(input))reject('仅授权灵石收付，不能附加物品交割。')
  consume(intent,[...prior.flat(),...rows])
  return rows
}
const incompleteReason=/(?:拒收|拒绝|不肯|未能|(?:没(?:有)?|未|暂不)(?:收(?:回|取|下|到)?|交|给|递|接)|不足|不够|中断|只收|只交|只给|部分|尚欠)/
const allDelivered=/(?:全(?:部|数)|尽数|悉数|都已).{0,8}(?:交|给|收)|(?:交|收).{0,8}(?:全部|齐了|完毕)/
function inspect({rows,player,history,incomplete},text,save){
  if(incomplete&&allDelivered.test(text)&&!incompleteReason.test(text))
    throw Error('物品尚未交齐，不能将部分交割写作全部完成。')
  const claims=handoverIntent(text,save,player,true)?.orders??[]
  const used=new Set()
  for(const c of claims){
    if(!c.id)continue
    const actual=history??rows
    const matches=actual.filter(r=>r.id===c.id&&r.inbound===c.inbound&&c.ids.includes(r.item)&&(!c.additional||!used.has(r)))
    const one=matches.find(r=>c.units==null||r.units===c.units)
    const hits=one?[one]:matches.length&&matches.every(r=>r.item===matches[0].item)&&
      matches.reduce((sum,r)=>sum+r.units,0)===c.units?matches:[]
    if(c.negative?hits.length:!hits.length)throw Error('物品交接的收件人、物品或数量与实际回执不符。')
    for(const hit of hits)used.add(hit)
  }
}
// 同一回执投影到恢复草稿和正式候选。重试时按面板重新生成，不能把旧行再追加一次。
function project({rows},{panels}){
  const byPanel=new Map()
  for(const {panelId,key,...row} of rows){
    if(!byPanel.has(panelId))byPanel.set(panelId,[])
    byPanel.get(panelId).push(row)
  }
  for(const [id,items] of byPanel)panels[id].handovers=items
}
export const handovers={
  id:'handovers',capture,
  plan({initial,save,input,summary,player,answer,interrupted},batches){
    const rows=batches.flat(),history=answer?.handovers
    const intent=handoverIntent(input,initial,player)
    if(!rows.length&&!history&&!intent)return
    // 每步已校验不得超支。交接时反向核对尚未兑现的明确承诺，避免只交一半也写成全部完成。
    const pending=history?[]:consume(intent,rows)?.filter(o=>o.id&&o.units>0&&o.ids.length===1)
    const partial=interrupted||incompleteReason.test(summary)
    if(history&&rows.length)reject('核对收件记录不能重新转交物品。')
    const proof={rows,player,history,...(pending?.length&&{incomplete:true,partial:!!partial}),stocks:rows.map(r=>[stock(save,player,r),stock(save,r.key,r)])}
    inspect(proof,summary,save)
    return proof
  },
  story(proof,{text,save}){
    inspect(proof,text,save)
    if(proof.incomplete&&!proof.partial&&!incompleteReason.test(text))
      throw Error('尚有未完成的物品交割，须按物品、收件人和数量补齐或说明中断原因。')
    if(proof.history?.some(r=>!text.includes(r.name)))throw Error('复述交接时漏掉了被问到的物品。')
  },
  check(proof,{save,memory}){
    for(const [i,r] of proof.rows.entries()){
      const [mine,theirs]=proof.stocks[i]
      if(save.人物[r.key]?.人物ID!==r.id||stock(save,proof.player,r)!==mine||stock(save,r.key,r)!==theirs)
        throw Error('物品交割后收件人或双方持有数量与实际记录不符。')
    }
    for(const event of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])])
      if(event.summary)inspect(proof,event.summary,save)
  },
  snapshot:project,publish:project
}
