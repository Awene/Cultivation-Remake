import {priorLabels} from '../lib/npc/evidence.mjs'

// 同一人物改称后继续以存档主键执行。重名不代选，按长名优先分词。
export function characterTargets(save,player){
  const records=new Map()
  for(const [key,{人物ID:id,npc信息:info}] of Object.entries(save.人物)){
    if(!key||!id||key===player)continue
    for(const label of [key,info?.称呼,...priorLabels(info)]){
      if(!label||label==='初见之人')continue
      records.set(label,records.has(label)&&records.get(label)!==key?null:key)
    }
  }
  return new Map([...records].sort(([a],[b])=>b.length-a.length))
}

// 保留原始分句和语气。授权域按自己的动作、目标和先后顺序解释，不能把引文里的动词当成指令。
const quote=/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’/g
// 时间短语修饰约定时，约定可以是旧的，动作仍可在本轮执行。
const agreement=/(?:按(?:照)?|依(?:照)?|如)(?:(?:上(?:一)?(?:次|回|周|月|轮)|之前|先前|昨[日天晚]|当时|早先|此前|刚才)的?)?(?:约定|约好|承诺|商定|计划|吩咐)/g
const relativeTime=/[零一二两三四五六七八九十百千万几数半\d]+(?:个)?(?:日|天|年|月|周|时辰|刻钟|小时|分钟|秒钟?)/
const elapsed=new RegExp(relativeTime.source+'(?:之)?前')
const deferred=new RegExp('(?:过|等|再等)'+relativeTime.source+'(?:后|再)|'+relativeTime.source+'(?:之)?后(?:我|再|才)|一会儿?再')
const conditionalStart=/^(?:只有(?=等.*才)|若(?:是)?|倘若|假使|假如|如果|等(?:到)?(?=.{1,28}(?:再|才|后|时|之后|之时)))/
const virtual=/^(?:.*(?:举(?:个|一个)?例(?:子)?|(?:念|读|写|抄|记|加注|引用|朗诵|示范|标注).{0,20})[：:])|(?:我|本人|主角|在下)(?:也|还|依然|仍|只|只是|清楚地)?(?:记得|记起|回想|想起|设想|构想|想过)|(?:脑海|脑中|心中|心里|想象中|梦里|梦中).{0,14}(?:模拟|练习|演练|预演|尝试|演绎|推演|盘算)|(?:模拟|假想|预演|演练)(?:了|一遍|一下|如何|对|向|给|使用)/
const past=/(?:上(?:一)?(?:次|回|轮|周|个月|月|辈子)|昨[天日夜晚]|前[天日年]|去年|当年|当时|从前|曾经|先前|此前|早先|那时|多年前)/
const observing=/(?:见证|在旁(?:边)?看|目睹|看见|亲眼看[到见]|旁观|看到|看着|见到|听见|听到)/
// 未点名的撤回只回指上一条实义分句。带有对象的撤回由具体领域解析。
const genericUndo=/^(?:等等|但|当即|立即|我|本人|还是|现在|决定|先|又|这次|不过|其实|那)*(?:(?:撤回|撤销|取消)|(?:撤回|收回|取消|撤销)(?:刚才|上面|之前|前面|上一|上|这件|那件|这条|那条|这|那)(?:的)?(?:这个|那|个|这)?(?:提议|决定|话|步|打算|想法|条|句|条指令|动作|事)?|打消了?(?:这|那)?个?念头|收回前言|算了|作罢|反悔|改(?:了|变)?主意)(?:了|吧)?$/
const reported=/听[^，。！？]{1,10}说|听说|据说|传闻|传言|转述|听闻|听人说|听旁人说|回忆|复述|想象|梦见|听到.*说/
const hypothetical=/假装|佯装|假扮|假如|假设|如果|要是|倘若|万一|是否|能否|本来|原本|本打算|本想|打算以后|考虑(?!清楚|好了|过后|完毕|妥当)|若(?:我|是|你|他|她|给|付|用)|[?？]/
const cancel=/撤回|撤销|取消|收回(?:刚才|前言|成命|命令|指令)|打消了?(?:这|那)?个?念头|作罢|算了|反悔|改(?:了|变)?主意|收回(?:刚才的?)?(?:话|决定|提议)/
const negative=/^(?:但|不过|而|之后|随后|现在|本轮|这次|我|你|主角|又|并|也|暂时|暂|决定|明确|仍|还|今天|此刻|绝对|绝)*(?:别|不要|不再|不必|不曾|不打算|不会|不想|不许|不准|不能|不用|不(?!过)|没有|没|未曾|尚未|未|拒绝|禁止|无需)/
// 语气和发生时间独立于动作类别。“介绍一次操作”和“执行一次操作”可用同一动词。
// 保留根据旧约立即行动、否定撤回等正向路径；历史修饰语不覆盖本次改口指向的对象。
const future=/(?:明天|明日|明早|后天|来日|日后|将来|未来|另日|改天|下(?:一)?(?:次|回|轮|月|周|年)|稍后再|等以后|以后再)/
const explanation=/(?:讲解|讲述|举例|解释|科普|描述|介绍|推演|假想|讨论|演示如何|探讨|分析)(?:一下|如何|关于|如果|使用|施用|对|给|向|把|将|[「“]|.{0,16}(?:后果|方法|风险|用法|过程|原理|作用|步骤|如何|怎么))|^(?:我|本人)?(?:只|仅)(?:是)?(?:做|作)?(?:说明|讲解|介绍|讨论|分析|解释)/
const keepDecision=/(?:不|没|未|别)(?:要|再|想|曾|有|会)?(?:撤回|撤销|取消|收回|反悔|打消)/
function segments(input,{observed=false,narrator}={}){
  const clauses=[]
  // 跳过对白中的逗号和句号，名称、道具标题与命令原话仍保留在其外层分句。
  const parts=String(input??'').match(/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’|[^“「『"‘，,。；;！!？?\n]+|./gs)??[]
  let text='',scope='',reset=true
  const emit=()=>{
    text=text.trim()
    if(!text)return
    const direct=text.replace(quote,'').trim()
    const words=direct.replace(/\s/g,'')
    const wasProposal=scope==='intended'
    if(/^(?:但(?:是)?|不过|现在|实际上|最终|后来|接着|随后|眼下|我现在|我决定|我立刻|这次|这回|本轮|如今|转而)/.test(words))scope=''
    // 自己未采纳的初步方案可以在逗号后转为明确决定。条件、引语和演练不享有这个出口。
    const spoken=narrator&&words.startsWith(narrator)?words.slice(narrator.length):narrator?words.replace(/^你/,''):words
    const priorPlan=/^(?:我|本人|主角|在下)?(?:原(?:本|先)?|本(?:来)?)(?:想|欲|拟|打算)/
    if(scope==='intended'&&/^(?:我|本人|主角|在下)?(?:最后|最终|正式|现在)?(?:我)?(?:决定|确认)/.test(words))scope=''
    // 本人先取消未执行的方案，紧接着明确改选。条件句或转述不产生 tentative。
    const revisesOwn=clauses.at(-2)?.proposal&&genericUndo.test(clauses.at(-1).direct)
    // 回执核验可区分“原本想…，改对…”的两个命题。玩家授权仍须单独撤回或明确确认。
    const replacesProposal=wasProposal&&(
      (revisesOwn||!!narrator)&&/^(?:我|本人|主角|在下)?(?:改为|改成|改对|改向|改给|换成)/.test(words)||
      !!narrator&&/^(?:临念|临时|而|转而)?改(?:为|对|向|给|施于)/.test(spoken))
    if(replacesProposal)scope=''
    const tentative=!scope&&priorPlan.test(spoken)&&!reported.test(words)&&!virtual.test(words)&&
      !hypothetical.test(spoken.replace(priorPlan,''))&&!/[?？吗]$/.test(words)
    const retain=keepDecision.test(words),retract=cancel.test(words)&&!retain
    // “撤销上一轮的命令”本身是当前行为。过往、目击只描述该分句，不吞掉随后自己的动作。
    const voice=reported.test(words)||virtual.test(words)?'reported':hypothetical.test(words)||conditionalStart.test(words)||/[?？][”」』"’]$/.test(text)||
      /(?:询问|只问|请问|问道|想知道|可否|[吗么]$)/.test(words)?'conditional':''
    // 连写时，叙事里的明确改选仍是独立命题；这里不会授予玩家操作权。
    if(tentative&&narrator&&text===direct){
      const pivot=/(?:临念|临时|而)改(?=为|对|向|给|施于)/.exec(text)
      if(pivot?.index){
        const rest=text.slice(pivot.index)
        text=text.slice(0,pivot.index)
        emit()
        text=rest
        emit()
        return
      }
    }
    if(tentative)scope='intended'
    else if(voice)scope=voice
    // “服用上次炼出的丹”中的旧时间属于定语，不能覆盖当前服用或穿戴。
    const timing=words.replace(agreement,'').replace(/上(?:一)?(?:轮|次|回)(?=的?(?:产物|成品|装备|库存))/g,'').replace(/(?:上(?:一)?(?:轮|次|回)|昨[日天]|此前|之前)(?:亲手|刚刚|刚|所)?(?:炼|铸|造|制|得|获|买|换|领)(?:制|造|成|出|得|取|到|来|下|的)*的/g,'')
    const history=!retract&&!retain&&(elapsed.test(timing)||past.test(timing)||/^(?:我|本人|主角|在下)?之前(?!的)/.test(timing)||/^(?:我|本人|主角|在下)?(?:曾(?!经?用名)|刚才|方才)(?!的|那|这)/.test(timing))
    const stage=scope==='reported'||!words?'reported':scope==='conditional'||scope==='intended'?'hypothetical':
      history?'past':!retract&&(future.test(timing)||deferred.test(timing))?'future':explanation.test(words)?'explain':
      !observed&&observing.test(words)?'observed':'current'
    const mode=stage!=='current'?(stage==='hypothetical'||stage==='future'?'conditional':'reported'):
      retract?'cancel':negative.test(words)?'negative':'act'
    clauses.push({text,mode,direct,reset,stage,retain,...(replacesProposal&&{replacesProposal:true}),...(tentative&&{proposal:spoken.replace(priorPlan,'')})})
    reset=false
    text=''
  }
  for(const part of parts){
    if(/^[，,。；;！!？?\n]$/.test(part)){
      if(/[?？]/.test(part))text+=part
      emit()
      if(!/[，,]/.test(part)){scope='';reset=true}
    }else{
      text+=part
      if(/[。！？!?][”」』"’]$/.test(part)){
        emit()
        scope='';reset=true
      }
    }
  }
  emit()
  return clauses
}

export function actionClauses(input,options){
  return segments(input,options).map(({text,mode})=>({text,mode}))
}

// 一句中显式切换行为者或并列动作时，先断开事件，避免将甲的时间、数量和物品移到乙身上。
// 先遮住引号内部。留下引号本身，供物品标题、命令原话等领域自行提取。
function events(input,actors){
  const source=String(input??'')
  const stripped=source.replace(quote,s=>' '.repeat(s.length))
  const cuts=[]
  for(const m of stripped.matchAll(/(?:后|完毕|接着|然后|随后|并且|同时|并|再|又|以及|、)/g)){
    const start=m.index+m[0].length
    const next=stripped.slice(start,start+40)
    const changed=actors.some(n=>n&&next.startsWith(n))
    if(m[0]==='后'&&!changed)continue
    const left=stripped.slice(Math.max(0,m.index-90),m.index).split(/[，,。；;！!？?\n]/).at(-1)
    // “等乙再入定”中的“再”不另起本人动作，“只有等乙回来以后我才…”保留条件。
    if(/^(?:只有)?(?:我|本人|主角)?(?:等(?:待|着)?|待)/.test(left)&&
        (!changed||/才|方可/.test(next)))continue
    if(!changed&&!/^(?:把|将|交给|交予|递给|给|转给|付给|付出|转交|赠给|送给|交付|投料|打坐|静修|入定|服用|使用|施用)/.test(next))continue
    const at=m[0]==='后'?start:m.index
    if(at>0&&!/[，,。；;！!？?\n]/.test(stripped[at-1])&&m[0]!=='、'&&
      /[给付交送转收守等炼看服用令拿取练坐修定问投]|灵石/.test(left))cuts.push(at)
  }
  if(!cuts.length)return source
  let last=0,parts=[]
  for(const cut of cuts){parts.push(source.slice(last,cut));last=cut}
  return [...parts,source.slice(last)].join('，')
}

// 只标出明示的主体，省略主语的继承范围由使用方结合当前动作判断。
// 发令者与受令者分开。“请师父施术”不能扣自己的道具，“请问”“请教”也不是委托。
export function actionFrames(input,player='',names=[],options){
  const known=names.filter(n=>n&&n!==player).sort((a,b)=>b.length-a.length)
  let last
  const actors=['我','主角','本人',player,...known]
  return segments(events(input,actors),options).map((c,sequence)=>{
    const body=c.direct.replace(/\s/g,'').replace(/^(?:但(?:是)?|不过|接着|随后|然后|而后|之后|此刻|现在|本轮|这次|这回|此时|最终|最后|还是|轮到|换成|改由|由|而|至于|等到|转而|于是|先|再|又|就|只|这时|今天)*/,'')
    const self=player&&body.startsWith(player)?player:body.match(/^(?:本人|主角|在下|我自己|我本人|自己|我)/)?.[0]
    const other=known.find(n=>body.startsWith(n))??body.match(/^(?:他们|她们|他|她|师父|师傅|师兄|师姐|同伴|同门|伙伴|对方|别人|其他人|其余|你们|旁人|众人)/)?.[0]
    // “等她服药”“我等待甲的修炼结束”中，主句的等待人不是从句的动作执行者。
    // 只约束这一分句，同行、一起操作及等待结束后的新动作各自判定。
    const pending=body.slice(self?.length??0).match(/^(?:等(?:待|着)?|待)(.+)$/)?.[1]
    const awaited=pending&&(known.find(n=>pending.startsWith(n))??pending.match(/^(?:他|她|师父|同伴|众人)/)?.[0])
    if(awaited&&c.stage==='current'&&!/^(?:一起|一同|同我|与我|和我|跟我)/.test(pending.slice(awaited.length))){
      c={...c,stage:'observed',mode:'reported'}
    }
    const joint=/^(?:我们|我俩|咱们|咱俩)/.test(body)||self&&/^(?:与|和|同|跟|、)/.test(body.slice(self.length))||
      other&&/^(?:与|和|同|跟|、)(?:我|主角|本人)/.test(body.slice(other.length))
    const actual=body.split(/(?:的人是|的是)/).at(1)
    const assigned=actual&&(known.some(n=>actual.startsWith(n))||/^(?:他|她|师父|师傅|师兄|师姐|同伴|对方)/.test(actual))
    const revision=readRevision(c.direct,player)
    const actor=revision?.kind==='replace'&&!self&&other&&revision.value===other?'implicit':assigned?'other':joint?'group':self?'self':other?'other':'implicit'
    const rest=body.slice((self||other||'').length)
    const delegate=/^(?:只|先|随后|再|又|现在|还是|并|不|不要|不再|想|亲自|打算|决定|暂时|已|让人)*?(?:请(?!问|教|求)|委托(?!已|就|正式|被|是|的|到|结|收|完成|交|报酬|人|方|$)|托付|要求|嘱咐|叫|命令|吩咐|安排|指使|让)(?!我|主角|本人|自己)/.test(rest)
    const undo=actor!=='other'&&c.mode==='cancel'&&genericUndo.test(c.direct.replace(/\s/g,''))?last:undefined
    if(c.mode==='act'&&!/^(?:等等|等下|不|且慢|慢着|想了想)$/.test(c.direct))last=actor==='other'?undefined:c.direct
    if(undo)last=undefined
    const correction=revision?.kind==='replace'||/(?:改为|改成|改付|改给|改向|改对|改用|改投|换成|更正为?|修正为?|调整为|最后决定|最终决定|以.{1,18}为准)/.test(body)?'replace':
      /^(?:我|主角|本人)?(?:另|再|又|追加|加上|另外)/.test(c.direct)?'add':''
    return {...c,actor,delegate,undo,sequence,correction,revision}
  })
}

// 先保留修订动作的宾语，再让各域按自己的参数类型解析。直接从去除句首转折词的
// body 提取会把“换成乙”的乙当成新主语。省略谓语的修订本身不能发起一次新消耗。
function readRevision(direct,player){
  let s=direct.replace(/\s/g,'')
  if(player&&s.startsWith(player))s=s.slice(player.length)
  s=s.replace(/^(?:我|本人|主角|先|再|又|最后|最终|决定|现在|这次|这回|还是|就|但|改口(?:说|为)?[：:]?|那就|转而)*/,'')
  const m=s.match(/^(?:(?:把|将)?(目标|对象|人选|受术者|数量|金额|时长|时间))?(?:改为|改成|换成|换为|改选|换作|更正为|修正为|改(?=对|给|向))(.+)$/)
  if(m)return {kind:'replace',slot:m[1],value:m[2]}
  const revert=direct.match(/^(?:我)?(?:最后)?还是(.+)$/)
  if(revert)return {kind:'resume',value:revert[1]}
  if(/^(?:哦?不|不是|不对|慢着|且慢|等等|等下|等一下|打住|改(?:了|变)?主意了?)$/.test(s))return {kind:'pause'}
  if(/^(?:(?:刚才|之前|方才|前面)的?)?(?:这|那|上)?(?:一)?(?:条|道|次|个)?(?:决定|命令|指令|行动|动作|操作|话|提议)?(?:作废|无效|取消|撤回|撤销|收回)(?:了|吧)?$/.test(s)||
    /^(?:今天|暂时|全程|根本|并|还|谁都)*(?:没(?:有)?|不|别)(?:实际|真的|再|要|做任何)*(?:动手|出手|行动|执行|施术|动)(?:了|吧)?$/.test(s))return {kind:'withdraw'}
}

// 限定动作前缀，不能只凭开头有“我”就把嵌入另一谓语的动词当作自己执行。
export function directSpeaker(prefix,player){
  let s=prefix.replace(agreement,'')
  if(player)s=s.replaceAll(player,'我')
  const denied=/(?:不|未|没|拒绝|禁止|别|暂缓)/.test(s.replace(/分别|另外/g,''))
  if(!denied&&s.includes('会'))return
  if(/^(?:我|本人|主角|在下|自己|亲自|此刻|现在|当下|随即|立即|立刻|马上|当场|直接|悄悄|暗中|缓缓|当即|随手|抬(?:起)?(?:左|右)?手|悄然|明确|正式|今日|今天|此时|本轮|这次|这回|再次|再|还|也|又|就|已|只|先|才|要|决定|选择|确认|同时|分别|各|暂时|随后|接着|紧接着|接下来|然后|而后|之后|终于|于是|转而|而|但|另|另外|追加|加上|最终|最后|还是|改|成|为|换|更正|修正|不|未|没|别|没有|绝|会|并|拒绝|禁止|暂缓|真的|实际)*$/.test(s))return denied?'deny':'affirm'
}

// 只清点或询价不是对库存的变动许可。后续明确的消费、操作仍由各自的动作槽核准。
export function inspectionOnly(frame){
  const line=frame.direct.replace(/\s/g,'')
  return !['other','group'].includes(frame.actor)&&!['past','future'].includes(frame.stage)&&
    (/(?:只|仅)(?:是|要|做|需)?(?:查|看|核对|检查|清点|盘点|询|了解|问|确认|验看)/.test(line)||
      /(?:不|别|禁止|不得)(?:要|再)?(?:做任何操作|动|消耗)(?:任何|我的|这些)?(?:药材|材料|原料|物品|库存|$)|(?:其他|其余|所有)(?:的)?物品(?:一律|都)?(?:原封不动|不动)/.test(line))
}

// 钱物并列省略第二个“给”时，只有前后均为已知收件人和计量短语才补出分界。
// 不能把“给甲和乙各一件”、他人引语或者标点两侧的否定拆成两份独立授权。
export function transferFrames(input,player,names){
  const frames=[]
  const amount=/^(?:[零一二两三四五六七八九十百千万亿\d]+)(?:枚|颗|张|份|件|个|株|把|块|粒|瓶|本|只|套|柄|包)/
  let previous
  for(const frame of actionFrames(input,player,names)){
    const line=frame.direct,at=line.indexOf('给')
    // “某人先给甲，再给乙”沿用实际主体。只在同句话内连续给付时继承语境。
    if(previous&&!frame.reset&&frame.actor==='implicit'&&frame.stage==='current'&&
      /^(?:又|另|并且|并|再|接着|然后|随后|还|以及)(?:把|将|给|交给|递给|送给|付|转给)/.test(line)){
      if(previous.actor==='other'||previous.delegate)frame.actor='other'
      if(previous.stage!=='current'){
        frame.stage=previous.stage
        frame.mode=previous.mode
      }
    }
    previous=frame
    const nextName=(i)=>names.find(n=>n&&line.startsWith(n,i)&&amount.test(line.slice(i+n.length)))
    if(at<0||line!==frame.text||!nextName(at+1)){frames.push(frame);continue}
    let start=0
    const emit=end=>{
      const part=(start?'给':'')+line.slice(start,end)
      frames.push({...frame,direct:part,text:part,reset:!start&&frame.reset})
    }
    for(const m of line.matchAll(/和|与|及|、|交给|付给|给/g)){
      const after=m.index+m[0].length
      if(m.index>at&&nextName(after)){emit(m.index);start=after}
    }
    emit(line.length)
  }
  return frames
}

export function occurrences(text,labels){
  const found=[]
  for(let i=0;i<text.length;){
    const label=labels.find(n=>text.startsWith(n,i))
    if(label){found.push({label,at:i});i+=label.length}
    else i++
  }
  return found
}
