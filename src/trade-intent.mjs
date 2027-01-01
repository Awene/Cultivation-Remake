import {actionClauses,transferFrames,characterTargets,occurrences} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const coin=/(\d+|[零一二两三四五六七八九十百千万亿]+)(?:枚|颗|块)?灵石/
const abbreviated=/(\d+|[零一二两三四五六七八九十百千万亿]+)(?:枚|颗|块)(?![\u4e00-\u9fa5]{1,8}(?:丹|符|玉|石|片|牌))/
const disposal=/[抛掷丢扔](?:下|进|入|向|弃|掉|了|出)|丢失|撒入/
const debit=/付(?:给|出|清|了|款|钱|予|[零一二两三四五六七八九十百千万亿\d])|支付|转给|转出|交给|递给|赠给|送给|借给|打赏|花掉|花费|花了|花(?=[零一二两三四五六七八九十百千万亿\d])/
const accepted=/接过|收(?:下|了|到|取|讫|妥|(?=[一二三四五六七八九十零两百千万\d]))|入账/
const noDeal=/(?:未|没|不|(?<!分)别|无须|拒绝)(?:有|再|要|曾|肯|愿|打算|会|能)?(?:付|支|交|收|转|给|拿到|买|卖|成交|扔|抛|丢|掷)|(?:装|放|收|塞|扔|丢)回.{0,8}(?:荷包|袋|囊|袖|怀|戒)|钱货未交割/
const past=/当初|还记得|回想/
const instruction=/(?:请|再|明确|务必|要求|只需|继续)(?:用.{0,12})?(?:写|描写|描绘|描述)|字数|篇幅|后半段/
const trade=/买下|买了|购得|购入|成交|收货|货款|拿到|付款|付清|转账|付钱|给.{0,10}灵石|支付/
const isPayment=s=>trade.test(s)||coin.test(s)||disposal.test(s)||/灵石|付款|转账|钱款|弃置/.test(s)
const commerce=t=>isPayment(t)||/买|询价|问价|退货/.test(t)
const returnToBag=/(?:收|装|放|塞|扔|丢|掷)(?:回|进|入).{0,8}(?:自己|荷包|袋|囊|袖|怀|戒)/
export const quantity=token=>/^\d/.test(token)?Number(token):chineseNumber(token)
// 多人同额要保留各自的身份。按出现顺序取最长姓名，避免同姓或短名嵌在长名中。
function recipients(text,names){
  const listed=[...new Set(occurrences(text,names).map(x=>x.label))]
  if(listed.length<2)return listed
  const start=text.indexOf(listed[0]),end=text.indexOf(listed.at(-1))+listed.at(-1).length
  let group=text.slice(start,end)
  for(const name of listed)group=group.replace(name,'')
  if(/^(?:、|和|与|及|跟|还有|以及)+$/.test(group)&&/各|每人|一人一/.test(text))return listed
  return listed.slice(0,1)
}

const ordinal=/第(\d+|[一二两三四五六七八九十百]+)笔/
function withdraw(orders,text,people,labelsByOrder){
  // 笔次是原始账本位置。连续撤销同一笔时，不把前一笔重新解释成已撤掉的后一笔。
  const again=/^(?:我)?(?:再|也|另|接着|然后|继续)|也(?:先)?(?:不付|撤回|取消)/.test(text)
  const ledger=again?orders:[...labelsByOrder.values()]
  const n=ordinal.exec(text)?.[1]
  const index=n?orders.indexOf(labelsByOrder.get(quantity(n))):/上一笔|最后一笔|后一笔/.test(text)?orders.indexOf(ledger.at(-1)):/前一笔|首笔/.test(text)?orders.indexOf(ledger[0]):null
  if(index!=null){
    if(index>=0&&index<orders.length&&(!people.length||people.includes(orders[index].to)))orders.splice(index,1)
    return
  }
  for(let i=orders.length-1;i>=0;i--){
    if(!people.length||people.includes(orders[i].to))orders.splice(i,1)
  }
}
// 货物的动词和数词不能取消或补齐上一笔灵石。无资源名的数额只允许回指明确的付款。
const goodsOnly=s=>!isPayment(s)&&/(?:物品|丹药|药材|丹|符|装备|剑|灵草|异宝|货物)/.test(s)
const separate=text=>text.replace(/灵石(?:、|并且|并|然后|再)(?=(?:另|再)?(?:交给|付给|转给|给))/g,'灵石，')

// 只有能解析成「人 + 方向 + 数额」的明确要求才形成逐笔约束。无从定价的交易仍由货单、报价和背包工具处理。
export function tradeIntent(input,save,player){
  if(!/灵石|付款|付钱|转账|转钱|荷包|成交|买下|询价|还价/.test(input))return
  const index=characterTargets(save,player)
  const names=[...index.keys()].filter(n=>input.includes(n))
  const objects=Object.values(save.物品库??{}).map(x=>x.名称).filter(x=>x&&input.includes(x))
  const orders=[],requested=[]
  let denied=false,subject,prepared,shopping=false,confirmed=false
  const labelsByOrder=new Map()
  let ledgerIndex=0,focus,amending=false,removed=false,repeat,selection,pendingProduct
  const addOrder=order=>{orders.push(order);labelsByOrder.set(++ledgerIndex,order)}
  const frames=transferFrames(separate(input),player,names)
  for(const [i,frame] of frames.entries()){
    const {text,mode,actor,delegate,direct,undo}=frame
    const s=text.replace(/\s/g,'')
    if(instruction.test(s)||frame.retain)continue
    // 对方接受报价后才买入的条件交易，由现有议价和限价流程核准。
    if(/(?:就|便|则)(?:买下|卖给|付款|成交)/.test(direct)&&!disposal.test(direct)&&!coin.test(direct))continue
    const financial=commerce(s)
    const goods=!financial&&(goodsOnly(s)||objects.some(n=>s.includes(n)))
    const quotedOnly=financial&&!commerce(direct)
    if(quotedOnly||mode==='conditional'||mode==='reported'||past.test(s)||
       (actor==='other'||delegate)&&!accepted.test(s)&&!/(?:付|给)我/.test(s)){
      if(financial)denied=true
      continue
    }
    const labels=recipients(s,names),who=labels[0]
    const people=labels.map(n=>index.get(n))
    if(/^(?:确认|已确认)(?:已经|已)?收款/.test(s)){
      denied=false
      continue
    }
    // “分两次给乙灵石，每次三枚”表示两次独立授权。“共六枚”只说明合计。
    const times=/分([一二两三四五六七八九十百\d]+)(?:次|笔)/.exec(s)
    if(times&&who&&s.includes('给'+who)&&s.includes('灵石')&&!coin.test(s)){
      repeat={to:index.get(who),count:quantity(times[1])}
      continue
    }
    if(repeat){
      const each=/^每(?:次|笔)([一二两三四五六七八九十百千万\d]+)(?:枚|颗|块|灵石)/.exec(s)
      const {to,count}=repeat
      repeat=undefined
      if(each){
        if(!to||!Number.isSafeInteger(count)||count<1||count>1000)return {orders:[],denied:true,ambiguous:true}
        for(let i=0;i<count;i++)addOrder({to,id:save.人物[to].人物ID,amount:quantity(each[1]),kind:'transfer'})
        subject=who??to
        focus='currency'
        continue
      }
    }
    // 主体识别会略去“最后”等时间词。按原直接话语区分最终定价和明确追加。
    const decision=/^(?:我|本人|主角)?(?:最后|最终)决定(?:我)?(.*)$/.exec(direct.replace(/\s/g,''))
    const revise=decision?!/^(?:只|就|仅)?(?:另|再|又|追加|加上)/.test(decision[1]):frame.correction==='replace'
    const replace=(!removed&&revise)||(amending&&!frame.reset)
    amending=false
    removed=false
    if(replace&&mode==='act'&&orders.length&&!goods&&(focus!=='item'||financial||/笔|款|钱/.test(s))){
      if(/^(?:我)?(?:更正|修正|改口)(?:一下)?$/.test(s)){amending=true;continue}
      const position=ordinal.exec(s)?.[1]
      const fixed=coin.exec(s)??abbreviated.exec(s.replace(ordinal,''))
      // 单笔最终改选收款人时，不能按新名字查旧账而把原先的付款也保留下来。
      const redirect=/(?:改为给|改付给|改给|改向)/.test(s)||
        (orders.length===1&&orders[0].kind==='transfer'&&decision&&/^(?:只|仅)(?:付|支付|交|转)?给/.test(decision[1]))
      const base=position?labelsByOrder.get(quantity(position)):
        /(?:首笔|前一笔)/.test(s)?orders[0]:
        people.length===1&&!redirect?orders.findLast(o=>o.to===people[0]):orders.at(-1)
      if(base&&orders.includes(base)&&(fixed||who&&redirect)){
        if(people.includes(null)||people.length>1)return {orders:[],denied:true,ambiguous:true}
        if(who&&base.to!==people[0]){
          base.to=people[0]
          base.id=save.人物[base.to].人物ID
          base.kind='transfer'
          subject=who
        }
        if(fixed)base.amount=quantity(fixed[1])
        if(base.amount===0)orders.splice(orders.indexOf(base),1)
        denied=!orders.length
        continue
      }
    }
    // 货款与随后明确买入的货物属于同一次交割。换笔后不向前一笔借用数量。
    if(mode==='act'&&requested.length===1){
      const mark=/(?:只买|只要|指定|只选|选择)(.{2,16}?)的(?:那|这)?(?:批|份|一批|一份|种)$/.exec(s)
      if(mark)requested[0].mark=mark[1]
    }
    const pick=/(?:挑选|挑|选中|选择|指定)([^的，。]{2,16})的([^的，。]{2,16})$/.exec(s)
    if(pick&&mode==='act')selection={mark:pick[1],name:pick[2]}
    if(goods)focus='item'
    if(financial)focus='currency'
    if(focus==='item'&&!financial&&!/买|购买|款|钱|第.{1,4}笔/.test(s))continue
    if(mode==='cancel'||returnToBag.test(s)||noDeal.test(s)){
      // “不要再付第二次”限制未来的笔数，不撤销已明确的第一笔。
      if(/(?:不要|不必|不用|别|不准)再(?:给|付|交|转)/.test(s)&&!coin.test(s)){
        denied=true
        continue
      }
      if(mode==='cancel'&&!financial&&!/笔/.test(s)){
        if(!undo||!(trade.test(undo)||coin.test(undo)||disposal.test(undo)))continue
        // “算了，给乙的那笔先不付”由紧邻的明确宾语定范围，不先弹出一笔再撤一次。
        const next=frames[i+1]
        if(next&&!next.reset&&next.stage==='current'&&next.actor!=='other'&&
          !/^(?:我)?(?:再|也|另|接着|然后|继续)|也不/.test(next.direct)&&
          (next.mode==='cancel'||noDeal.test(next.direct))&&
          (next.direct.includes('笔')||names.some(n=>next.direct.includes(n))))continue
        orders.pop()
        removed=true
        denied=true
        if(!orders.length){shopping=false;requested.length=0}
        continue
      }
      if(people.includes(null))return {orders:[],denied:true,ambiguous:true}
      const previous=orders.length
      if(!/(?:不买|未买|没有买)/.test(s))withdraw(orders,s,people,labelsByOrder)
      removed=orders.length<previous
      pendingProduct=undefined
      if(!orders.length||/(?:买|成交|收货)/.test(s)){
        requested.length=0
        shopping=false
        confirmed=false
      }
      denied=true
      continue
    }
    if(mode==='negative'||/仅问|只问|询价|问价/.test(s)){
      if(coin.test(s)||trade.test(s)||disposal.test(s))denied=true
      continue
    }
    if(/都.{0,4}收下|均已收讫|分别收下/.test(s))confirmed=true
    const bare=selection&&/买(?:下|了)?([一二两三四五六七八九十百\d]+)(?:张|瓶|份|枚|件|把|颗|个)$/.exec(s)
    if(bare||/成交|购得|买下|买了|购入|拿到|收货|买到|购买|买(?=[一二两三四五六七八九十百\d])/.test(s)){
      shopping=true
      const item=bare?{...selection,units:quantity(bare[1])}:product(s)
      if(item){
        requested.push(item)
        const order=orders.at(-1)
        if(order&&!order.goods&&!coin.test(s))order.goods=item
        else pendingProduct=item
        selection=undefined
      }
    }
    const amount=coin.exec(s)??((prepared||subject||orders.length)?abbreviated.exec(s):null)
    const n=amount&&quantity(amount[1])
    if(/取出|掏出|摸出|拿出|数出/.test(s)&&n)prepared=n
    const lost=disposal.test(s)
    const value=n||(lost?prepared:null)
    if(!Number.isSafeInteger(value)||value<=0)continue
    const to=who??(/(?:给|交|付)(?:她|他|对方)|^(?:她|他|对方)/.test(s)?subject:null)
    // “另付乙五枚”和“另付给乙五枚”均要求收款人紧接付款动词，金额属于同一动作。
    const payee=who&&/(?:付|转交)$/.test(s.slice(0,s.indexOf(who)))&&amount?.index===s.indexOf(who)+who.length
    const receiver=to&&(payee||s.includes('给'+to)||s.includes('向'+to)||s.includes('给她')||s.includes('给他')||
      s.includes('给对方')||accepted.test(s)&&/我(?:的)?|手中/.test(s))
    if(!lost&&!receiver&&(!debit.test(s)||who&&s.indexOf(who)<s.search(debit)))continue
    if(/付我|给我|转给我|收回|暂存|待付|准备|打算|想要|只想|愿意|说好|约定|同意|应付|才付|报价/.test(s))continue
    if(lost)prepared=undefined
    if(!lost&&people.includes(null))return {orders:[],denied:true,ambiguous:true}
    const target=lost?null:to?index.get(to):null
    if(target)subject=to
    const targets=target&&people.length>1?people:[target]
    for(const to of targets)addOrder({to,id:to?save.人物[to].人物ID:null,amount:value,kind:lost?'discard':to?'transfer':'pay',
      ...(pendingProduct&&!lost&&{goods:pendingProduct})})
    pendingProduct=undefined
    denied=false
  }
  if(!orders.length&&!denied&&!shopping)return
  return {orders,denied:denied&&!orders.length,shopping,requested,confirmed}
}

// 只取有明确动词、数量和货名的短语。不清楚数量时仍按展示引用核对。
export function product(s){
  const m=/(?:买下|买了|购得|购入|买到|购买|拿到|收到|买)(?:了|共)?(\d+|[零一二两三四五六七八九十百千万亿]+)(?:件|份|个|枚|颗|张|瓶|把|本|只|块|套|柄|株|包|粒)(?:[「“]([^」”]+)[」”]|([\p{Script=Han}]{2,16})$)/u.exec(s)
  if(!m)return
  const name=m[2]??m[3]
  const detail=!m[2]&&/^([^的]{2,12})的([^的]{2,12})$/.exec(name)
  if(detail&&!/和|与|另|再/.test(name))return {name:detail[2],mark:detail[1],units:quantity(m[1])}
  if(!m[2]&&/灵石|的|再|后|并|还|给|用|花|同时|放|带|装|收|和|与|送|共|归|各/.test(name))return
  return {name,units:quantity(m[1])}
}

// 逐句取已发生的事实。报价、条件、取出待用和对旧账的叙述都不能单独作为成交证明。
export function tradeClaims(text,names,objects=[]){
  const claims=[]
  for(const {text:raw,mode} of actionClauses(separate(text))){
    if(mode==='conditional'||mode==='reported'||past.test(raw))continue
    const s=raw.replace(/\s/g,'')
    if(/打算|准备|开价|报价|要价|考虑|差点|险些|愿意|约定|还价|询价|若是|将要|盼着/.test(s))continue
    const people=recipients(s,names),who=people[0]
    if(noDeal.test(s)&&!goodsOnly(s)){
      const purchase=/(?:不|未|没有|没)(?:再|曾|有|打算|要)?(?:买|卖|成交)/.test(s)
      claims.push({denied:true,who,purchase})
      continue
    }
    if(mode!=='act')continue
    // 独立的合计是整笔账目。未明说收款人时不能借用上一分句的人名。
    const aggregate=/合计|总计|一共|共计|总共/.test(s)&&coin.test(s)
    if((who&&/(?:没|未|没有)(?:拿|收)(?:到|下|钱)?$/.test(s)||/(?:另一|第[一二两三四五六七八九十\d]+)笔.{0,12}(?:被.{0,4})?退回/.test(s))&&!goodsOnly(s)){
      claims.push({denied:true,who,purchase:false})
      continue
    }
    const recipient=who&&accepted.test(s)
    const income=/^(?:你|我|主角)(?:又|已|实际|当即|当场|分别|再|一共)*(?:收下|收到|获得|收取|入账)/.test(s)&&coin.test(s)
    const paid=aggregate||income||debit.test(s)||recipient||/转了|转出|划给/.test(s)||disposal.test(s)&&!returnToBag.test(s)
    const delivered=/成交|买下|买了|购得|购入|拿到|收货|钱货两清/.test(s)||Boolean(product(s))
    if(!paid&&!delivered)continue
    const coinValue=coin.exec(s)??(recipient&&!objects.some(n=>s.includes(n))?abbreviated.exec(s):null)
    const amount=coinValue&&quantity(coinValue[1])
    const count=/([零一二两三四五六七八九十百千万亿\d]+)(?:次|笔)/.exec(s)
    const discard=disposal.test(s)&&!returnToBag.test(s)
    const additional=/(?:又|再|另|再次|第[二三四五六七八九十2-9](?:次|笔|回)|随后|接下来)(?:你|我|他|她)?(?:另|又|再|给|向|从|将|把|拿|收|付|转|交|扔|丢|掷|买|花|支)/.test(s)
    const targets=recipient||who&&s.includes('给'+who)?people:[null]
    for(const name of targets)claims.push({text:s,amount,paid,income,delivered,who:name,discard,additional,
      times:count?quantity(count[1]):1,total:/共计|总计|合计|一共|总共|共(?:付|收|花|给|支)/.test(s)})
  }
  return claims
}
