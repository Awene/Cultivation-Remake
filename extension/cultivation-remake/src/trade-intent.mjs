import {actionClauses} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const coin=/(\d+|[零一二两三四五六七八九十百千万亿]+)(?:枚|颗|块)?灵石/
const abbreviated=/(\d+|[零一二两三四五六七八九十百千万亿]+)(?:枚|颗|块)(?![\u4e00-\u9fa5]{1,8}(?:丹|符|玉|石|片|牌))/
const disposal=/[抛掷丢扔](?:下|进|入|向|弃|掉|了|出)|丢失|撒入/
const debit=/付(?:给|出|清|了|款|钱|予|[零一二两三四五六七八九十百千万亿\d])|支付|转给|转出|交给|递给|赠给|送给|借给|打赏|花掉|花费|花了|花(?=[零一二两三四五六七八九十百千万亿\d])/
const accepted=/收(?:下|了|到|取|讫|妥)|入账/
const noDeal=/(?:未|没|不|(?<!分)别|无须|拒绝)(?:有|再|要|曾|肯|愿|打算|会|能)?(?:付|支|交|收|转|给|拿到|买|卖|成交|扔|抛|丢|掷)|(?:装|放|收|塞|扔|丢)回.{0,8}(?:荷包|袋|囊|袖|怀|戒)|钱货未交割/
const past=/上次|先前|曾经|昨天|此前|那时|当初|还记得|回忆|回想/
const instruction=/(?:请|再|明确|务必|要求|只需|继续)(?:用.{0,12})?(?:写|描写|描绘|描述)|字数|篇幅|后半段/
const trade=/买下|买了|购得|购入|成交|收货|货款|拿到|付款|付清|转账|付钱|给.{0,10}灵石|支付/
const returnToBag=/(?:收|装|放|塞|扔|丢|掷)(?:回|进|入).{0,8}(?:自己|荷包|袋|囊|袖|怀|戒)/
export const quantity=token=>/^\d/.test(token)?Number(token):chineseNumber(token)
const nameIn=(text,names)=>names.find(n=>text.includes(n))
const separate=text=>text.replace(/灵石(?:、|并且|并|然后|再)(?=(?:另|再)?(?:交给|付给|转给|给))/g,'灵石，')

// 只有能解析成「人 + 方向 + 数额」的明确要求才形成逐笔约束。无从定价的交易仍由货单、报价和背包工具处理。
export function tradeIntent(input,save,player){
  if(!/灵石|付款|付钱|转账|转钱|荷包|成交|买下|询价|还价/.test(input))return
  const names=Object.keys(save.人物).filter(n=>n!==player&&save.人物[n].人物ID&&input.includes(n)).sort((a,b)=>b.length-a.length)
  const orders=[],requested=[]
  let denied=false,subject,prepared,shopping=false,confirmed=false
  for(const {text,mode} of actionClauses(separate(input))){
    const s=text.replace(/\s/g,'')
    if(instruction.test(s)||past.test(s))continue
    if(mode==='conditional'||mode==='reported'){
      if(trade.test(s)||coin.test(s)||disposal.test(s))denied=true
      continue
    }
    const who=nameIn(s,names)
    if(/^(?:确认|已确认)(?:已经|已)?收款/.test(s)){
      denied=false
      continue
    }
    const withdraw=mode==='cancel'||returnToBag.test(s)||noDeal.test(s)
    if(withdraw){
      if(/上一笔|最后一笔|第二笔$/.test(s)&&!who){
        orders.pop()
      }else if(!who||/全部|所有|都不/.test(s)){
        orders.length=0
        requested.length=0
        shopping=false
        confirmed=false
      }else for(let i=orders.length-1;i>=0;i--)if(orders[i].to===who)orders.splice(i,1)
      denied=true
      continue
    }
    if(mode==='negative'||/仅问|只问|询价|问价/.test(s)){
      if(coin.test(s)||trade.test(s)||disposal.test(s))denied=true
      continue
    }
    if(/都.{0,4}收下|均已收讫|分别收下/.test(s))confirmed=true
    if(/成交|购得|买下|买了|购入|拿到|收货|买到|购买/.test(s)){
      shopping=true
      const item=product(s)
      if(item)requested.push(item)
    }
    const amount=coin.exec(s)??((prepared||subject||orders.length)?abbreviated.exec(s):null)
    const n=amount&&quantity(amount[1])
    if(/取出|掏出|摸出|拿出|数出/.test(s)&&n)prepared=n
    const lost=disposal.test(s)
    const value=n||(lost?prepared:null)
    if(!Number.isSafeInteger(value)||value<=0)continue
    const to=who??(/(?:给|交|付)(?:她|他|对方)|^(?:她|他|对方)/.test(s)?subject:null)
    const receiver=to&&(s.includes('给'+to)||s.includes('向'+to)||s.includes('给她')||s.includes('给他')||
      s.includes('给对方')||accepted.test(s)&&/我(?:的)?|手中/.test(s))
    if(!lost&&!receiver&&(!debit.test(s)||who&&s.indexOf(who)<s.search(debit)))continue
    if(/付我|给我|转给我|收回|暂存|待付|准备|打算|想要|只想|愿意|说好|约定|同意|应付|才付|报价/.test(s))continue
    if(lost)prepared=undefined
    const target=lost?null:to??null
    if(target)subject=target
    orders.push({to:target,id:target?save.人物[target].人物ID:null,amount:value,kind:lost?'discard':target?'transfer':'pay'})
    denied=false
  }
  if(!orders.length&&!denied&&!shopping)return
  return {orders,denied:denied&&!orders.length,shopping,requested,confirmed}
}

// 只取有明确动词、数量和货名的短语。不清楚数量时仍按展示引用核对。
export function product(s){
  const m=/(?:买下|买了|购得|购入|买到|购买|拿到|收到)(?:了|共)?(\d+|[零一二两三四五六七八九十百千万亿]+)(?:件|份|个|枚|颗|张|瓶|把|本|只|块|套|柄|株|包|粒)(?:[「“]([^」”]+)[」”]|([\p{Script=Han}]{2,16})$)/u.exec(s)
  if(!m)return
  const name=m[2]??m[3]
  if(!m[2]&&/灵石|的|再|后|并|还|给|用|花|同时|放|带|装|收|和|与|送|共|归|各/.test(name))return
  return {name,units:quantity(m[1])}
}

// 逐句取已发生的事实。报价、条件、取出待用和对旧账的叙述都不能单独作为成交证明。
export function tradeClaims(text,names){
  const claims=[]
  for(const {text:raw,mode} of actionClauses(separate(text))){
    if(mode==='conditional'||mode==='reported'||past.test(raw))continue
    const s=raw.replace(/\s/g,'')
    if(/打算|准备|开价|报价|要价|考虑|差点|险些|愿意|约定|还价|询价|若是|将要|盼着/.test(s))continue
    const who=nameIn(s,names)
    if(noDeal.test(s)){
      claims.push({denied:true,who})
      continue
    }
    if(mode!=='act')continue
    const recipient=who&&accepted.test(s)
    const income=/^(?:你|我|主角)(?:又|已|实际|当即|当场|分别|再|一共)*(?:收下|收到|获得|收取|入账)/.test(s)&&coin.test(s)
    const paid=income||debit.test(s)||recipient||/转了|转出|划给/.test(s)||disposal.test(s)&&!returnToBag.test(s)
    const delivered=/成交|买下|买了|购得|购入|拿到|收货|钱货两清/.test(s)||Boolean(product(s))
    if(!paid&&!delivered)continue
    const coinValue=coin.exec(s)??(recipient?abbreviated.exec(s):null)
    const amount=coinValue&&quantity(coinValue[1])
    const count=/([零一二两三四五六七八九十百千万亿\d]+)(?:次|笔)/.exec(s)
    claims.push({text:s,amount,paid,income,delivered,who:recipient||who&&s.includes('给'+who)?who:null,
      times:count?quantity(count[1]):1,total:/共计|总计|合计|一共|总共/.test(s)})
  }
  return claims
}
