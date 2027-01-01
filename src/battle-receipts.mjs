import {battleActions,checkDuel,checkMoves} from './battle-intent.mjs'
import {actionFrames} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const encounter=/切磋|交手|交锋|开战|出战|对战|比试|过招|试招|打斗|战斗|开打|续战/
const count='(\\d+|[零一二两三四五六七八九十百]+)(?:个)?(?:轮|回合)'
const rounds=new RegExp('(?:切磋|交手|交锋|过招|对战|比试|试招|战斗|防守|打完|打了|打满|打|推进|托管|续战)(?:了|共|只|满|完|上|持续|进行|整整){0,3}'+count)
const until=new RegExp('(?:只|仅|最多|至多|不超过|限定|限于|不得超过)'+count+'|(?<![第\\d一二两三四五六七八九十])'+count+'(?:后|就|即|完|为止)*(?:停止|停手|停笔|停下|为止)')
const number=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const retracted=/(?:撤回|取消|撤销|放弃|收回|推迟|暂缓|拒绝|停止|不再|先不|不要|不想|不准|禁止|别)(?:刚才|之前|原先|这次|本次|本轮|继续|的|再|那场)*(?:切磋|挑战|开战|战斗|决斗|交手|开打|出战|比试|交锋|试招|推进战斗|打了)/
const truce=/停战|休战|罢战|结束(?:了)?(?:这场|这次|本场|本次|本轮|一场)?(?:战斗|交锋|切磋|比试|对战)|双方(?:立即|立刻)?收手/
const fightAgain=/继续(?:战斗|切磋|攻击|交手|打)|开战|开打|应战|续战|同意(?:交手|切磋)/
const proposal=/提议|商议|邀请|征求|询问|等待答复|请示|打算|准备/
const historic=frame=>frame.stage?frame.stage!=='current':frame.mode==='reported'||frame.mode==='conditional'
const ordersToOthers=/(?:命令|指挥|吩咐|下令|号令|勒令|指示|要求|嘱咐)(?!我|主角|本人|自己)/
const watching=/(?:只|仅|在旁|一旁|旁边|留在旁边)(?:是|作|当|做|在旁|在一旁)?(?:观战|观看|旁观)|不(?:参加|参与|参战|上场|加入战斗)(?:(?:本次|这场)?(?:切磋|比试|战斗|交锋|交手))?$/
const changeCount=new RegExp('^(?:我|本轮|现在|决定|改为|改成|更正为|调整为|换成|只|最多)*'+count+'$')

// 只有明确限定才约束工具，不用一句“防守”推断所有随行或下一轮的动作。
export function battleIntent(input,player,initial){
  const frames=actionFrames(input,player,Object.keys(initial.人物))
  let background=false,allowed,limit,lastDuel,stop=false,noAuto=false,spectator=false
  for(const frame of frames){
    const s=frame.direct.replace(/\s/g,'')
    const givingOrder=frame.delegate||ordersToOthers.test(s)
    if(frame.stage==='observed'&&frame.actor==='self'&&!givingOrder&&watching.test(s))spectator=true
    if(historic(frame)||frame.actor==='other'||givingOrder||!s){
      if(encounter.test(frame.text))background=true
      if(!s||historic(frame))continue
    }
    const retract=frame.undo&&lastDuel===frame.undo
    if(frame.actor==='other'&&!/双方|两人|我们/.test(s)){
      if(allowed===false&&/已(?:经)?(?:答应|同意)|应战/.test(s))allowed=true
      continue
    }
    if(givingOrder||frame.retain)continue
    if(watching.test(s)){spectator=true;continue}
    if(frame.mode==='act'&&encounter.test(s))lastDuel=frame.direct
    const cap=until.exec(s)
    // “只打第一轮”重新限定刚才的交锋。普通的“第一轮她结阵”只是描述次序。
    const firstOnly=lastDuel&&/(?:只|仅)(?:打|进行|交手|切磋)(?:到)?第(?:一|1)(?:轮|回合)/.test(s)
    const n=rounds.exec(s)?.[1]??(firstOnly?'1':lastDuel&&frame.correction==='replace'?changeCount.exec(s)?.[1]:undefined)
    if(/(?:不|别|禁止|无需|不要|不许|不准)(?:再|连续|自动|进入)*托管/.test(s))noAuto=true
    if(/(?:不要|拒绝|不愿|不同意|暂不|别|不打算|不想|不)(?:立即|立刻)?停战|不(?:会|再)?取消/.test(s))continue
    if(truce.test(s)&&frame.mode==='act'&&!cap&&!n&&!/(?:提议|请求|建议|尝试|之后|随后|然后|再结束|后结束)/.test(s)){
      stop=true
      allowed=false
      continue
    }
    if(retracted.test(s)||retract){
      allowed=false
      limit=undefined
      continue
    }
    if(encounter.test(s)&&proposal.test(s)&&!/已同意|已答应/.test(s))allowed=false
    else if((encounter.test(s)||fightAgain.test(s)||n)&&frame.mode==='act'){
      allowed=true
      stop=false
      if(encounter.test(s)||fightAgain.test(s))spectator=false
      if(n)limit=number(n)
    }
    if(cap)limit=Math.min(limit??Infinity,number(cap[1]??cap[2]))
  }
  const actions=battleActions(frames,player,initial)
  const defend=['hold','defend'].includes(actions.main?.kind)
  const firstOnly=defend&&(actions.main.firstOnly||actions.laterFree)&&!actions.laterHold
  return {allowed,stop,background,spectator,limit:noAuto?Math.min(limit??Infinity,1):limit,defend,firstOnly,actions}
}

export function authorizeBattle(step){
  const {name,input,player,initial,state,args}=step
  if(name!=='create_battle'&&name!=='advance_battle')return
  const order=step.battleIntent??battleIntent(input,player,initial)
  const {stop,allowed,background,spectator,limit,defend,firstOnly}=order
  const advance=name==='advance_battle'
  const waiting=advance&&order.actions.beforeExchange&&!spectator&&state?.参战?.[player]&&!state.参战[player].离场
  if(waiting&&(!initial.战况||!['停战','接受求饶'].includes(args.event)))
    throw Error('双方约定本轮暂不交手。保留观察和准备，直接交接，不推进战斗或编写交锋结果。')
  if(advance&&args.event==='停战')return
  if(stop)throw Error('已要求立刻停战，只能以停战事件处理，不可再推进交锋。')
  if(advance&&args.event==='接受求饶')return
  if(allowed===false)throw Error('切磋已撤回或仍在征求同意，不能直接排阵或推进战斗。')
  if(spectator&&(advance?state?.参战?.[player]&&!state.参战[player].离场:args.participants?.some(p=>p.id==='player')))
    throw Error('本轮主角明确只在旁观看，不得替主角参战或出手。')
  if(!advance){
    if(!spectator)checkDuel(order.actions,args.participants)
    if(background&&allowed==null&&args.battleType==='切磋'&&args.participants?.some(x=>x.id==='player'))
      throw Error('仅有询问、旧事或旁人的切磋，尚无主角参加切磋的决定。')
    return
  }
  const n=args.rounds??1
  if(limit!=null&&n>limit)throw Error('本次战斗最多授权 '+limit+' 轮，不能超出授权连续托管。')
  // 主要动作留空会由引擎托管，可能自动攻击。只校验主角本人的指令。
  checkMoves(order,step)
  if(order.actions.main?.kind==='hold'||!defend||!state?.参战?.[player]||state.参战[player].离场)return
  const action=Array.isArray(args.orders)&&args.orders.find(row=>row?.id==='player')?.主要?.类型
  if(!['跳过','保护','辅助','挣脱'].includes(action)||n>1&&!firstOnly)
    throw Error('主角只防守，不得代为攻击或留空托管出手。可明确跳过主要动作。')
}

// 只取真实发生的出手与跳过。命中事件包括被闪避的攻击，格挡、反伤不算防守方出手。
// 工具 orders 可能被受控、问心蛊或战况临时改变，不能当作执行结果。
export function battleActs(result,participants,boundId){
  const rounds=result.逐轮.filter(x=>x.耗时秒>0)
  if(!rounds.length)return []
  const events=rounds[0].战报??[]
  const rows=[]
  for(const {id,name,离场} of participants){
    if(离场||id!=='player'&&(!boundId||id!==boundId))continue
    const acts=events.filter(e=>e.行动者===name&&(e.阶段==='主要'||e.阶段==='额外'))
    const attacked=acts.some(e=>['命中','俘获','干扰'].includes(e.事件))
    const idle=['主要','额外'].every(p=>acts.some(e=>e.阶段===p&&e.事件==='跳过'))
    if(attacked||idle)rows.push({id,name,attacked})
  }
  return rows
}

const claimed=/^(?:当即|随即|立刻|率先|抢先|仍然|依然|却|又|已|主动|立即|继续|发起|发动|近身|挥剑|拔剑|上前|直接|向前|选择|突然)*(?:攻击|出击|进攻|反击|还手|出手攻击|出手反击|发动攻势)(?!的|时|前|欲|打算|之际|力|性|方向|范围|意图|计划|命令|架势|姿态)/
const heldBack=/^(?:在这轮|本轮|这轮|全程|从头到尾|始终|依然|一直|仍|都|也|并|完全|只是)*(?:只(?:是)?(?:招架|防守|闪避|格挡)|(?:没有|未曾|并未|从未|没|未)(?:主动)?(?:攻击|进攻|出手|出击|还手)|跳过(?:了)?(?:全部|本轮)行动)/

// 单轮且点名的陈述才可对照。多轮先守后攻、被动受击、假设、命令或引用不据此归责。
export function verifyBattleActs(rows,text,source){
  if(!rows?.length||!text)return
  for(const f of actionFrames(text)){
    if(historic(f)||f.delegate||f.mode==='cancel')continue
    const s=f.direct.replace(/\s/g,'').replace(/^(?:随后|这轮|本轮|这次|这一轮|而后|当即|接着|最后|于是|不过|但|然而)*/,'')
    const actor=rows.find(x=>s.startsWith(x.name))??rows.find(x=>x.id==='player'&&/^(?:你|主角|我)(?!们)/.test(s))
    if(!actor)continue
    const body=s.startsWith(actor.name)?s.slice(actor.name.length):s.replace(/^(?:你|主角|我)/,'')
    if(actor.attacked?heldBack.test(body):claimed.test(body)){
      const reason=actor.attacked?'实际已经出手，不得写成全程没有进攻。':'实际跳过了主要与额外动作，不得写成主动攻击。'
      throw Object.assign(Error(source+'与战斗回执不符，'+actor.name+reason),{code:'RECEIPT_CONFLICT'})
    }
  }
}

const denied=/(?:没有|没能|未曾|并未|尚未|未)(?:真正|实际|发生|开始|继续)*(?:开打|交手|交锋|切磋|开战|过招|战斗)|(?:拒绝|取消|暂缓|推迟)了?(?:比试|交手|切磋|交锋)/

// 跳过旧事、条件、计划和引语，保留原数字位置。第 N 轮是序号，不能当成本楼推进量。
function* statements(text){
  let cursor=0
  for(const frame of actionFrames(text)){
    const start=text.indexOf(frame.text,cursor)
    if(start<0)continue
    cursor=start+frame.text.length
    if(historic(frame))continue
    const s=frame.text.replace(/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’/g,m=>' '.repeat(m.length))
    if(proposal.test(s)||/约好|约定|计划|预定|预计|下(?:一)?(?:轮|楼|步)|接下来|等到|将要|原定|累计|总计|先前|刚才|上一场|上场|明[日天]|之后|打算|还要|还需/.test(s))continue
    if(denied.test(s)){yield {denies:true};continue}
    if(frame.mode!=='act'||/(?:没有|并未|未能|不曾|不足|不到|差点)/.test(s))continue
    const match=rounds.exec(s)
    if(match)yield {n:match[1],at:start+match.index+match[0].indexOf(match[1])}
  }
}

// 交接阶段仅校正战报所在节拍的实战数值。其他面板、旧事和模型原始参数保持不变。
export function normalizeBattleHandoff(beats,battle){
  if(!battle?.roundsSettled)return beats
  return beats.map(beat=>{
    if(beat.panelId!==battle.panelId||!beat.summary)return beat
    let summary=beat.summary
    for(const {n,at} of [...statements(summary)].reverse()){
      if(n&&number(n)!==battle.roundsSettled)
        summary=summary.slice(0,at)+battle.roundsSettled+summary.slice(at+n.length)
    }
    return summary===beat.summary?beat:{...beat,summary}
  })
}

// 本次计时轮数取推进回执。停战也有一条展示记录，但不占战斗轮次。
export function verifyRounds(text,actual,source){
  if(!text||!Number.isSafeInteger(actual))return
  for(const {denies,n} of statements(text)){
    const reason=denies?actual>0&&'否认已经结算的交锋。':
      number(n)!==actual&&'的交锋轮数与战报不符，本次实际推进 '+actual+' 轮。'
    if(reason)throw Object.assign(Error(source+reason),{code:'RECEIPT_CONFLICT'})
  }
}
