import {characterTargets} from './action-intent.mjs'

// 观战者不进名单，参战而观望的人仍占一席。这里只解析后者自己的动作。
// 按动作槽分别保存最后一条决定，撤回时回到同一槽的上一条。
const guard=/(?:只|仅|专心|专注|纯粹|全力)(?:是|做|作)?(?:防守|防御|格挡|招架|抵挡|闪避|躲闪)|(?:不|别|禁止|不许|不准|不得)(?:再|要|主动|发起|进行|做出|作出|继续)*(?:进攻|攻击|出击|反击|还手|出手|反攻|反打)/
const strike=/(?:主动|近身|发起|出招|转而|决定|改为|改成|还是|选择|开始)(?:主动|近身)?(?:攻击|进攻|出击|还手|反击)|(?:我要|我|本人|主角)(?:攻击|进攻|还手|反击)/
const prefix=/^(?:但(?:是)?|不过|本轮|这轮|现在|此刻|这次|这回|本次|今天|最终|最后|随后|接着|然后|而后|于是|还是|决定|改为|改成|当场|选择|先|就|暂时|暂|也|并|仍然|仍|仅仅|仅|只是|只|留手(?=观|等|看)|在?原地|站在原地|留在原地|保持距离|站着|静静地?|默默地?)*/
const first=/^(?:在)?(?:第一|第1|首|头一)(?:轮|回合)(?:中|里)?/
const later=/^(?:在)?(?:第[二三四五六七八九十\d]+|之后几|后续)(?:轮|回合)/
const hold=/^(?:观察|看看?(?:着|一下)?(?:她|他|对方|敌方|清楚|情况|动静|战况|局势|招式|阵法|布阵|$)|观望|静观|按兵不动|不动手|不出手|不行动|不采取(?:任何)?行动|什么也不做|不做任何动作|不参与(?:攻击|进攻)|等待(?:对方|她|他|$)|默许(?:对方|她|他))/
// 推迟双方首次交锋与主角本轮自行待命不同。前者不消耗轮次，后者给对手留出行动。
const nextStep=/^(?:下(?:一)?(?:步|楼|轮|回合|次|回)|之后|稍后|以后)/
const postpone=/^(?:把|将)?(?:第[一1]招|首招|头一招|首轮(?:交锋)?|第[一1]轮(?:交锋)?|正式交手|第一击|首次交锋|出招)(?:先|暂时)?(?:留|放|延|推迟|挪|等)(?:给|到|至|在)?/
const shared=/^(?:双方|两人|二人|我们|咱们|我俩|彼此|互相|相互)/
const opening=/^(?:开场|开局|本轮|这轮|这一轮|本回合|本次|这次|现在|当下|此时|眼下|这一步|这回|先|暂时|暂|只|仅|都|各自|还|暂且|动手前|交手前)*/
const facing=/^(?:(?:互相|相互|彼此)?(?:观察|打量|观望)(?=$|对方|彼此|双方|一眼|一下|着)|对峙|摆(?:好|开|出|个)?架势|拉开架势|按兵不动|不(?:交手|出手|出招|动手|开打|过招|进攻))/
const initiating=/(?:率先|抢先|向我|朝我|对我|先行|突然|先)(?:发起|主动|挥剑|挥拳|拔剑|近身)*(?:出手|进攻|动手|出招|攻击|攻来|打来|攻|发难)|(?:攻击|攻向|扑向|袭击)(?:我|主角)|(?:向我|朝我)(?:挥剑|挥拳)/
const proceed=/(?:交手|切磋|交锋|过招|对战|比试|打|推进)(?:了|共|满|上)?[一两二三四五六七八九十\d]+(?:轮|回合)|(?:开始|正式|立即|自由)(?:出招|交手|对攻|进攻)|(?:^|我|决定|主动|举剑)先攻/
function waitScope(f,s,body,names){
  if(!['current','future'].includes(f.stage)||f.mode==='cancel'||f.actor==='other')return
  let line=s.replace(opening,'')
  if(f.actor==='group'&&!shared.test(line)){
    const other=line.replace(/^(?:我|本人|主角)(?:和|与|跟|同)/,'')
    const name=[...names.keys()].find(n=>other.startsWith(n))
    if(name)line='双方'+other.slice(name.length)
  }
  const group=shared.test(line)
  const action=group?line.replace(shared,'').replace(opening,''):f.actor==='self'?body:line
  const personal=f.actor==='self'&&action.startsWith('的')
  const move=personal?action.slice(1):action
  const deferred=postpone.exec(move)
  if(deferred&&nextStep.test(move.slice(deferred[0].length)))
    return personal||f.actor==='self'&&/^出招/.test(move)?'self':'both'
  if(nextStep.test(action)&&/^(?:再|才)(?:正式)?(?:交手|开打|过招|出第一招)/.test(action.replace(nextStep,'')))return 'both'
  if(f.stage==='future')return f.actor==='self'&&/^(?:等到?)?下(?:一)?(?:轮|步|回合|次|楼)才(?:出手|攻击|出招|动手)/.test(action)?'self':undefined
  if(group&&facing.test(action)&&!/(?:后|再|接着|随后|然后).*(?:出招|进攻|出手|交手|攻击|反击)/.test(action))return 'both'
  if(/^(?:暂不|不|先不)(?:出招|动手|出手)$/.test(body))return 'self'
}
const resume=/^(?:自由(?:行动|出手|进攻)|交给托管|自动战斗|托管)/
const attacks=/^(?:主动|近身|直接|出手|挥剑|拔剑|发起|发动|全力|率先|留手|试探性地?)*(?:攻击|进攻|攻向|出击|反击|还手|出招|破阵|打向|击向)/
const participant=/^(?:我|本人|主角|在下)(?:与|和|同|跟)(.+?)(?:进行|开始|只|先)?(?:切磋|比试|交手|过招)/
const canceled=/^(?:取消|撤销|撤回|不再|不必|不用|停止)/
const attackTypes=new Set(['攻击','留手','精准','破甲','以伤换伤','俘获','干扰'])
const skip={类型:'跳过'}
const fail=reason=>{throw Object.assign(Error(reason),{code:'ACTION_DENIED'})}

function ownClause(s,player){
  let body=s.replace(prefix,'').replace(first,'').replace(prefix,'')
  if(player&&body.startsWith(player))body=body.slice(player.length)
  else body=body.replace(/^(?:我本人|我自己|本人|主角|在下|我)(?!们)/,'')
  return body.replace(prefix,'').replace(first,'').replace(prefix,'')
}

export function battleActions(frames,player,initial){
  const names=characterTargets(initial,player)
  let opponent,laterFree=false,laterHold=false,arrangement
  const main=[],extra=[]
  let opposed=false
  for(const f of frames){
    const s=f.direct.replace(/\s/g,'')
    if(!s||f.retain||f.delegate)continue
    let body=ownClause(s,player)
    const waiting=waitScope(f,s,body,names)
    if(waiting){
      main.push({source:f.direct,sequence:f.sequence,kind:'hold',waiting})
      continue
    }
    if(f.stage!=='current'&&f.stage!=='observed')continue
    const duel=participant.exec(s)
    if(duel&&f.mode==='act'){
      const other=names.get(duel[1])
      if(other)opponent=initial.人物[other].人物ID
    }
    if(later.test(s)&&!first.test(s)){
      laterFree=/^(?:双方|两人|我们|我)?(?:开始)?(?:各自)?(?:自由行动|自由出招|自由出手|交给托管|托管)/.test(s.replace(later,''))
      if(!/^(?:他|她|对方)/.test(s.replace(later,''))&&(guard.test(s)||hold.test(ownClause(s.replace(later,''),player))))laterHold=true
      if(laterFree)laterHold=false
      continue
    }
    // 约定只用来对照实际结阵，提议、邀请、期望不构成对独立 NPC 的命令。
    if(f.actor==='other'&&f.mode==='act'){
      if(initiating.test(s)&&!/不|没有|未|准备|打算|计划/.test(s))opposed=true
      const name=[...names.keys()].find(n=>s.startsWith(n))
      const agreed=name&&s.slice(name.length).match(/^(?:已|已经)?(?:同意|答应|答允|承诺)(?:由)?(?:他|她|自己|本人)?(?:先)?(?:布下|布置|布|结|施展)(.{1,16}阵)$/)
      const who=names.get(name)
      if(who&&agreed)arrangement={id:initial.人物[who].人物ID,art:agreed[1]}
    }
    // 后续明确交手可以取代此前的共同等待。仅改为本人观察不授权双方开打。
    const initiate=f.actor==='self'&&(/^(?:主动|率先|抢先|立即|正式)*(?:出手|动手)$/.test(body)||
      /(?:我|本人|主角)(?:决定|选择)?先手(?:攻击|进攻)$/.test(s))
    if(f.actor!=='other'&&f.mode==='act'&&(initiate||proceed.test(s))&&!/(?:不|未|暂缓|准备|提议|拒绝|等到|邀请)/.test(s)&&
        main.some(m=>m.waiting==='both')){
      main.push({source:f.direct,sequence:f.sequence,kind:'free'})
    }
    if(f.actor==='other'||f.actor==='group')continue
    if(f.undo){
      for(const stack of [main,extra])while(stack.at(-1)?.source===f.undo)stack.pop()
      continue
    }
    if(f.mode==='cancel'||canceled.test(body))continue
    const start={source:f.direct,sequence:f.sequence,firstOnly:first.test(s)}
    // “观察她攻击”中的攻击属于别人。“观察后我攻击”则明示本人另起动作。
    const pivot=body.match(/(?:之后|然后|随后|后|再|接着)(?:我|本人|主角)?(.+)$/)
    if(pivot&&attacks.test(pivot[1])&&hold.test(body))body=pivot[1]
    if(hold.test(body)){
      main.push({...start,kind:'hold'})
      continue
    }
    if(!/(?:不|别|拒绝)(?:再|要)?(?:只|仅)?(?:防守|防御|格挡|招架)/.test(s)&&
       (guard.test(s)||first.test(s)&&/(?:防守|防御|招架|格挡)$/.test(s))){
      main.push({...start,kind:'defend'})
      continue
    }
    if(f.mode!=='act')continue
    if(resume.test(body)){main.push({...start,kind:'free'});continue}
    const art=/^(?:结|布|结成|布下|布置|发动)([^，。]{1,14}阵)$/.exec(body)?.[1]
    if(art&&Object.values(initial.功法库??{}).some(x=>x.名称===art&&x.类型==='阵法')){
      extra.push({...start,art})
      continue
    }
    // 留手是攻击方式，单独描述他人的留手、请求和武器属性都不算本人出招。
    const explicit=body.replace(/^(?:用|使用|以|手持)[^，。]{1,24}?(?=留手|进攻|攻击|攻向)/,'')
    const verb=attacks.exec(explicit)
    if(!verb&&strike.test(s)){main.push({...start,kind:'free'});continue}
    if(!verb||/^(?:的|力|意图|方式|时|前|者|范围|成功率)/.test(explicit.slice(verb[0].length)))continue
    const target=explicit.slice(verb[0].length).replace(/^(?:向|对|了)/,'')
    const id=names.get(target)?initial.人物[names.get(target)].人物ID:/^(?:他|她|对方)$/.test(target)?opponent:undefined
    main.push({...start,kind:'strike',id,spare:verb[0].includes('留手'),breach:verb[0].includes('破阵')})
  }
  const exchange=main.findLast(m=>m.waiting==='both'||m.kind==='strike'||m.kind==='free')
  return {main:main.at(-1),beforeExchange:exchange?.waiting==='both'&&!opposed,side:extra.at(-1),opponent,laterFree,laterHold,arrangement}
}

export function checkDuel({opponent},participants){
  if(!opponent||!Array.isArray(participants))return
  const self=participants.find(x=>x.id==='player')
  const rival=participants.find(x=>x.id===opponent)
  if(!self||!rival||self.team!=null&&self.team===rival.team)
    fail('切磋的参战者或对手与玩家点名的对象不符。')
}

export function checkMoves(order,step){
  const {main,side,laterFree}=order.actions
  const {args,state,player,before}=step
  if(!state?.参战?.[player]||state.参战[player].离场){
    if(order.actions.opponent&&!order.spectator)fail('点名的切磋缺少主角本人。')
    return
  }
  if(order.actions.laterHold&&args.rounds>1)
    fail('后续轮有不可托管出手的要求，请先推进首轮。')
  const row=Array.isArray(args.orders)&&args.orders.find(x=>x?.id==='player')
  const a=row?.主要,b=row?.额外
  if(main?.kind==='hold'){
    if((a&&a.类型!=='跳过')||(!side&&b&&b.类型!=='跳过')||['击杀','俘获'].includes(row?.战斗目标?.类型))
      fail('主角本轮只观察、不出手。主要与未另行指定的额外动作填跳过，留手也是攻击。')
    if(args.rounds>1&&!laterFree&&!main.firstOnly)fail('主角已要求观察，不能跨轮托管攻击。')
  }
  if(main?.kind==='strike'){
    if(!attackTypes.has(a?.类型)||main.id&&main.id!==a.目标||main.spare&&a.类型!=='留手'||main.breach&&a.方式!=='破阵')
      fail('主角明确指定的攻击、目标或留手方式没有落实到本人主要动作。')
  }
  if(side?.art&&(b?.类型!=='结阵'||(before?.功法库?.[b.功法]?.名称??b.功法)!==side.art))
    fail('主角指定的结阵未落实到本人额外动作。')
}

// 缺省会自动选招。只补主角明确待命时的空位，不修改调用参数、NPC 或实际战果。
export function waitingOrders(order,args){
  if(args.event||order.actions.main?.kind!=='hold')return args
  const rows=args.orders??[]
  const row=rows.find(x=>x.id==='player')
  if(row?.主要&&row.额外)return args
  const fill=x=>({...x,主要:x.主要??skip,额外:x.额外??skip})
  return {...args,orders:row?rows.map(x=>x===row?fill(x):x):[...rows,fill({id:'player'})]}
}
