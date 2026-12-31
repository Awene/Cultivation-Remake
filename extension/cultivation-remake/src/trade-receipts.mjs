import {tradeIntent,tradeClaims,quantity,product} from './trade-intent.mjs'

const balance=(s,n)=>s.人物[n]?.持有?.灵石??0
const reject=message=>{throw Object.assign(Error(message),{code:'ACTION_DENIED'})}
const conflict=message=>{throw Object.assign(Error(message),{code:'RECEIPT_CONFLICT'})}
const total=orders=>orders.reduce((sum,r)=>sum+r.amount,0)

// 每个已接受的步骤消耗一笔授权，重放同一步已经在控制器命中缓存。
// 不依赖生成的 reason 或展示摘要。反向转账、漏填对象和同额多笔必须分开判断。
function remaining(intent,rows){
  const rest=intent.orders.slice()
  for(const row of rows){
    if(!row.delta)continue
    const i=rest.findIndex(o=>o.id===row.id&&o.amount===-row.delta)
    if(i<0)reject('请逐笔核对收款人、方向和金额，已完成的付款不能重复提交。')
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
  if(plan.denied)reject('询价、假设或已取消的收付不授权交割。请保留原有钱物，必要时澄清。')
  if(!plan.orders.length||args.currency==null)return
  const id=identity(before,args.npcName)
  const order=remaining(plan,prior).find(o=>o.id===id&&o.amount===-args.currency)
  if(!order)reject('请核对本次 change_assets 的 npcName、灵石方向和金额，不能改付他人或重复扣款。')
  if(args.items?.length&&!plan.shopping&&order.kind!=='pay')reject('纯灵石行动不得附带转移物品。')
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
function capture({name,args,before,after,player,receipt,initial,input}){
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
    if(!inbound.some(r=>r.name===request.name&&r.units===request.units))
      reject('付款需要对应的实物交割。请核对展示引用、货名与数量。')
  }
  return {step:args.step,panelId:receipt.panelId,id,to,delta,items}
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
  const names=Object.keys(save.人物).filter(n=>n!==player&&text.includes(n)).sort((a,b)=>b.length-a.length)
  const paid=rows.filter(r=>r.delta<0),items=rows.flatMap(r=>r.items).filter(x=>x.units>0)
  const claims=tradeClaims(text,names)
  let discarded=false
  for(const c of claims){
    const target=c.income?rows.filter(r=>r.delta>0):c.who?paid.filter(r=>r.to===c.who):paid
    if(c.denied){
      if(target.length)throw Error('已有实际付款回执，叙述却否认了本次交割。')
      continue
    }
    if(intent?.denied&&c.amount&&(c.paid||c.delivered))throw Error('本次收付未获授权，不能写成成交。')
    if(c.delivered&&intent?.shopping){
      if(!items.length)throw Error('正文成交缺少交割回执。')
      const claim=product(c.text)
      if(claim&&!items.some(item=>item.name===claim.name))throw Error('叙述的商品与实际交割物不符。')
      for(const item of items){
        const units=soldUnits(c.text,item)
        if(units&&units!==item.units)throw Error('交割的物品数量和叙述不一致。')
      }
    }
    if(!c.paid)continue
    if(!c.income&&!rows.length&&intent?.orders.length===1&&intent.orders[0].kind==='discard'){
      if(c.amount===intent.orders[0].amount)discarded=true
      continue
    }
    if(c.times>1&&target.length<c.times)throw Error('实际收款笔数少于叙述中的笔数。')
    if(!c.amount)continue
    if(!target.length||c.total&&target.reduce((s,r)=>s+Math.abs(r.delta),0)!==c.amount||
      !c.total&&target.filter(r=>Math.abs(r.delta)===c.amount).length<c.times)
      throw Error('叙述的收款人、笔数或灵石数与实际回执不符。')
  }
  return discarded
}

export const tradeRule={
  id:'trade',
  authorize,capture,
  plan({initial,input,save,player,summary,answer,interrupted},rows){
    // 核对旧账时金额取自历史面板，answers 已检查本轮不再收付。
    if(answer?.payments&&!rows.length)return
    const intent=tradeIntent(input,initial,player)
    // 普通的单方补录沿用原有的双方引文校验和可重试流程。
    if(!rows.length&&!intent?.shopping&&!intent?.denied&&!intent?.orders.some(o=>o.kind!=='pay'))return
    const rest=intent?.orders.length?remaining(intent,rows):[]
    if(!interrupted&&intent?.confirmed&&!intent.shopping&&rest.length&&
      new Set(intent.orders.filter(o=>o.id).map(o=>o.id)).size>=2)
      throw Error('请按每位收款人核对 change_assets，双方收付尚未对齐。')
    const names=[...new Set([...rows.map(r=>r.to),...(intent?.orders??[]).map(o=>o.to)].filter(Boolean))]
    const balances=[player,...names].map(n=>[n,identity(save,n),balance(save,n)])
    const holdings=rows.flatMap(r=>r.items.map(item=>[item,count(save,player,item)]))
    const proof={player,intent,rows,balances,holdings}
    inspect(proof,summary,save)
    return proof
  },
  story(proof,{text,save}){
    if(!proof.intent?.denied)inspect(proof,text,save)
  },
  check(proof,{save,memory,text}){
    const {player,rows,balances,holdings,intent}=proof
    if(!rows.length&&intent?.orders.length===1&&intent.orders[0].kind==='discard'){
      // 第一阶段漏掉的单方支出，仍允许既有双引文校录。不能以一份 OK 代替实际扣款。
      if(inspect(proof,text,save)&&balance(save,player)!==balances[0][2]-total(intent.orders))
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
