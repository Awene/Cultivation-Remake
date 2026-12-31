import {actionFrames} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const acceptance=/接单|接(?:下|了|取|受).{0,22}(?:委托|差事|任务|悬赏)|(?:委托|差事|任务|悬赏)我.{0,6}接了/
const declined=/(?:拒绝|推辞|谢绝|婉拒|放弃|不接|暂缓|取消|撤回).{0,14}(?:委托|差事|任务|悬赏|接单)|(?:不|别|未|不能|拒绝)接(?:单|受|下|取|了)?$/
const delivery=/(?:交差|交货|交还|交回|交付|结清)(?!时|以后|后|之前|前|之时)|委托.{0,4}(?:结束|结案)/
const inactive=f=>f.mode==='conditional'||f.mode==='reported'
const deny=message=>{throw Object.assign(Error(message),{code:'ACTION_DENIED'})}

// 分别记录接取与交付。只问报酬、旁人朗读和被撤回的决定不能授权办理。
export function questOrder(input,player,people=[]){
  let take,deliver,takeClause,deliverClause
  for(const f of actionFrames(input,player,people)){
    const s=f.direct
    if(f.text!==s&&/朗读|念出|复述|例句|照读/.test(s)){
      if(acceptance.test(f.text))take??=false
      if(delivery.test(f.text))deliver??=false
    }
    if(!s)continue
    const accept=acceptance.test(s),send=delivery.test(s)
    if(inactive(f)||f.delegate||f.actor==='other'){
      if(accept)take??=false
      if(send)deliver??=false
      continue
    }
    if(f.undo){
      if(f.undo===takeClause)take=false
      if(f.undo===deliverClause)deliver=false
      continue
    }
    const neg=f.mode==='negative'||f.mode==='cancel'
    if(accept||declined.test(s)){
      take=accept&&!neg&&!declined.test(s)
      takeClause=s
    }
    if(send){
      deliver=!neg&&!/(?:拒绝|撤回|不|别|尚未|没有|未能).{0,3}(?:交差|交货|交还|交回|交付|结清)/.test(s)
      deliverClause=s
    }
  }
  return {take,deliver}
}

export function authorizeQuest({name,input,args,initial,before,player}){
  if(name!=='manage_quest'&&name!=='manage_inventory')return
  const {take,deliver}=questOrder(input,player,Object.keys(before?.人物??initial?.人物??{}))
  if(name==='manage_quest'&&args.op==='接取'&&take===false)
    deny('仅询问、已拒绝或已撤回接单，不得接取委托。')
  if(deliver!==false)return
  if(name==='manage_quest'&&args.op==='交付')deny('本次不办理委托交付。')
  if(name==='manage_inventory'&&Array.isArray(args.actions)){
    for(const a of args.actions){
      if(a?.op!=='交给'||a.kind!=='物品')continue
      const item=initial.物品库[a.id]?.名称
      if(item&&Object.values(initial.历练??{}).some(q=>q.委托方===a.npcName&&q.目标?.includes(item)))
        deny('本次未授权把寻物目标转交委托人。')
    }
  }
}

// 标题只能描述任务，不能掩盖条款中被调换的目标。保留完整纹样和物名。
export function checkQuestObject(intent,q){
  const requests=[...intent.matchAll(/(?:(?:替|帮)(?:他|她|对方)|接(?:下|受|取)(?:了|这|一|份|项|桩)*)(?:找回|寻回|取回|寻找)([\p{L}\d]{2,22}?)(?:的(?:委托|任务|差事|悬赏))?(?=，|$)/gu)]
  if(requests.length!==1)return
  const object=requests[0][1]
  const compact=s=>s.replace(/^(?:一|那|这)[块枚件把张本只颗]/,'').replace(/刻有|刻着|印有|印着|带有|刻|的/g,'')
  const target=compact(object)
  const terms=/(?:找回|寻回|取回|寻找)/.test(q.目标)?[q.目标]:[q.目标,q.交付]
  if(target.length>=2&&!terms.some(text=>compact(text??'').includes(target)))
    deny('委托目标与要求找回的物品或完整特征不符。')
}

// 接取核对约定金额，交付核对实付。多人多单和另行赠付不推断归属。
export function verifyReward(rows,text){
  const tasks=rows.filter(x=>x.op==='接取'||x.op==='交付')
  if(tasks.length!==1||!Number.isSafeInteger(tasks[0].reward))return
  const {op,reward,client}=tasks[0]
  for(const frame of actionFrames(text)){
    if(inactive(frame))continue
    const s=frame.direct
    if(/另(?:外|付|给)|打赏|赠送|若是|上次|其他|另一|偿还|债|还款|购买|出售|借给|还给|饭钱|货款|定金|预付|计划|打算|准备/.test(s))continue
    const rewardLine=/(?:报酬|酬金|赏金|委托|照约|按约)/.test(s)
    if(!rewardLine&&(op!=='交付'||!(client&&s.startsWith(client))&&
       !/^(?:(?:店主|掌柜|雇主|委托人|失主|原主|老板|对方|他|她|你|主角)?(?:只|仅|共|当场|如数|便|却|仍|也|没有|没|未|不肯|还|已|已经)*)(?:付|支付|拒绝|给你|收到|收下|欠|给钱)|没给你/.test(s)))continue
    if(op==='交付'&&reward>0&&/拒绝(?:付款|支付|给钱)|(?:没|未|不肯)(?:付清|给你|给钱|支付|付款)|还欠.{0,8}(?:枚|灵石)/.test(s))
      throw Error('委托已按约交付，不得写成欠付。')
    if(frame.mode!=='act'||/不是|并非/.test(s))continue
    const hit=/(?:报酬|酬金|赏金|付清|支付|付给|给你|付你|收到|收下|付了)(?:了|为|你|给你|是|共|足)?(\d+|[零一二两三四五六七八九十百千万亿]+)[枚颗块]?灵石/.exec(s)
    if(!hit)continue
    if((/^\d/.test(hit[1])?Number(hit[1]):chineseNumber(hit[1]))!==reward)
      throw Error('所述委托报酬与本次约定或交付回执不符。')
  }
}

// 只取已点明的对象，拒绝拾取甲物不限制整理自己的乙物。
export function pickupLimit(input,player,people=[]){
  let target,limit
  for(const frame of actionFrames(input,player,people)){
    const s=frame.direct
    if(!s||frame.delegate||frame.actor==='other')continue
    if(frame.undo){
      const previous=/(?:捡起|拾起|取走|拿走|拾取)(?:了)?(?:[一两二\d][块枚件把张柄颗本只个份])?([\p{L}\d]{2,20})$/u.exec(frame.undo)?.[1]
      if(previous)limit={untouched:previous}
      continue
    }
    const noun=/(?:两|二|2|一)[块枚件把张柄颗本只个份]([\p{L}\d]{2,18}?)(?=都|留在|放在|$)/u.exec(s)?.[1]
    if(noun&&!/^(?:也|都|不|没|留)/.test(noun))target=noun
    if(inactive(frame))continue
    const choice=/(?:只|仅)(?:捡起|拾起|取走|拿走|拾取)([\p{L}\d]{2,20})$/u.exec(s)?.[1]
    if(choice&&frame.mode==='act'){limit={only:choice};continue}
    const no=/(?:不|别|拒绝)(?:再|要|去)?(?:拿走|取走|拾取|捡起|拾起|捡走|拿|取)/
    if(no.test(s)){
      const object=s.split(no).at(-1)
      if(object.length>1&&!/^(?:任何|一个|一件|[一两二这那][块枚件把张柄颗本只个份]|它|它们|东西)/.test(object))target=object
      if(target)limit={untouched:target}
    }else if(/拿走|取走|拾取|捡起|拾起/.test(s)&&frame.mode==='act'&&
       (!limit?.untouched||s.includes(limit.untouched)||/它们?$/.test(s)))limit=undefined
  }
  return limit
}

export function checkPickup(limit,item,delta){
  if(!item||!limit||delta<=0)return
  if(limit.untouched?.endsWith(item.名称)){
    const mark=limit.untouched.slice(0,-item.名称.length).replace(/的$/,'')
    if(!mark||item.描述?.includes(mark))deny('已明确不拾取，不能把该物品加入背包。')
  }
  if(!limit.only?.endsWith(item.名称))return
  const mark=limit.only.slice(0,-item.名称.length).replace(/的$/,'')
  if(mark&&(!item.描述?.includes(mark)||delta>1))deny('本次只拿指定特征的物品，请核对完整特征与数量。')
}

export function verifyPickup({name,marks=[],untouched,player},text){
  for(const frame of actionFrames(text)){
    const s=frame.direct
    if(!s||inactive(frame)||frame.delegate)continue
    if(untouched){
      if(!s.includes(untouched)||!/你|主角|我/.test(s)&&!(player&&s.includes(player)))continue
      if(/不|别|未|没有|没能|拒绝|提醒|打算|劝阻|看着|注意到/.test(s))continue
      if(/收走|收下|放进|收进|收入|装进|拿走|拾取|取走|拾起|捡起/.test(s))
        throw Error('指定物品没有入账，不得写成已经拿走。')
      continue
    }
    const matched=marks.filter(mark=>s.includes(mark))
    if(!matched.length&&(!name||!s.includes(name)))continue
    if(/原封未动|原地不动|留在(?:原|筐|柜|地|架|摊)|(?:没|未|没有)(?:取走|收下|拾起|拾取|拿走|捡起)/.test(s)||
        matched.length===1&&/(?:只|仅)(?:拿走|取走|拾起|捡起|收下)/.test(s))
      throw Error('本次已分别入袋两件，不得否认或漏掉指定实例。')
  }
}
