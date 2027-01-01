import {assertionParts,outcome,agrees} from './event-assertions.mjs'
import {amount,digits,additional,total,claimGroups,conflict} from './event-claims.mjs'
import {verifyBattleActs,verifyRounds} from './battle-receipts.mjs'

// 只保存战报中可验证的动作，不保存骰面、装备或整段文本。命中事件可能是未命中。
// 同一阵法的施法者、实际注灵和是否成阵来自结阵事件，不能从 orders 或战后余量推测。
export function captureBattleFacts(result,participants,prior=0,arts={},items){
  const people=participants.filter(p=>!p.离场&&!p.id.startsWith('unit:'))
  const rounds=[]
  for(const r of result.逐轮){
    if(!r.耗时秒)continue
    const actions=[]
    for(const e of r.战报??[]){
      if(!['主要','额外'].includes(e.阶段))continue
      const index=people.findIndex(p=>p.name===e.行动者)
      if(index<0)continue
      if(e.事件==='结阵')actions.push({index,art:arts[e.功法]?.名称??e.功法,charge:e.注灵,formed:e.结成})
      else if(e.未遂结阵)actions.push({index,failedArt:arts[e.未遂结阵]?.名称??e.未遂结阵})
      else if(e.事件==='物品'&&e.物品){
        const item=items?.[e.物品]
        actions.push({index,item:e.物品,label:item?.名称??e.物品,form:item?.形式,remaining:e.剩余,
          owner:e.持有者?people.findIndex(p=>p.name===e.持有者):index})
      }
      else if(['命中','俘获','干扰'].includes(e.事件)){
        const target=people.findIndex(p=>p.name===e.目标)
        actions.push({index,attack:true,target,...(e.结果&&{hit:e.结果!=='未命中'})})
      }
    }
    rounds.push(actions)
  }
  return {prior,people:people.map(p=>[p.id,p.name]),rounds,...(items&&{tracksItems:true})}
}

const unit='(?:个)?(?:轮|回合)'
const ordinal=new RegExp('第('+digits+')'+unit)
const complete=/结束|打完|结束了|完毕|收场|落幕|打罢|战罢|告终|完成/
const exchange='(?:切磋|交手|交锋|过招|对战|比试|试招|战斗|打满|打了|打完|打|战|推进)'
const count=new RegExp(exchange+'(?:了|共|只|满|完|上|持续|进行|整整|合计|总计|累计|一共|总共|共计)*('+digits+')'+unit,'g')
const direct=/^(?:本轮|这轮|全程|从头到尾|始终|一直|并|率先|当即|随后|刚刚|依然|仍然|已|了|全都|都|均|双双|也|又|各自|各|分别|紧接着|立刻|立即|抢先|突然|主动|近身|选择|挥剑|拔剑|发起|发动|向前|先|则|却|上前|直接|还|继续|出手|趁机|一齐|同时)*/
const aggressive=/^(?:攻击|进攻|反击|出击|还手|攻势|攻向|击中|命中|挥剑攻向|出招攻击)(?!的|力|性|范围|方向|指令|意图|之前|时|计划|架势|姿态|率)/
const passive=/^(?:(?:只是|仅仅|只|仅)(?:防守|招架|躲闪|格挡|闪避|旁观)|(?:并未|从未|没|没有|未曾|未)(?:主动|发起|发动)*(?:攻击|进攻|反击|出手|出击|还手))/
const charge=new RegExp('(?:注入|灌入|注灵|注了)(?:了|共|整整|足足|总共)?('+digits+')(?:点|单位|份)?(?:的)?灵气')
const unreal=/准备|请求|要求|命令|让他|让她|吩咐|可以|不妨|足以|想要|试图|尝试|打算|邀请|希望|差点|本来|原本|本应|本应当|本该|本欲|之后再|再来|欲要/

function identify(line,people){
  let rest=line.split(/看见|看到|看着|望见|见到|目睹|亲眼见证|旁观到/).at(-1)
    .replace(/^(?:随后|这轮|本轮|这次|这一轮|而后|当即|接着|最后|于是|不过|但|然而|此时|此刻|现在|同时|场中|接下来|在这一轮)*/,'')
  rest=rest.replace(new RegExp('^(?:在)?第'+digits+unit+'(?:中|里)?'),'')
  const names=people.map(([id,name],i)=>({id,name,i})).sort((a,b)=>b.name.length-a.name.length)
  if(/^(?:两人|二人|双方|他们二人|她们二人|我们俩)/.test(rest)&&people.length===2)
    return {indices:[0,1],body:rest.replace(/^(?:两人|二人|双方|他们二人|她们二人|我们俩)/,'')}
  const indices=[]
  while(rest){
    const actor=names.find(p=>rest.startsWith(p.name))??names.find(p=>p.id==='player'&&/^(?:你|主角|我)(?!们)/.test(rest))
    if(!actor)break
    indices.push(actor.i)
    rest=rest.startsWith(actor.name)?rest.slice(actor.name.length):rest.replace(/^(你|主角|我)/,'')
    if(!/^[和与及、跟同]/.test(rest)||!names.some(p=>rest.startsWith(p.name,1)))break
    rest=rest.slice(1)
  }
  return {indices,body:rest}
}

// 同一人物的实扣物品按事件计数。使用和未使用都不能靠攻击命中、持有数量或意向推算。
const useItem=new RegExp('^(?:又|已经|已|实际|共计|共|合计|一共|总共|总计|并)*(没有|并未|没|未|不曾)?(?:使用|消耗|用掉|打出|祭出|掷出|施放)了?(?:('+digits+')张)?(?:的)?([\\u4e00-\\u9fff]{0,13}?符(?:箓)?)(?=$|[向攻击打却对并后给时])')
function verifyItems(verb,owned,error,partial){
  const m=useItem.exec(verb)
  if(!m)return
  const [,denial,n,label]=m
  const same=owned.filter(a=>a.item&&(label===a.label||label===a.item||
    (label==='符'||label==='符箓')&&(a.form==='符箓'||/符(?:箓)?$/.test(a.label))))
  if(denial){
    if(same.length&&!partial)error('战报已记录用符。')
  }else if(!same.length||n&&(amount(n)>same.length||!partial&&amount(n)!==same.length))
    error('符箓名称、用量或实际使用者不符。')
}
// 注灵、开始布阵、结成是三个不同命题。只有明确的无效或改令才证明尝试失败。
const resultVerb=/(?:布下|布成|结成|布好|结好|布置好|开启|成功布置|成功结出|成形|成阵)/
const attemptVerb=/(?:结阵|布阵|施展|发动|布置|结(?=[^成阵]{1,12}阵)|布(?=[^成下好置阵]{1,12}阵))/
const focus=/^(?:了)?([^的，。]{1,14}?阵)(?!法)/
const beforeArt=/(?:给|向|为|对|将|把|在)([^，。]{1,14}?阵)(?=(?:并|已|还|暂|仍|一直|也|未|没|没有|成功|终于|不曾|尚)*$)/
function formationFacts(body,known){
  const facts=[]
  if(/维持中的|原有的|结成的|布下的/.test(body))return facts
  const success=resultVerb.exec(body)
  const attempt=attemptVerb.exec(body)
  const input=charge.exec(body)
  const move=success??attempt
  const tail=move&&body.slice(move.index+move[0].length)
  if(tail?.startsWith('的'))return facts
  const artAfter=tail&&focus.exec(tail)?.[1]
  // “发动攻击冲向某阵”“结识一位懂阵法的修士”里的动词不支配阵法。
  // 单字或多义动词需要紧接当前目录或回执中的阵名；不能仅凭后文出现“阵”字判定。
  if(move&&/^(?:发动|施展|开启|结|布)$/.test(move[0])&&(!artAfter||!known(artAfter)))return facts
  if(artAfter&&!known(artAfter)&&/后|再|接着|并且|之前/.test(artAfter))return facts
  const early=body.slice(0,(input??move)?.index)
  const prep=beforeArt.exec(early)
  const front=/^(?:的)?([^的，。]{1,14}?阵)(?:法)?(?:已然|已|还|却|终于|并|尚|没|未|没有|仍|能|成功|不曾|也|暂)*$/.exec(early)
  const art=artAfter??prep?.[1]??front?.[1]
  const named=art==='大阵'||art==='阵法'?undefined:art
  const read=(m,key,n)=>{
    if(!m)return
    const start=body.slice(0,m.index)
    const prefix=art?start.replace(art,'某阵'):start
    const tail=body.slice(m.index+m[0].length)
    const claim=outcome(prefix,tail.replace(focus,''))
    facts.push({key,n,art:named,claim})
  }
  if(input&&(art||body.includes('阵')))read(input,'charge',amount(input[1]))
  if(move&&(art||body.includes('阵')||/结成|布成|成形/.test(move[0])))read(move,success?'formed':'cast')
  return facts
}

function verifyFormation(line,people,actions,source,partial,previous,known){
  const begins=tail=>{
    const {indices,body}=identify(tail,people)
    return indices.length>0||/^(?:也|改|而是|却|已|没有|未|没|非|不曾|尚未|未能|仍|终于|成功|又)*(?:布|结|注入|向|给|成形)/.test(body)
  }
  let scope=previous
  for(const {text} of assertionParts(line,begins)){
    const {indices,body}=identify(text,people)
    const next=indices.length?indices:scope?.indices
    if(!next||!indices.length&&!begins(body)){scope=undefined;continue}
    const facts=formationFacts(body,known)
    const previousArt=indices.length?undefined:scope?.art
    // 同句承接“第几轮”时一并继承该轮证据，不能回落到全场汇总。
    const evidence=indices.length?{actions,partial}:scope.evidence
    scope={indices:next,art:facts[0]?.art??previousArt,evidence}
    for(const fact of facts){
      const art=fact.art??previousArt
      if(!art&&!body.includes('阵'))continue
      for(const index of next){
        const rows=evidence.actions.filter(a=>a.index===index&&(!art||a.art===art||a.failedArt===art))
        const yes=rows.some(a=>a.art&&(fact.key==='cast'||(fact.key==='charge'?a.charge===fact.n:a.formed)))
        const failed=rows.some(a=>a.failedArt)
        if(!agrees(fact.claim,{yes,no:!yes||evidence.partial,failed})){
          const reason=fact.key==='charge'?'结阵注灵数量与战报不符。':fact.claim==='no'?'否认了实际结阵回执。':
            fact.claim==='failed'?'没有该次结阵失败回执。':'没有该次结阵回执。'
          conflict(source+'与战斗回执不符，'+people[index][1]+reason)
        }
      }
    }
  }
  return scope
}
function verifyActor(line,people,actions,source,partial,tracksItems){
  const {indices,body}=identify(line,people)
  if(!indices.length)return
  const verb=body.replace(direct,'').replace(/^了/,'')
  for(const i of indices){
    const actor=people[i][1],owned=actions.filter(a=>a.index===i)
    const attacks=owned.filter(a=>a.attack)
    const error=s=>conflict(source+'与战斗回执不符，'+actor+s)
    if(tracksItems)verifyItems(verb,owned,error,partial)
    if(aggressive.test(verb)||/^留手(?:攻击|出击|进攻)/.test(verb)){
      if(!attacks.length)error('没有该次主动出手。')
      const target=people.findIndex(([,name])=>verb.includes(name))
      if(target!==-1&&attacks.every(a=>a.target>=0&&a.target!==target))error('攻击对象不符。')
      const aimed=attacks.filter(a=>target<0||a.target===target)
      if(aimed.length&&/^(?:击中|命中)/.test(verb)&&aimed.every(a=>a.hit===false))error('实际攻击未命中。')
      if(aimed.length&&/落空|未命中/.test(verb)&&aimed.every(a=>a.hit===true))error('实际攻击已命中。')
    }
    if(!partial&&attacks.length&&(passive.test(verb)||/^(?:只|仅|留在原地|站在原地|原地|在原地|始终|全程)+(?:观察|观望|按兵不动)(?:$|着|她|他|对手|战况)/.test(verb)||/^跳过了?(?:全部|本轮)行动/.test(verb)))error('实际已经出手。')
  }
}

// 跨事件只对明确的追加计数，普通复述不再推进一次。序号相对于本场，
// “这次交手”相对于本楼；上一楼已经发生的轮数只计入本场累计。
export function verifyCombatClaims(proof,texts,source,arts){
  const {facts,acts,roundsSettled:n}=proof
  if(!facts){
    for(const text of texts){
      verifyRounds(text,n,source)
      verifyBattleActs(acts,text,source)
    }
    return
  }
  const {rounds,prior,people}=facts
  const all=rounds.flat()
  let names
  const known=name=>{
    names??=new Set([...all.map(a=>a.art??a.failedArt),...Object.values(arts??{}).filter(a=>a?.类型==='阵法').map(a=>a.名称)])
    return names.has(name)
  }
  let previous=0
  // 省略的施术者只能来自同一事件、同一句内紧邻的动作。句号和独立记忆绝不共用。
  const starts=new Set(),lines=[]
  for(const text of texts)for(const group of claimGroups(text)){
    starts.add(lines.length)
    for(const line of group){
      if(!unreal.test(line))lines.push(line)
      else starts.add(lines.length)
    }
  }
  let scope
  // 明确分段时才允许某段少于本楼总数，避免把普通的少报也看成部分复述。
  const segmented=lines.some(s=>additional.test(s)&&[...s.matchAll(count)].some(m=>additional.test(s.slice(0,m.index))))
  for(const [i,line] of lines.entries()){
    if(starts.has(i))scope=undefined
    const order=ordinal.exec(line)
    const announced=[...line.matchAll(count)]
    const denied=/没有|并未|未曾|未|没|不到|不足/.test(line)
    if(order&&complete.test(line)&&!denied&&amount(order[1])>prior+n)
      conflict(source+'出现尚未结束的战斗轮次。')
    if(!announced.length||denied)verifyRounds(line,n,source)
    let start=0
    if(!denied)for(const match of announced){
      const value=amount(match[1])
      const phrase=line.slice(start,match.index+match[0].length)
      start=match.index+match[0].length
      const cumulative=total.test(phrase)&&!/本轮|本次|这一次|这次|本楼/.test(phrase)
      const extra=!cumulative&&additional.test(phrase)&&previous>0
      const actual=cumulative?prior+n:n
      const seen=value+(extra?previous:0)
      const exact=cumulative||/只|仅|总|一共|共计|合计|恰好|本次|这次|本楼/.test(phrase)||
        !segmented&&!order&&!/先|开始|起初|前半|头一/.test(phrase)
      if(seen>actual||exact&&seen!==actual)
        conflict(source+'的交锋轮数与战报不符，本次实际推进 '+n+' 轮。')
      previous=cumulative?n:seen
    }
    const pos=order?amount(order[1])-prior-1:undefined
    if(order&&!rounds[pos]){scope=undefined;continue}
    const partial=rounds.length>1&&!order&&!/全程|始终|从未|一直|从头到尾/.test(line)
    scope=verifyFormation(line,people,order?rounds[pos]:all,source,partial,scope,known)
    verifyActor(line,people,order?rounds[pos]:all,source,partial,facts.tracksItems)
  }
}

// 约定不能替 NPC 决策。仅在明确约定落空时告知规划和正文，不从“同意”生成阵法。
export function battleDifference(order,facts,plans){
  if(!facts.rounds.length)return
  const expected=order.actions.arrangement
  if(!expected)return
  const i=facts.people.findIndex(([id])=>id===expected.id)
  if(i===-1||facts.rounds.flat().some(a=>a.index===i&&a.art===expected.art))return
  const side=plans?.find(x=>x.id===expected.id)?.额外
  const reason=side?.类型==='结阵'?'指令与实战结果不同':side?'另有额外指令':'未指定结阵'
  return expected.id+'本次没有'+expected.art+'结阵回执（'+reason+'），以战报为准。'
}
