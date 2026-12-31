import {actionClauses} from './action-intent.mjs'
import {境界名称} from '../lib/growth/breakthrough.mjs'
import {chineseNumber} from './companion-actions.mjs'

const number=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const making=name=>name==='craft_item'||name==='craft_batch'
const inputCount=/(?:投(?:入|下)?(?:药材|原料|材料|料)?|耗用|用掉|消耗|下料|备料|(?:只|仅|最多|至多|共)用|(?:材料|药材|素材|原料)(?:各|每种)?(?:投|用))(?:了|共|只|最多|不超过|不得超过|不多于|上限|为|各|仅|至多|总计|合计)*(\d+|[一二两三四五六七八九十百千万零]+)份/
const guard=/(?:警戒|守卫|巡逻|放哨|护法|站岗|望风|守夜|把风)/
const practice=/(?:打坐|入定|冥想|吐纳|静修|修炼)/

function deny(message){
  throw Object.assign(Error(message),{code:'ACTION_DENIED'})
}
// 自己发给同伴的指令可能写在引号里，仍须核对实际打坐者。
function allowMeditation(input,player,before){
  let assigned,watch=false
  const otherNames=Object.keys(before?.人物??{}).filter(n=>n&&n!==player)
  const clauses=actionClauses(input.replace(/(?:^|[，。！？；])(?:我)?(?:对[^，。！？]*说|吩咐|命令|嘱咐)[：:]?[“「"]([^”」"]+)[”」"]/g,'，$1，'))
  for(const {text,mode} of clauses){
    if(mode==='reported'||mode==='conditional')continue
    const s=text.replaceAll(player,'我').replace(/\s/g,'')
    if(mode==='cancel'&&(practice.test(s)||assigned&&/刚才|上一步|作罢|算了|反悔/.test(s))){assigned=false;continue}
    const me=/^(?:随后|接着|之后|然后|由|而|让|换|轮到|至于|最后|这次|这回|现在)*(?:我(?!们)|本人|主角)/.test(s)
    const others=/(?:其余|他们|她们|同伴|同门|伙伴|众人|其他人|你们)|(?:请|让|命令|要求|吩咐|安排|叫|嘱咐).+(?:打坐|入定|静修|修炼)/.test(s)
    if(guard.test(s)&&me&&!others)watch=mode==='act'
    if(!practice.test(s))continue
    const named=otherNames.some(n=>s.startsWith(n)||s.startsWith('由'+n))
    if((others||named)&&!/我们|我与|我和|我同|我也|我一起|包括我|与我|和我/.test(s))assigned??=false
    else if(me||/我们|我也|我一起/.test(s)||practice.test(s.slice(0,2)))
      assigned=mode==='act'&&!/(?:不|不要|拒绝|停止|不再|不想|没)(?:再|去|继续)?(?:打坐|入定|冥想|吐纳|静修|修炼)/.test(s)
    else if(mode==='negative')assigned=false
  }
  if(assigned===false||watch&&!assigned)
    deny('本次未指派主角打坐。meditate 只结算主角，旁观或警戒可用等待，指令不清时先询问。')
}

// 只限制明确写出的投入份数。成品数、炉数、装备和原料的存量均不能当成投料授权。
function inputLimit(input){
  let limit
  for(const {text,mode} of actionClauses(input)){
    if(mode==='reported'||mode==='conditional')continue
    const s=text.replace(/\s/g,'')
    if(mode==='cancel'&&/(?:投料|炼制|炼丹|生产|复刻|制造|刚才|上一步)/.test(s)){limit=0;continue}
    if(mode==='negative'&&!/不超过|不多于/.test(s)){
      if(/(?:不再|不|不要|停止|禁止)(?:继续)?(?:投料|炼制|炼丹|生产|复刻|制造)/.test(s))limit=0
      continue
    }
    const count=s.match(inputCount)?.[1]
    if(count)limit=(/追加|再投|另投/.test(s)?limit??0:0)+number(count)
  }
  return limit
}

function production({args,receipt,player,before,after}){
  const x=receipt.result.生产
  const a=before.人物[player].持有,b=after.人物[player].持有
  const spent=new Map()
  for(const id of x.材料)spent.set(id,(spent.get(id)??0)+x.消耗)
  for(const [id,n] of spent){
    if((a.物品[id]??0)-(b.物品[id]??0)!==n)throw Error('实际扣料与生产回执不符。')
  }
  const id=x.产物ID
  const units=id?Object.keys(b.装备??{}).filter(k=>!Object.hasOwn(a.装备??{},k)&&b.装备[k].物品ID===id):
    Object.keys(b.傀儡??{}).filter(k=>!Object.hasOwn(a.傀儡??{},k))
  const gained=id?(b.物品[id]??0)-(a.物品[id]??0)+units.length:units.reduce((n,k)=>n+b.傀儡[k].数量,0)
  if(gained!==x.实际)throw Error('实际入库与生产回执不符。')
  return {recipe:x.配方ID??args.recipeId,requested:args.quantity??1,paid:x.消耗,materials:[...spent],made:x.实际,
    id,units,name:x.产物?.名称,partial:!!receipt.result.reason}
}

function breakthroughs({args,receipt,player,before,after}){
  const r=receipt.result,rows=[]
  function collect(actor,results){
    if(!results?.length)return
    const last=results.at(-1),person=after.人物[actor]
    if(!person||before.人物[actor]?.人物ID!==person.人物ID||last.当前境界!==境界名称(person.修炼进度))
      throw Error('冲关人物或实际境界与回执不符。')
    for(const b of results){
      if(typeof b.成功!=='boolean')continue
      rows.push({actor,id:before.人物[actor]?.人物ID,from:b.原境界,target:b.目标境界,to:b.当前境界,
        success:b.成功,gain:b.增寿??0})
    }
  }
  if(r.突破)collect(r.突破.人物??args.npcName??player,[r.突破])
  for(const stage of [r.修炼,r.服药,...(r.双修?.双方??[])])if(stage)collect(stage.人物??player,stage.自动突破)
  return rows
}

export const gameplayRule={
  id:'gameplay',
  authorize({name,args,input,player,before},prior){
    if(name==='meditate')allowMeditation(input,player,before)
    if(!making(name))return
    const limit=inputLimit(input)
    if(limit===undefined)return
    const paid=prior.reduce((sum,row)=>sum+(row.production?.paid??0),0)
    if(paid+(args.quantity??1)>limit)
      deny('本轮投料上限为'+limit+'份，已用'+paid+'份。quantity 填投入份数，不能按增产后的成品数投料。')
  },
  capture(step){
    const gates=breakthroughs(step)
    const batch=making(step.name)?production(step):null
    if(gates.length||batch)return {step:step.args.step,actor:step.player,gates,production:batch}
  },
  plan({player,summary,save,audience=[]},rows){
    if(!rows.length)return
    const others=Object.keys(save.人物).filter(n=>n!==player&&audience.includes(save.人物[n].人物ID))
    const evidence={player,rows,others}
    compare(evidence,summary)
    return evidence
  },
  // 数量在正文完成即可核对。冲关可能有多次自动尝试，核验时按同一人物的回执连同事件核对。
  story(evidence,{text}){compareProduction(evidence.rows,text)},
  check(evidence,{memory,text}){
    compare(evidence,text)
    for(const item of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])])compare(evidence,item.summary)
  }
}

function conflict(message){
  throw Object.assign(Error(message),{code:'RECEIPT_CONFLICT'})
}

// 已发生的断言才与回执比较，保留假设、计划、上轮回顾和转述。
function claims(text){
  return actionClauses(text).filter(x=>x.mode!=='reported'&&x.mode!=='conditional')
    .map(x=>x.text.replace(/[“「『"][^”」』"\n]*[”」』"]/g,'').replace(/\s/g,''))
    .filter(s=>s&&!/假使|倘使|假设|倘能|假若|若是|若能|若有|若成功|一旦|本可|本能|要想|盼望|有望|有朝一日|预计|预期|打算|计划|上次|此前|曾经|从前|能否|会不会|本该|以为|想象|万一/.test(s))
}
const output=/(?:收得|收获|出炉|共得|炼成|制得|产出|制成|炼出|得到|出丹|入库|收丹|成丹)(?:了|共|一共|总计|合计|足足|仅有|整整|共计|实际|为|有|只|得|为数)*(\d+|[一二两三四五六七八九十百千万零]+)(?:枚|颗|粒|柄|件|张|具|个|把|份)/
function compareProduction(rows,text){
  const batches=rows.map(r=>r.production).filter(Boolean)
  if(!batches.length||!text)return
  for(const line of claims(text)){
    if(/并未|不曾|没能|没有|未能|尚未|不要|不能|最多|上限|不超过|至多|尝试|准备|可得/.test(line))continue
    const used=inputCount.exec(line),made=output.exec(line)
    if(!used&&!made)continue
    if(/赠予|送给|交给|转交|买下|付给|换得|出售|卖出/.test(line)&&!/炼成|炼出|产出|投料|制成/.test(line))continue
    const named=batches.filter(x=>x.name&&line.includes(x.name))
    // 未点名的产物仅在单一生产回执、且明确谈论成品时才作判断。
    if(!named.length&&made&&!/炼出|炼成|制成|产出|制得|出炉|成丹|出丹|收丹|成品|丹药|丹|符|法器|傀儡|兵器|品阶/.test(line))continue
    const matches=named.length?named:batches
    if(matches.length>1&&!/合计|一共|总计|共得|总共|共收/.test(line))continue
    const total=key=>matches.reduce((sum,b)=>sum+b[key],0)
    if(used&&number(used[1])!==total('paid'))conflict('炼制实际投料'+total('paid')+'份，请按生产回执核对消耗。')
    if(made&&number(made[1])!==total('made'))conflict('炼制实际入库'+total('made')+'件，请按生产回执核对产量。')
  }
}

const success=/(?:成功|顺利|终于|已然|已|得以)(?:地)?(?:突破|破境|晋阶|进阶|晋升|冲关)|(?:突破|冲关|破境|晋阶|晋升|进阶)(?:了|至|到|成功|顺利|告成)|(?:踏入|迈入|进入|晋入|升至|晋级到)(?:炼气|筑基|金丹|元婴|化神|炼虚)/
const failed=/(?:突破|冲关|破境|晋升|进阶)(?:又|依旧|仍然|宣告|再度|再次)?(?:失败|未成|受挫|不成|未果|未成功)|(?:未能|没有|无法|没能|并未|未曾|不曾|未|没)(?:成功)?(?:突破|破境|晋阶|晋升|进阶|踏入|迈入)/
const gain=/(?:增寿|延寿|寿元(?:上限)?增加|寿命(?:上限)?增加)(?:了|共|足足|整整)*(\d+|[一二两三四五六七八九十百千万零]+)年/
function compare({player,rows,others=[]},text){
  if(!text)return
  compareProduction(rows,text)
  const gates=rows.flatMap(r=>r.gates)
  if(!gates.length)return
  const actors=[...new Set([player,...others,...gates.map(g=>g.actor)])]
  for(const sentence of text.split(/[。！？；\n]/)){
    let actor
    for(const line of claims(sentence)){
      const named=actors.filter(n=>line.includes(n)||n===player&&/^(?:你|我|主角)/.test(line))
      if(named.length>1)continue
      if(named.length)actor=named[0]
      if(/尝试|试图|准备|冲击|能否|似乎|^若|难以|希望|不代表|并非/.test(line))continue
      const possible=gates.filter(g=>actor?g.actor===actor:g.actor===player)
      if(!possible.length)continue
      const targets=possible.filter(g=>g.target&&line.includes(g.target))
      const relevant=targets.length?targets:possible
      const didFail=failed.test(line)
      if(didFail&&!relevant.some(g=>!g.success))
        conflict(relevant[0].actor+'已有成功冲关回执，不能记为失败。')
      if(!didFail&&success.test(line)&&!relevant.some(g=>g.success))
        conflict(relevant[0].actor+'冲关未成功，不能记为破境或晋升。')
      const tier=/(?:突破至|突破到|晋升至|晋升到|迈入|踏入|进入|升至|晋级到)((?:炼气|筑基|金丹|元婴|化神|炼虚)(?:前期|中期|后期)?)/.exec(line)?.[1]
      if(tier&&!didFail&&!possible.some(g=>g.success&&g.to?.startsWith(tier)))
        conflict(possible[0].actor+'本轮冲关没有升入'+tier+'。')
      const years=gain.exec(line)?.[1]
      if(years&&!/(?:未|没|未能|没能|没有|并未|不曾|无法)(?:增寿|延寿)/.test(line)
          &&!relevant.some(g=>g.gain===number(years))&&relevant.reduce((v,g)=>v+g.gain,0)!==number(years))
        conflict(relevant[0].actor+'本轮冲关增寿与回执不符。')
    }
  }
}
