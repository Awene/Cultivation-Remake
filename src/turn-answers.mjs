import { chineseNumber } from './companion-actions.mjs'
import { occurrences } from './action-intent.mjs'
import { readHistory } from './history.mjs'

// 只从已结算候选提取收据。旧版没有收据时不从余额倒推。
export function recentPayments(chat,valid,current){
  return readHistory(chat,{limit:12,valid,current,
    select:meta=>Object.values(meta.panels??{}).some(p=>p?.payment||p?.handovers?.length),
    project:meta=>Object.values(meta.panels).flatMap(p=>[...(p?.payment?[p.payment]:[]),...(p?.handovers??[])])
  })
}

const keyword=/(?:接头暗号|暗号|口令|密语|接头语)/
const question=/问|考考|核账|对账|核一下账|复述|说出|说说|多少|报出|记得|回忆|告诉我|[？?]/
// 先确定答复范围，再取证。公私两段分别提出时保留两段，排除项不生成新要求。
const clauses=input=>input.split(/[，,。！？!?；;\n]/).map(x=>x.trim()).filter(Boolean)
const personal=/私下|私密|单独|分别.{0,8}保管|只告诉|对方听不到|旁人听不到/
const shared=/共同|共有|公开|大家|所有人|三人/
const excluded=/(?:不是|而非|不要|不必|不想|不再|不用|不许|不提|不问|别问|别提|别说|排除|除去)/
export function replyScope(input){
  const positive=clauses(input).map(x=>x.split(excluded)[0])
  const separate=positive.some(x=>personal.test(x))
  const common=positive.some(x=>shared.test(x)&&keyword.test(x))
  return {separate,common:common||(!separate&&positive.some(x=>keyword.test(x)))}
}
// 只在明确要求排除另一类答复时检查。排除词从本档重新取，不写入简报或报错。
export function checkReplyScope({text,input,mem},{allowed,ids,privateOnly=false}){
  if(!input||!ids.length)return
  const scope=replyScope(input)
  if(privateOnly?scope.common:scope.separate)return
  const omitted=clauses(input).flatMap(x=>x.split(excluded).slice(1))
  if(!omitted.some(x=>privateOnly?shared.test(x)&&keyword.test(x):personal.test(x)))return
  const lines=text.split(/[。！？；\n]/)
  for(const event of mem.archive.events){
    const known=event.knownBy
    if(event.status!=='active'||!known?.includes('player'))continue
    const relevant=privateOnly ? ids.every(id=>known.includes(id))
      : event.type==='秘密'&&known.length===2&&ids.some(id=>known.includes(id))
    if(!relevant)continue
    const word=phraseIn(event)
    if(!word||allowed.some(x=>x.includes(word)))continue
    const spoken=lines.some(line=>{
      const at=line.indexOf(word)
      if(at<0)return false
      const before=line.slice(0,at)
      return /(?:[“「『"]|(?:答|说|道|复述|口令|暗号)(?:了|出|是|为|道|的|[:：\s])*)$/.test(before)&&
        !/没说|不说|没提|不提|不是|并非|未提/.test(before)
    })
    if(spoken)throw Error(privateOnly?'私下复述混入了明确排除的共同口令。':'共同答复混入了明确排除的私密口令。')
  }
}

const paidQuestion=/(?:收下|收了|收到|实收|收取|付给|支付|给了).{0,12}(?:多少|几枚|灵石数|数目|金额)|各自.{0,8}(?:金额|灵石数)/
const goodsQuestion=/(?:收到|收下|接到|接过)(?:了|的|的是)?(?:什么|哪件|哪些|何物)|(?:交给|转交给|送给)(?:了)?(?:谁|哪位)/
export const asksPayment=input=>question.test(input)&&(paidQuestion.test(input)||goodsQuestion.test(input))
const digits=/\d+|[零一二两三四五六七八九十百千万亿]+/g
const label=(s,id)=>Object.entries(s.人物).find(([,p])=>p.人物ID===id)
export function phraseIn(event){
  for(const source of [event.quote,event.summary]){
    const match=/(?:接头暗号|暗号|口令|密语|接头语)(?:定为|改为|就是|是|为|叫|[:：]|约定为|(?=[「“『"]))[\s「“『"]*([\p{Script=Han}A-Za-z0-9]{2,18})(?=[。”」』"，！？、\s；]|$)/u.exec(source??'')
    if(match && !/不知|未知|未定|不能|不可|保密|秘密|不得|不明|告诉|只有|忘了|记下|保留/.test(match[1]))return match[1]
  }
}

// 只针对明确追问且能唯一定位的事实。资料有歧义或问的是假设、未执行行动时不产生答案。
export function answerFacts(input,{initial,present,mem,history}){
  if(!question.test(input)||/再付给|另付|重新支付|随后付|假如|如果|要是|假设|不必回答|别回答|不要回答|先不问/.test(input))return
  const goods=goodsQuestion.test(input),payment=paidQuestion.test(input),secret=replyScope(input).common
  if(!payment&&!secret&&!goods)return
  const audience=present.filter(id=>label(initial,id))
  // 先按本档人物识别点名，再同本轮听众核对。等人回来前不能把旁人的收据当作答复。
  const labels=new Map()
  for(const [name,p] of Object.entries(initial.人物)){
    if(!p.人物ID||p.人物ID==='player')continue
    for(const key of [name,p.npc信息?.称呼]){
      if(!key||!input.includes(key))continue
      labels.set(key,labels.has(key)&&labels.get(key)!==p.人物ID?null:p.人物ID)
    }
  }
  const names=[...labels.keys()].sort((a,b)=>b.length-a.length)
  const named=[...new Set(occurrences(input,names).map(x=>labels.get(x.label)))]
  if(named.some(id=>!audience.includes(id)))return
  const asked=named.length?named:audience
  if(!asked.length)return
  const facts={}
  if(secret){
    const events=mem.archive.events.filter(e=>!(e.type==='秘密'&&e.knownBy?.length===2)&&e.status==='active'&&e.knownBy?.includes('player') &&
      audience.every(id=>e.knownBy.includes(id)) && keyword.test([e.quote,e.summary].join(' ')))
    const codes=[...new Set(events.map(phraseIn).filter(Boolean))]
    if(codes.length===1)facts.phrase={value:codes[0],known:audience}
  }
  if(payment||goods){
    const batch=history().find(list=>list.some(r=>asked.includes(r.id)&&(goods||r.amount!=null)))
    if(batch){
      if(goods){
        const rows=batch.filter(r=>r.item&&asked.includes(r.id)&&!r.inbound)
        if(rows.length)facts.handovers=rows.map(r=>({...r,recipient:label(initial,r.id)[1].npc信息?.称呼||label(initial,r.id)[0]}))
      }
      const entries=[]
      for(const id of asked){
        const payments=batch.filter(r=>r.id===id&&r.amount!=null)
        if(!payments.length || !payments.every(r=>Number.isSafeInteger(r.amount)&&r.amount>0))continue
        const [name,p]=label(initial,id)
        const display=p.npc信息?.称呼||name
        entries.push({id,name:display,...(display!==name && {key:name}),amount:payments.reduce((s,x)=>s+x.amount,0)})
      }
      if(entries.length && (!named.length || entries.length===named.length || goods&&facts.handovers))facts.payments=entries
    }
  }
  return facts.phrase||facts.payments||facts.handovers?facts:undefined
}

export function answerCue(facts){
  if(!facts)return []
  const values=[]
  if(facts.phrase)values.push('共有口令「'+facts.phrase.value+'」')
  if(facts.payments)values.push(...facts.payments.map(p=>p.name+'本人实收'+p.amount+'枚灵石'))
  if(facts.handovers)values.push(...facts.handovers.map(r=>r.recipient+'收到「'+r.name+'」×'+r.units))
  const ask=facts.handovers||facts.payments?.length>1?'请点名逐项答清':'请本人逐项答清'
  return ['本轮追问，'+ask+'，不重复结算。'+values.join('，')+'。']
}

function verifyAnswers({phrase,payments=[],handovers=[]},text){
  if(phrase && !text.includes(phrase.value))throw Error('追问的共同口令未在主线答复中出现。')
  if(!payments.length)return
  // 同楼先说丹药再说金额时，用真实交割记录遮掉带物品名的数量，保留省略“灵石”的独立数额。
  for(const r of handovers??[]){
    if(!r.name)continue
    text=text.split(r.name).map((s,i,a)=>i===a.length-1?s:s.replace(/[零一二两三四五六七八九十百千万亿\d]+[枚颗块粒瓶件份把柄]$/,'')).join('物品')
  }
  const numbers=[...text.matchAll(digits)].filter(m=>{
    const suffix=text.slice(m.index+m[0].length).trimStart()
    return /^(?:枚|块|颗|灵石|[，。！？；、,:：”」』"…]|$)/.test(suffix)
  }).map(m=>/^\d/.test(m[0])?Number(m[0]):chineseNumber(m[0]))
  const named=(line,p)=>[p.name,p.key].filter(Boolean).some(n=>line.includes(n))
  for(const p of payments){
    const hit=numbers.indexOf(p.amount)
    if(hit<0)throw Error('主线未逐笔回答收款金额。')
    numbers.splice(hit,1)
    // 只有明确点名、单一主语和明确收款语义才判断归属，不能把相邻对话的人名套给旁人。
    for(const line of text.split(/[，,。！？；\n]/)){
      if(!named(line,p)||payments.some(q=>p!==q&&named(line,q))||/并非|不是|没有|没收|假如|如果/.test(line))continue
      const match=/(?:收了|收下|收到|实收|拿到)(?:了|的是|的|共|整)?(\d+|[零一二两三四五六七八九十百千万亿]+)[枚颗块]/.exec(line.slice(line.indexOf(line.includes(p.name)?p.name:p.key)))
      if(match && (/^\d/.test(match[1])?Number(match[1]):chineseNumber(match[1]))!==p.amount)
        throw Error('主线答复与收款人的实际金额相反。')
    }
  }
}

export const answers={
  id:'answers',
  capture({name,args,receipt,before,after,player}){
    if(name!=='change_assets'||!args.npcName||!(args.currency<0))return
    const npc=before.人物[args.npcName]
    if(!npc?.人物ID)return
    const amount=-args.currency
    if(before.人物[player].持有.灵石-after.人物[player].持有.灵石!==amount ||
        after.人物[args.npcName]?.持有.灵石-npc.持有.灵石!==amount)throw Error('收付双方实际变动与转账金额不符。')
    return {panelId:receipt.panelId,id:npc.人物ID,amount}
  },
  plan({answer,plan,save,initial,player,interrupted},receipts){
    if(!answer&&!receipts.length)return
    const facts=interrupted?undefined:answer
    if(facts){
      const ids=(plan.refs.characters??[]).map(x=>x.id)
      if(facts.phrase && (!ids.length || ids.some(id=>!facts.phrase.known.includes(id))))
        throw Error('请核对答话者与共同知情范围。')
      if(facts.handovers?.some(p=>!ids.includes(p.id)))throw Error('请核对物品收件人。')
      if(facts.payments?.some(p=>!ids.includes(p.id)))throw Error('核账须在 refs.characters 列出答话的收款人。')
      if(facts.payments && (receipts.length||initial.人物[player].持有.灵石!==save.人物[player].持有.灵石))
        throw Error('仅核对收款记录，不得再次转账。')
    }
    const balance=facts?.payments && [player,...facts.payments.map(p=>label(save,p.id)[0])].map(name=>[name,save.人物[name].持有.灵石])
    return {facts,receipts,balance}
  },
  writer:({facts})=>answerCue(facts),
  story({facts},context){
    if(facts)verifyAnswers(facts,context.text)
    if(facts?.phrase)checkReplyScope(context,{allowed:[facts.phrase.value],ids:facts.phrase.known})
  },
  check({balance},{save}){
    if(balance?.some(([name,amount])=>save.人物[name]?.持有.灵石!==amount))throw Error('核账答复不能再次改变收付。')
  },
  publish({receipts},{panels}){
    for(const {panelId,id,amount} of receipts)panels[panelId].payment={id,amount}
  }
}
