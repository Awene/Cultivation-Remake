import {characterTargets} from './action-intent.mjs'
import {handoverIntent} from './item-handover.mjs'
import {tradeIntent,tradeClaims,quantity,product} from './trade-intent.mjs'

const balance=(s,n)=>s.人物[n]?.持有?.灵石??0
const reject=message=>{throw Object.assign(Error(message),{code:'ACTION_DENIED'})}
const conflict=message=>{throw Object.assign(Error(message),{code:'RECEIPT_CONFLICT'})}
const interruptedPayment=/(?:拒收|拒绝|未能|暂缓|不足|不够|中断|暂停|拒领|不肯收)/
const total=orders=>orders.reduce((sum,r)=>sum+r.amount,0)

// 每个已接受的步骤消耗一笔授权，重放同一步已经在控制器命中缓存。
// 不依赖生成的 reason 或展示摘要。反向转账、漏填对象和同额多笔必须分开判断。
function remaining(intent,rows){
  const rest=intent.orders.slice()
  for(const row of rows){
    if(!row.delta)continue
    const i=rest.findIndex(o=>o.id===row.id&&o.amount===-row.delta&&(!o.goods||row.items.some(
      item=>item.name===o.goods.name&&item.units===o.goods.units&&(!o.goods.mark||item.description?.includes(o.goods.mark)))))
    if(i<0)reject('请逐笔核对收款人、方向、金额和物品交割，已完成的付款不能重复提交。')
    rest.splice(i,1)
  }
  return rest
}

function identity(save,name){
  return name?(save.人物[name]?.人物ID??null):null
}
function authorize({name,initial,player,input,before,args},prior){
  if(name!=='change_assets')return
  const plan=tradeIntent(input,initial,player)
  if(!plan)return
  if(plan.ambiguous)reject('收款人称呼对应多人，请先核实本人再付款。')
  if(plan.denied)reject('询价、假设或已取消的收付不授权交割。请保留原有钱物，必要时澄清。')
  if(!plan.orders.length||args.currency==null)return
  const id=identity(before,args.npcName)
  const order=remaining(plan,prior).find(o=>o.id===id&&o.amount===-args.currency)
  if(!order)reject('请核对本次 change_assets 的 npcName、灵石方向和金额，已撤回的付款不授权交割，不能改付他人或重复扣款。')
  if(args.items?.length&&!plan.shopping&&order.kind!=='pay'&&!handoverIntent(input,initial,player)?.orders.length)reject('纯灵石行动不得附带转移物品。')
}

function count(s,n,item){
  const bag=s.人物[n]?.持有
  if(item.gear)return bag?.装备?.[item.gear]?.物品ID===item.id?1:0
  return bag?.物品?.[item.id]??0
}
function assets(before,after,player,lines){
  const result=[],seen=new Set()
  for(const line of lines){
    if(!line.物品ID)continue
    const item={id:line.物品ID,gear:line.装备ID??null,ref:line.ref??null}
    const key=JSON.stringify([item.id,item.gear])
    if(seen.has(key))continue
    seen.add(key)
    const units=count(after,player,item)-count(before,player,item)
    if(units)result.push({...item,units,name:(after.物品库[item.id]??before.物品库[item.id])?.名称})
  }
  return result
}
function capture({name,args,before,after,player,receipt,initial,input},prior){
  if(name!=='change_assets')return
  const to=args.npcName??null,id=identity(before,to)
  const delta=balance(after,player)-balance(before,player)
  const bag=receipt.result.背包
  if(delta!==bag.灵石变化||to&&(!id||identity(after,to)!==id||balance(after,to)-balance(before,to)!==-delta))
    throw Error('双方的实际灵石变动与回执不符。')
  const items=assets(before,after,player,bag.明细)
  const intent=tradeIntent(input,initial,player)
  if(intent?.shopping&&intent.orders.length===1&&intent.requested.length===1&&delta<0){
    const request=intent.requested[0],inbound=items.filter(item=>item.units>0)
    if(!inbound.some(r=>r.name===request.name&&r.units===request.units&&
      (!request.mark||after.物品库[r.id]?.描述?.includes(request.mark))))
      reject('付款需要对应的实物交割。请核对展示引用、货名与数量。')
  }
  for(const item of items){
    const description=after.物品库[item.id]?.描述
    if(description&&intent?.requested?.some(x=>x.mark&&x.name===item.name))item.description=description
  }
  const row={step:args.step,panelId:receipt.panelId,id,to,delta,items}
  if(intent?.orders.some(o=>o.goods))remaining(intent,[...prior,row])
  return row
}
function soldUnits(text,item){
  if(!item.name)return
  const start=text.indexOf(item.name)
  if(start<0)return
  const n=/(\d+|[零一二两三四五六七八九十百千万亿]+)(?:件|份|个|枚|颗|张|瓶|把|本|只|块|套|柄|株|包|粒)[「“]?$/.exec(text.slice(0,start))
  return n&&quantity(n[1])
}
function inspect(proof,text,save){
  const {rows,intent,player}=proof
  const index=characterTargets(save,player)
  const names=[...index.keys()].filter(n=>text.includes(n))
  const paid=rows.filter(r=>r.delta<0),items=rows.flatMap(r=>r.items).filter(x=>x.units>0)
  const claims=tradeClaims(text,names,Object.values(save.物品库??{}).map(x=>x.名称).filter(n=>n&&text.includes(n)))
  // 每次核对独立分配回执。付款与收款可复述同一笔，明确“又”发生的动作必须另有交易。
  const described=new Set(),delivered=new Set()
  // 两笔同价或同名允许换序叙述，但不能跨笔移用金额和实物。
  let discarded=false,linked
  for(const {mark,name} of intent?.requested??[]){
    if(!mark)continue
    if(proof.variants?.some(v=>v.name===name&&!v.description.includes(mark)&&text.includes(v.description))&&
      !text.includes(mark))throw Error('叙述的商品特征与实际展示引用不一致。')
  }
  for(const c of claims){
    const target=c.income?rows.filter(r=>r.delta>0):c.who?paid.filter(r=>r.to===index.get(c.who)):paid
    if(c.denied){
      if(c.purchase?intent?.shopping&&items.length:target.length)throw Error('已有实际付款回执，叙述却否认了本次交割。')
      continue
    }
    if(intent?.denied&&(c.paid&&c.amount||c.delivered&&(product(c.text)||/成交|买下|买了|购得|购入/.test(c.text))))throw Error('本次收付未获授权，不能写成成交。')
    if(c.delivered&&intent?.shopping){
      if(!items.length)throw Error('正文成交缺少交割回执。')
      const claim=product(c.text)
      if(claim){
        const pool=linked?linked.flatMap(r=>r.items):items
        const received=pool.find(item=>item.name===claim.name&&item.units===claim.units&&
          (!claim.mark||!intent.requested.some(o=>o.name===claim.name&&o.mark)||item.description?.includes(claim.mark))&&
          (!c.paid||!c.amount||c.total||target.some(r=>-r.delta===c.amount&&r.items.includes(item)))&&
          (!c.additional||!delivered.has(item)))
        if(!received)throw Error('叙述的商品、数量或交割次数与实际收货不符。')
        delivered.add(received)
      }
      linked=undefined
      for(const item of items){
        const units=soldUnits(c.text,item)
        if(units&&!items.some(x=>x.name===item.name&&x.units===units))throw Error('交割的物品数量和叙述不一致。')
      }
    }
    if(!c.paid)continue
    if(c.discard&&!rows.length&&intent?.orders.length===1&&intent.orders[0].kind==='discard'){
      if(c.amount&&c.amount!==intent.orders[0].amount||discarded&&c.additional)
        throw Error('丢弃的灵石数量或次数与本轮授权不符。')
      discarded=true
      continue
    }
    if(c.discard&&target.length&&!target.some(r=>!r.id&&r.items.length===0))
      throw Error('实际是付款或转账，不能写成弃置灵石。')
    if(c.times>1&&target.length<c.times)throw Error('实际收款笔数少于叙述中的笔数。')
    if(!c.amount)continue
    const matched=c.total?target:target.filter(r=>Math.abs(r.delta)===c.amount&&
      (!c.discard||!r.id&&!r.items.length)&&(!c.additional||!described.has(r)))
    if(!matched.length||(c.total?target.reduce((s,r)=>s+Math.abs(r.delta),0)!==c.amount:matched.length<c.times))
      throw Error('叙述的收款人、笔数或灵石数与实际回执不符。')
    linked=!c.total&&!c.delivered&&!/分别/.test(c.text)&&matched.some(r=>r.items.length)?matched:undefined
    for(const row of c.total?matched:matched.slice(0,c.times))described.add(row)
  }
  return discarded
}

export const tradeRule={
  id:'trade',
  authorize,capture,
  plan({initial,input,save,player,summary,answer,interrupted,panels},rows){
    // 核对旧账时金额取自历史面板，answers 已检查本轮不再收付。
    if(answer?.payments&&!rows.length)return
    const intent=tradeIntent(input,initial,player)
    // 普通的单方补录沿用原有的双方引文校验和可重试流程。
    if(!rows.length&&!intent?.shopping&&!intent?.denied&&!intent?.orders.some(o=>o.kind!=='pay'))return
    const rest=intent?.orders.length?remaining(intent,rows):[]
    if(!interrupted&&intent?.confirmed&&!intent.shopping&&rest.length&&
      new Set(intent.orders.filter(o=>o.id).map(o=>o.id)).size>=2)
      throw Error('请按每位收款人核对 change_assets，双方收付尚未对齐。')
    // 分笔只成交一部分时，交接保留未付记录，正文可说明实际原因。不能按第一笔确认整轮。
    const missing=!interrupted&&rest.some(o=>o.kind==='transfer'&&intent.orders.filter(x=>x.id===o.id).length>1)&&
      !interruptedPayment.test(summary)
    const names=[...new Set([...rows.map(r=>r.to),...(intent?.orders??[]).map(o=>o.to)].filter(Boolean))]
    const balances=[player,...names].map(n=>[n,identity(save,n),balance(save,n)])
    const holdings=rows.flatMap(r=>r.items.map(item=>[item,count(save,player,item)]))
    const proof={player,intent,rows,balances,holdings,...(missing&&{unpaid:rest})}
    if(intent?.requested?.some(x=>x.mark)){
      proof.variants=Object.values(panels??{}).flatMap(p=>p?.data?.条目??[]).filter(row=>
        row?.定义?.描述?.length>=2&&intent.requested.some(o=>o.mark&&o.name===row.定义.名称))
        .map(row=>({name:row.定义.名称,description:row.定义.描述}))
    }
    inspect(proof,summary,save)
    return proof
  },
  story(proof,{text,save}){
    // 无工具的单方弃置必须先经过双引文与金额补录，再核对最终余额。
    if(proof.intent?.denied||!proof.rows.length&&proof.intent?.orders.length===1&&proof.intent.orders[0].kind==='discard')return
    inspect(proof,text,save)
    if(proof.unpaid?.length&&!interruptedPayment.test(text))throw Error('同一收款人的分笔付款尚未交齐，请核实未付项目和中断原因。')
  },
  check(proof,{save,memory,text}){
    const {player,rows,balances,holdings,intent}=proof
    if(!rows.length&&intent?.orders.length===1&&intent.orders[0].kind==='discard'){
      // 第一阶段漏掉的单方支出，仍允许既有双引文校录。不能以一份 OK 代替实际扣款。
      let discarded
      try{discarded=inspect(proof,text,save)}catch(error){conflict(error.message)}
      if(discarded&&balance(save,player)!==balances[0][2]-total(intent.orders))
        conflict('正文已丢弃灵石，实际余额未按同一笔扣除。')
    }else if(rows.length||intent?.denied){
      for(const [name,id,amount] of balances)if(identity(save,name)!==id||balance(save,name)!==amount)
        throw Error('回执对应人物或最终余额已变化，请核对收付。')
      for(const [item,n] of holdings)if(count(save,player,item)!==n)throw Error('交割后物品实例或数量已变化。')
    }
    if(intent?.denied){
      try{inspect(proof,text,save)}catch(error){conflict(error.message)}
    }
    for(const entry of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])])
      if(entry.summary)inspect(proof,entry.summary,save)
  }
}
