import { 到期委托 } from '../lib/quests/tools.mjs'
import { 标准 } from '../lib/inventory/generate.mjs'
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { chineseNumber } from './companion-actions.mjs'
import { designatedMark } from './quest-delivery.mjs'
import {questOrder,authorizeQuest,checkQuestObject,verifyReward,pickupLimit,checkPickup,verifyPickup} from './quest-receipts.mjs'
import { turnFacts } from './turn-facts.mjs'
import { guClaims } from './gu-receipts.mjs'
import { handovers, sharedMark } from './item-handover.mjs'
import { tradeRule } from './trade-receipts.mjs'
import { bindingRule } from './fact-bindings.mjs'
import { authorizeNoncombat } from './noncombat-intent.mjs'
import { gameplayRule } from './gameplay-receipts.mjs'
import { messages } from './turn-messages.mjs'
import { answers } from './turn-answers.mjs'
import { acquaintance,combat,companionAnswers } from './turn-encounters.mjs'

// 只有明确的当轮行动才补充“不能漏做”的条件。口语识别不负责授权、建档或结算。
export function actionText(input){
  return input.replace(/[“「『"][^”」』"\n]*[”」』"]/g,(s,i)=>/(?:叫|名为|称为|名字是)$/.test(input.slice(0,i))?s:'')
    .split(/[。；！\n]/).filter(s=>!/[?？]|假如|如果|要是|能否|是否|听说|据说|回忆|上次|打算以后|考虑|想象|本来|原本|本打算|打消念头/.test(s))
    .flatMap(s=>s.split(/[，,]/)).filter(s=>!/(?:暂?不|别|没|尚未|拒绝|取消|禁止|无需)(?:再|要|能|想|去|准|曾|会|打算)?(?:接|收|捡|拿|拾|交|办|放|结|切磋|比试|出手|打|记|取|捡|与|和|把|给|付)/.test(s))
    .join('，')
}

const held=(s,n,id)=>s.人物[n]?.持有?.物品?.[id]??0
const money=(s,n)=>s.人物[n]?.持有?.灵石??0
const digest=value=>hashText(标准(value))
const goods=(s,n)=>Object.keys(s.人物[n].持有.物品??{}).filter(id=>held(s,n,id)>0)
const accounted=(s,player,client,ids)=>digest([player,client].filter(Boolean).map(n=>[
  s.人物[n]?.人物ID,money(s,n),ids.map(id=>[id,held(s,n,id),s.物品库[id]?.名称,s.物品库[id]?.描述])]))
const questState=(s,titles,expired=[])=>digest(titles.map(title=>expired.includes(title)?
  [null,'逾期']:[s.历练?.[title],s.委托结案?.[title]]))
const wallets=s=>digest(Object.entries(s.人物).map(([n,p])=>[n,p.持有?.灵石,p.持有?.物品]).sort(([a],[b])=>a.localeCompare(b)))
const payment=({amount})=>amount==null?undefined:/^\d/.test(amount)?Number(amount):chineseNumber(amount)
const pickup=/(?:拾起|捡起|拿起|收下|拾取|捡到|拿走|获得|取走|收好|收入囊中)/
const accept=/(?:我|主角|你|当场|正式|决定|^|，)(?:已经|正式|就|当场|已)?(?:接下|接取|接受|接了)(?:了|这|那|份|个|项|笔|桩|一|此){0,5}(?:委托|任务|悬赏|差事)|我(?:正式)?接单|(?:委托|任务|差事)我(?:正式)?接了/
const paid=/(?:委托|任务|悬赏|差事)(?:已(?:经)?|到此|正式|就此|至此|圆满)?(?:结束|结清|结案|交付)/
const declined=/拒绝(?:了)?(?:委托|交付|接取)|(?:未能|无法|不能)(?:接取|交付)/

function pairRequest(text){
  if(!pickup.test(text))return
  const name=/(?:都叫|同名为|均叫|均名为|都名为|名字是|都称为)[“「『"]([^”」』"\n]{1,48})[”」』"]/.exec(text)?.[1]
    ??/(?:两|二|2)[块件枚把张柄颗本只个份]同名的?([\p{L}\d]{2,24})(?=，|$)/u.exec(text)?.[1]
  if(!name || !/(?:两|二|2)[块件枚把张柄颗本只个份]|另一/.test(text))return
  const pair=/一([块件枚把张柄颗本只个份])(?:刻有|刻着|刻|印有|印着|标有|写着|是|为|带有|带)?([^，。；]{1,12})，另(?:外)?一\1(?:刻有|刻着|刻|印有|印着|标有|写着|是|为|带有|带)?([^，。；]{1,12})/.exec(text)
  const inline=/，([\p{L}\d]{1,12})一([块件枚把张柄颗本只个份])、([\p{L}\d]{1,12})一\2/u.exec(text)
  return {name,marks:pair?[pair[2],pair[3]]:inline?[inline[1],inline[3]]:[]}
}

// 依据这一步之前的背包给出差额，登记物品与真正入包分开。只给提示，不能替模型执行。
export function pairCue(intent,initial,save,player,step){
  const pair=pairRequest(intent)
  if(!pair || pair.marks.length!==2 || pair.marks[0]===pair.marks[1])return
  const defs=Object.entries(save.物品库).filter(([,x])=>x.名称===pair.name)
  const missing=pair.marks.filter(m=>!defs.some(([id,x])=>x.描述?.includes(m) && held(save,player,id)>held(initial,player,id)))
  if(!missing.length)return
  const [mark]=missing
  const defined=defs.filter(([,x])=>x.描述?.includes(mark))
  const fields=JSON.stringify({step,form:'杂物',name:pair.name,description:mark,origin:'探索'})
  const tool=defined.length===1?'manage_inventory step='+step+' 获得 id='+defined[0][0]+'，填 origin':
    '若为新杂物，单独调用 generate_item '+fields
  return '物品交易，待入包 '+JSON.stringify(missing)+'。'+tool+'，每种一件。'
}

const ownedNamed=(save,player,name)=>digest(goods(save,player)
  .filter(id=>save.物品库[id]?.名称===name).sort().map(id=>[id,held(save,player,id)]))
const turnEvents=memory=>[...(memory?.newEvents??[]),...(memory?.updatedEvents??[])]
const pairedItems={
  id:'pairedItems',
  capture({receipt,name,after,before,initial,intent,player,input}){
    const rows=receipt.result.背包?.明细
    if(!rows?.length)return
    const pair=pairRequest(intent)
    const limit=pickupLimit(input,player,Object.keys(before.人物))
    if((pair||limit) && ['generate_item','manage_inventory','change_assets'].includes(name)){
      for(const {物品ID:id} of rows){
        const item=after.物品库[id]
        checkPickup(limit,item,held(after,player,id)-held(initial,player,id))
        if(!item||!pair)continue
        if(item.名称!==pair.name && (item.名称.includes(pair.name) || pair.marks.some(m=>item.名称.includes(m))))
          throw Error('沿用同名「'+pair.name+'」，区别只写 description，请重试本步。')
        if(item.名称!==pair.name)continue
        const marks=pair.marks.filter(m=>item.描述?.includes(m))
        const prior=goods(after,player).filter(k=>k!==id && after.物品库[k]?.名称===pair.name && held(after,player,k)>held(initial,player,k))
        if(!item.描述?.trim() || held(after,player,id)-held(initial,player,id)>1 ||
            pair.marks.length && marks.length!==1 || prior.length>1 ||
            prior.some(k=>marks.some(m=>after.物品库[k].描述?.includes(m))))
          throw Error('按各自特征填写 description，每种仅一件，请重试本步。')
      }
    }
    return rows.map(x=>x.物品ID).filter(Boolean)
  },
  plan({input,intent,summary,player,initial,save,interrupted},rows){
    const {untouched,only}=pickupLimit(input,player,Object.keys(initial.人物))??{}
    if(untouched){
      const balance=ownedNamed(initial,player,untouched)
      if(ownedNamed(save,player,untouched)!==balance)throw Error('已指定不取，该物品的持有记录不应改变。')
      return {untouched,player,balance}
    }
    if(interrupted||/(?:未能|无法|不能)(?:拾取|找到|取得|捡起)/.test(summary))return
    const request=pairRequest(intent)
    if(only&&!request){
      const ids=[...new Set(rows.flat())].filter(id=>only.endsWith(save.物品库[id]?.名称)&&held(save,player,id)>held(initial,player,id))
      if(ids.length>1)throw Error('只拿指定的一件物品，不能重复入包。')
      if(ids.length){
        const name=save.物品库[ids[0]].名称
        const proof={selected:only,name,ids,player,balance:accounted(save,player,null,ids)}
        verifyPickup(proof,summary)
        return proof
      }
      // 没有对应入袋回执时可以如实交代未取得，但交接、正文和事件均不能补写成到手。
      const proof={untouched:only,player,balance:ownedNamed(initial,player,only)}
      verifyPickup(proof,summary)
      return proof
    }
    if(!request)return
    const {name,marks}=request
    const ids=goods(save,player).filter(id=>save.物品库[id]?.名称===name && held(save,player,id)>held(initial,player,id))
    const actual=new Set(rows.flat())
    if(ids.length!==2 || ids.some(id=>!actual.has(id) || held(save,player,id)-held(initial,player,id)!==1) ||
      new Set(ids.map(id=>save.物品库[id].描述?.trim()).filter(Boolean)).size!==2 ||
      marks.some(mark=>ids.filter(id=>save.物品库[id].描述.includes(mark)).length!==1) ||
      marks.length && ids.some(id=>!marks.some(mark=>save.物品库[id].描述.includes(mark))))
      throw Error('两件「'+name+'」应各入袋一件，名称相同，区别写在 description，须有两个不同的物品 ID。')
    return {name,ids,player,marks,balance:accounted(save,player,null,ids)}
  },
  story(proof,{text}){
    verifyPickup(proof,text)
    const {marks,untouched,selected}=proof
    if(untouched||selected)return
    if(/(?:两件|两块|都|并|仍)(?:没有|未|没)(?:拿走|拾取|收下|取走|捡起)/.test(text))
      throw Error('正文与两件已入袋的物品冲突。')
    if(marks.length && marks.every(mark=>!text.includes(mark)) && !pickup.test(text))
      throw Error('正文缺少本次拾取或两件物品的区别。')
  },
  check(proof,{save,memory}){
    const {ids,player,balance,untouched}=proof
    for(const event of turnEvents(memory))verifyPickup(proof,event.summary??'')
    if(untouched){
      if(ownedNamed(save,player,untouched)!==balance)throw Error('已指定不取，该物品的持有记录不应改变。')
      return
    }
    if(accounted(save,player,null,ids)!==balance)throw Error('同名物品的实例、持有数或余额改变。')
  }
}

// 不靠同名猜物品。委托目标或玩家指定的交付部分与描述须能唯一对应。
function exchangeFor({initial,save,player,intent},q){
  if(!q.人物ID)return
  const client=q.委托方
  const target=intent.split(/[，,]/).find(s=>/交给|归还|交还|交出/.test(s))
  const goal=[q.目标,q.交付].join('，')
  // 已约定上交的种类和数量由委托工具逐项执行。这里补查尚未取得实物时接下的寻物约定。
  if(q.交物 || !target)return
  const grouped=new Map()
  for(const id of goods(initial,player)){
    const name=initial.物品库[id]?.名称
    if(!name || !goal.includes(name) && !target?.includes(name))continue
    if(!grouped.has(name))grouped.set(name,[])
    grouped.get(name).push(id)
  }
  const pairs=[]
  for(const [name,ids] of grouped){
    const explicit=designatedMark(target,name)
    if(explicit && goal.includes(explicit) && ids.filter(id=>initial.物品库[id]?.描述?.includes(explicit)).length!==1)
      throw Error('指定交付特征与现有实例不能唯一对应。')
    if(ids.length===1){
      const [id]=ids
      if(target.includes(name) && goal.includes(name) &&
          !(held(initial,player,id)>held(save,player,id) && held(save,client,id)>held(initial,client,id)))
        throw Error('缺少「'+name+'」交给委托人的实例记录。')
      continue
    }
    const descriptions=ids.map(id=>initial.物品库[id].描述??'')
    const marks=text=>descriptions.map((desc,i)=>sharedMark(desc,descriptions.filter((_,j)=>i!==j).join('，'),text))
    const wanted=explicit && goal.includes(explicit)?descriptions.map(d=>d.includes(explicit)?explicit:undefined):marks(target??'')
    const promised=marks(goal)
    const unique=rows=>rows.filter(Boolean).length===1?rows.findIndex(Boolean):-1
    const wantedId=unique(wanted),promisedId=unique(promised)
    const chosen=wantedId<0?promisedId:wantedId
    if(chosen<0 && /只把|仅把|只交|只将|只给|留在|留下|保留/.test(intent))
      throw Error('同名物品缺少能唯一识别的交付特征，请核对原约定和物品描述。')
    if(chosen<0)continue
    if(promisedId>=0 && chosen!==promisedId)throw Error('指定实例与原委托目标不同，不能按原约交割。')
    const only=/只把|仅把|只交|只将|只给|留在|留下|保留/.test(intent)
    for(const [i,id] of ids.entries()){
      if(chosen!==i && !only)continue
      const n=Number(chosen===i)
      if(held(initial,player,id)-held(save,player,id)!==n || held(save,client,id)-held(initial,client,id)!==n)
        throw Error('请按原物品 ID 将指定的「'+name+'」交给委托人，其余按原意保留。')
    }
    if(only && ids.length===2){
      const kept=marks(intent)[1-chosen]
      if(kept)pairs.push({name,ids:[ids[chosen],ids[1-chosen]],given:wanted[chosen]??promised[chosen],kept})
    }
  }
  if(/只把|仅把|只交|只将/.test(target) && /留在|留下|保留/.test(intent) &&
      !grouped.size && !goods(initial,player).some(id=>held(initial,player,id)>held(save,player,id) &&
        held(save,client,id)>held(initial,client,id)))
    throw Error('指定交付物品未转移给原委托人。')
  return pairs.length?{client,clientId:q.人物ID,pairs}:null
}

const recallOnly=input=>/不再(?:次)?结算|只(?:是)?回忆|仅(?:仅)?回忆|不重复结算/.test(input)
function priorExchange({input,initial,previousPanels}){
  if(!recallOnly(input)||!/交给|交出|交还/.test(input)||!/留|剩/.test(input))return
  const exchanges=Object.values(previousPanels??{}).flatMap(p=>p?.type==='quest' && p.exchange?[p.exchange]:[])
    .filter(x=>initial.委托结案?.[x.title]==='已结清' && initial.人物[x.client]?.人物ID===x.clientId)
  return exchanges.length===1?exchanges[0]:undefined
}

const quests={
  id:'quests',
  authorize:authorizeQuest,
  capture({name,args,before,after,player,receipt,intent,initial,input}){
    if(name==='manage_inventory' && paid.test(intent) && args.actions?.length){
      const moves=args.actions.filter(a=>a.op==='交给' && a.kind==='物品')
      for(const q of Object.values(initial.历练??{})){
        if(q.人物ID && moves.some(a=>a.npcName===q.委托方 && q.目标.includes(initial.物品库[a.id]?.名称)))
          exchangeFor({initial,save:after,player,intent},q)
      }
    }
    if(name!=='manage_quest')return
    const {op,title}=args, q=before.历练?.[title]??after.历练?.[title]
    const {panelId}=receipt
    if(op==='交付')exchangeFor({initial,save:after,player,intent},q)
    if(op==='接取' && accept.test(intent)){
      checkQuestObject(intent,q)
      const amount=payment(questOrder(input,player,Object.keys(before.人物)))
      if(amount!=null && amount!==q.灵石)throw Error('接取报酬与原约定不同，请核对 terms.currency。')
    }
    return {op,title,panelId,q,
      income:money(after,player)-money(before,player),
      cost:q.人物ID?money(before,q.委托方)-money(after,q.委托方):0}
  },
  plan(ctx,steps){
    const {intent,summary,save,initial,player,interrupted}=ctx
    // 只在原交割确有依据且本轮明确追问时，把“委托已结清”读作旧事。
    const past=priorExchange(ctx)
    if(past && steps.length)throw Error('本轮仅回忆已有交割，不办理委托。')
    const expected=!interrupted && !declined.test(summary)
    const order=questOrder(ctx.input,player,Object.keys(initial.人物))
    const take=!past && (expected && order.take!==false && accept.test(intent) || accept.test(actionText(summary)))
    const deliver=!past && (expected && order.deliver!==false && paid.test(intent) || paid.test(actionText(summary)))
    const accepts=steps.filter(x=>x.op==='接取'), deliveries=steps.filter(x=>x.op==='交付')
    const binding=ctx.delivery
    if(binding&&!deliveries.some(x=>x.title===binding.title)&&
       (held(save,player,binding.id)!==held(initial,player,binding.id)||
        held(save,binding.client,binding.id)!==binding.previous))
      throw Error('尚无约定的交付回执，不能只交货不付酬。')
    if(take && !accepts.length)throw Error('接下委托须用 manage_quest 接取，填 step、title、terms{goal,delivery,currency}，私人另填 npcName。查询或写入记忆不能接单。')
    if(deliver && !deliveries.length)throw Object.assign(Error('委托结清须有 manage_quest 交付回执，达成或单独转账不能结案。'),{missingReceipt:'delivery'})
    const titles=[...new Set([...Object.keys(initial.历练??{}),...steps.map(s=>s.title)])]
    if(!titles.length)return
    const expired=ctx.expiredTitles??到期委托(save)
    for(const title of titles){
      if(!steps.some(s=>s.title===title) && !expired.includes(title) &&
          questState(initial,[title])!==questState(save,[title]))
        throw Error('原委托缺少变更回执，不能跳过或遗失。')
    }
    const ledger=questState(save,titles,expired)
    const amount=payment(order)
    const rows=steps.map(({op,title,panelId,q,income,cost})=>{
      const client=q.人物ID?q.委托方:null
      if(client && save.人物[client]?.人物ID!==q.人物ID)throw Error('私人委托须对应原出资人的人物 ID。')
      if(op==='接取' && take && accepts.length===1){
        if(/(?:他|她|对方)(?:给我|付我|支付)/.test(intent) && !client)throw Error('私人约定须填在场出资人 npcName。')
        const participants=Object.entries(initial.人物).filter(([name,p])=>p.人物ID && intent.includes(name))
        if(client && participants.length===1 && participants[0][1].人物ID!==q.人物ID)
          throw Error('请核对委托出资人的人物 ID。')
        if(/尚未找回|尚未交付|尚未完成/.test(intent) && save.历练?.[title]?.状态!=='进行中')
          throw Error('委托尚未完成，只接取，不能提前结算。')
      }
      const final=op==='交付'
      if(amount!=null && (final && deliver && deliveries.length===1 || op==='接取' && take && accepts.length===1) && amount!==q.灵石)
        throw Error('委托约定的灵石数与玩家所述不符。')
      if(final && (save.委托结案?.[title]!=='已结清'||save.历练?.[title]||
          income!==(q.灵石??0) || client && cost!==income))
        throw Error('交付须原委托结案，按约定金额核对双方收付。')
      const exchange=final?exchangeFor(ctx,q):null
      const ids=exchange?.pairs.flatMap(pair=>pair.ids)??[]
      if(exchange && deliveries.length===1 && !/另外|另付|另收|买|卖|打赏/.test(intent) &&
          (money(save,player)-money(initial,player)!==income || money(initial,client)-money(save,client)!==income))
        throw Error('交付与本轮收款不符，请检查是否重复发奖。')
      return {title,panelId,op,client,ids,exchange,...(op==='接取'&&{goal:q.目标}),reward:final?income:q.灵石??0,balance:accounted(save,player,client,ids)}
    })
    verifyReward(rows,summary)
    return {rows,player,titles,ledger}
  },
  story({rows},{text}){
    verifyReward(rows,text)
    if(rows.some(x=>x.op==='接取') && /(?:你|我)(?:并未|没有|拒绝)(?:接下|接取|接受)(?:这份)?委托/.test(text))
      throw Error('正文否认本次已接取的委托。')
    for(const {exchange} of rows)for(const pair of exchange?.pairs??[])checkDirection(pair,text)
  },
  check({rows,player,titles,ledger},{save,panels,memory}){
    if(questState(save,titles)!==ledger)throw Error('委托状态、约定或归档结果不符。')
    const events=turnEvents(memory)
    for(const event of events)verifyReward(rows,event.summary??'')
    for(const {panelId,client,ids,balance,exchange} of rows){
      for(const pair of exchange?.pairs??[])for(const event of events)checkDirection(pair,event.summary??'')
      if(panels[panelId]?.type!=='quest'||accounted(save,player,client,ids)!==balance)
        throw Error('委托记录、交付实例或双方收付与行动回执不符。')
    }
  },
  publish({rows},{panels}){
    for(const {exchange,panelId,title} of rows)if(exchange)
      panels[panelId].exchange={...structuredClone(exchange),title}
  }
}

function checkDirection({given,kept},text){
  if(!text.includes(given) && !text.includes(kept))return
  for(const line of text.split(/[，。！？；\n]/)){
    if(line.includes(given)===line.includes(kept) || /未|没|不|以为|误认/.test(line))continue
    if(line.includes(kept) && /交给|交回|交了|收了|收下|递给|给了我/.test(line) ||
       line.includes(given) && /你留|你手|自己留|仍在你|你还拿/.test(line))
      throw Error('正文中的交付和保留实例与实际交割相反。')
  }
}

// 只从本分支上次已核对的交付面板读事实，不能凭现持有人倒推历史。
const recall={
  id:'recall',
  plan(ctx){
    const {input,initial,save,plan}=ctx
    if(!recallOnly(input))return
    const balance=wallets(initial)
    if(wallets(save)!==balance)throw Error('仅回忆，不收付或转移物品。')
    const prior=priorExchange(ctx)
    if(prior && !plan.refs.characters?.some(r=>r.id===prior.clientId))
      throw Error('追问上次交割，请在 refs.characters 引用原委托人 '+prior.clientId+'。')
    const facts=prior?.pairs??[]
    return {balance,facts,askPay:/报酬|结清|赏金/.test(input)}
  },
  writer({facts}){
    return facts.map(x=>'上次交割「'+x.name+'」：交出'+x.given+'，自留'+x.kept+'，报酬已结清。答话中请逐一说出两种完整特征。')
  },
  story({facts,askPay},{text}){
    if(askPay && facts.length && /(?:未|没|尚欠|还欠)(?:有|曾)?(?:结清|付清|给钱|付钱|支付|付款)/.test(text))
      throw Error('正文否认已结清的报酬。')
    for(const pair of facts){
      if(!text.includes(pair.given)||!text.includes(pair.kept))throw Error('追问交出与自留的两件物品，正文未分别交代。')
      checkDirection(pair,text)
    }
  },
  check({balance},{save}){
    if(wallets(save)!==balance)throw Error('回忆不能改变物品归属或灵石。')
  }
}

// 旧草稿中仍可能保存 payouts。新局的收付按 trade 域逐笔校验，同一笔授权只解释一次。
const payouts={
  id:'payouts',
  plan(){},
  check(balances,{save}){
    for(const [name,id,amount] of balances){
      if((save.人物[name]?.人物ID??null)!==id||money(save,name)!==amount)
        throw Error('请按每位收款人核对 change_assets，双方收付尚未对齐。')
    }
  }
}

// 即使玩家没有预先指明成功，主线也不能凭空宣布已有结构化结果。
const claims={
  id:'claims',
  authorize:authorizeNoncombat,
  capture({name,args}){
    if(name==='manage_quest')return args.op
  },
  plan(ctx,operations){
    const {battle,initial,save,input}=ctx
    const readOnly=/(?:不|别)(?:拾取|拿走|取走|捡起)/.test(input) && /不(?:办理)?(?:交差|交付|收款)/.test(input)
    if(readOnly && (operations.length || wallets(initial)!==wallets(save)))throw Error('本轮明确不取物、不交割，不能改变委托或持有。')
    return {battle:!!battle,accepted:operations.includes('接取'),delivered:operations.includes('交付'),past:!!priorExchange(ctx),readOnly:readOnly?wallets(initial):null}
  },
  story({battle,accepted,delivered,past},{text}){
    const action=actionText(text)
    if(!past && !accepted && /你(?:当场|正式|就此|已)?(?:接下|接取|接受)了?(?:这|那|一|个|份|项|桩){0,4}委托/.test(action))
      throw Error('正文写成接取，但本轮没有委托回执。')
    if(!past && !delivered && /(?:你|双方)(?:当场|正式|就此|已)?结清了?(?:这|那|一|个|份|项|桩){0,4}委托/.test(action))
      throw Error('正文写成结清，但本轮没有交付回执。')
    if(!battle && /你(?:和|与|们|俩)/.test(action) && /(?:切磋|交手|交锋|打完)了(?:一|两|[二三四五六七八九十\d]+)(?:轮|回合)/.test(action))
      throw Error('正文已写交锋，缺少战斗回执。')
  },
  check({readOnly},{save}){
    if(readOnly && wallets(save)!==readOnly)throw Error('未取物分支不能补录收付。')
  }
}

export const requirements=[answers,messages,acquaintance,companionAnswers,combat,pairedItems,quests,recall,payouts,claims,tradeRule,handovers,gameplayRule,bindingRule,guClaims,turnFacts]
