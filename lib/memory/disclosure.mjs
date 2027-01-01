import {otherSubject,priorLabels} from '../npc/evidence.mjs'
import {mentions,narration,positions} from '../npc/narration.mjs'
// 只复核本轮要扩展的知情范围。已结算历史仍按原来的事件增量重放。
const signal=/接头暗号|暗号|口令|密语|接头语/
const cacheLocation=/^([^，。；]{2,30}?)(暗藏|藏着|藏有|埋着|埋有|放着|放有)([^，。；]{2,24})[。]?$/
const transfer=/告诉|告知|转告|转述|透露|传达|传给|传音|说给|说出|说了|说明|告了|道出|复述|交代|讲明|讲给|坦白|说|道(?=[“：:「])/
const uncertain=/尚未|并未|未曾|未能|没有|没能|不曾|不会|不想|不肯|不愿|不准|不要|不可|不许|不再|不能|别再|拒绝|阻止|差点|险些|准备|打算|正要|想要|将要|如果|假如|假设|倘若|听说|据说|传闻|回忆|曾经|上回|上次|以为|假装|谎称|谎话|假话|故意说错|骗|改口|说谎|只说了?一|一部分|半句|一半|片段|残缺|[?？]/
const incomplete=/(?:[前后头末]面?[一二两三四五六七八九十几\d]+个?字|一半|片段|部分|咽回|咽了回)/
const partial=/[未没不别勿](?:曾|再|想|敢|愿|会|肯|要|准|许|曾经)?(?:把|将|向|给|对|说|讲|告|转|道|传|提|透露|复述)/
function signalValue(event) {
  for(const source of [event.quote,event.summary]){
    const m=/(?:接头暗号|暗号|口令|密语|接头语)(?:约定为|定为|改为|就是|是|为|叫|[:：]|(?=[「“『"]))[\s「“『"]*([\p{Script=Han}A-Za-z0-9]{2,18})(?=[。”」』"，！？、\s；]|$)/u.exec(source??'')
    if(m)return m[1]
  }
}
const fact=s=>String(s??'').replace(/[\s。，、,；！“”「」『』"：:]/g,'')
function refersTo(event,text,events,sender){
  const value=signalValue(event)
  if(value){
    const stated=signalValue({quote:text})
    if(stated)return text.split(/[。；！？!?，,]/).some(line=>signalValue({quote:line})===value&&
      !/(?:假设|如果|假如|否认|是否)(?:原来的?)?(?:暗号|口令|密语)|(?:吗|么|呢)$/.test(line))
    if(text.includes(value))return !/(?:不是|并非|否认|不可能是|绝非|假设)$/.test(text.split(value)[0])
    // 存在两条可能的口令时，单说“原来的口令”不能指定任意一条。
    // 没有说出原文时，只接受作为传达宾语的完整暗号。提及其存在或谈论片段不等于送达。
    const object=/(?:把|将)(?:原来的?|原先的?|原|那条|这条|完整的?)?(?:接头暗号|暗号|口令|密语|接头语)(?=(?:完整地?|全部|如实|亲口|悄悄|低声|轻声|全都)*(?:说|告诉|转|告知|透露|传|交代|复述))|(?:原来的?|原先的?|原|那条|这条|完整的?)?(?:接头暗号|暗号|口令|密语|接头语)(?:了|一遍)?[。！]?$/
    return object.test(text)&&!/(?:假|另一个|另一条|别的|不同的|新的|新|有个|有)(?:暗号|口令|密语)|(?:暗号|口令|密语)(?:的|有|共|改|只|几|长|需|很|不|尚|还)/.test(text)&&
      !events.some(e=>e.id!==event.id&&e.type==='秘密'&&e.status!=='corrected'&&
        e.knownBy?.includes(sender)&&signalValue(e)&&signalValue(e)!==value)
  }
  // 关键词用于找到候选事件。知道地点和知道“某物藏在某地”是两件事。
  const source=fact(event.summary)
  if(source&&fact(text).includes(source)){
    const [prefix,suffix]=fact(text).split(source)
    // 明确反驳此说只能证明讨论过。没有肯定传达完整事实的依据。
    if(/^(?:这|的)?(?:传言|说法|消息|传闻)(?:是假的|纯属谣言|是虚构的|并非事实|并不属实)/.test(suffix))return false
    return !/(?:不是|否认|假如|若是|并非|假设|谣言|并未|不曾)$/.test(prefix)
  }
  // 单一藏物事实可交换地点和物件的语序，但两端、动作与地点限定都要完整。
  // 多项秘密不会因只说了其中一件就共享整条记录。
  const location=cacheLocation.exec(event.summary??'')
  if(location){
    const [,place,verb,object]=location
    const action=verb.includes('藏')?'藏':verb[0]
    const clause=text.split(/[，。；！？]/)
    for(const line of clause){
      const at=line.indexOf(object)
      if(at<0||/(?:不是|并非|不曾|拒绝|没有|如果|假如|假设|难道|是否|听说)/.test(line))continue
      const rest=line.slice(at+object.length).replace(/^(?:被|就|已|暗|秘|曾)*/,'')
      if(rest.startsWith(action+'在'+place)||rest.startsWith(action+'于'+place))return true
    }
  }
  const anchors=(event.keywords??[]).filter(k=>typeof k==='string'&&k.length>=2&&text.includes(k)&&
    !/^(秘密|约定|见闻|旧事|主角|传音|神识|消息)$/.test(k))
  const unique=k=>!events.some(e=>e.id!==event.id&&e.status!=='corrected'&&e.knownBy?.includes(sender)&&
    (e.keywords?.includes(k)||e.summary?.includes(k)))
  if(event.type!=='秘密')return anchors.some(unique)
  // “把某物的藏处告诉他”是完整转告位置的指代。仅提到某物或某地不扩大整条旧事。
  if(/[；;]|[，。](?=\S)|另外|以及|同时/.test(event.summary??''))return false
  if(!/(?:藏|位于|埋在|放在|存放|所在|位置|下落)/.test(source))return false
  const compact=fact(text)
  return anchors.some(k=>{
    if(!unique(k)||!source.includes(k))return false
    const after=source.slice(source.indexOf(k)+k.length)
    if(!/^(?:被|就|已|暗|秘|曾)*(?:藏|位于|埋|放在|存放|所在|的?位置|的?下落)/.test(after))return false
    const pos=compact.indexOf(k)
    const rest=compact.slice(pos+k.length)
    return /(?:将|把)$/.test(compact.slice(0,pos))&&
      /^的?(?:位置|所在|藏处|藏身之处|下落|藏匿地点|具体地点)(?:一五一十|原原本本|如实|全部|完整地?)?(?:告|说|转|传|透露|道)/.test(rest)
  })
}

// 雪谷精简档没有“玩家名”，与回合入口使用同一主角，不能漏掉第三人称叙事。
const heroName=save=>save.玩家名??(save.人物?.沈青舟&&!save.人物.沈青舟.npc信息?'沈青舟':undefined)
export function identities(save,player=heroName(save)){
  const names=new Map()
  function put(label,id){
    if(!label||label==='初见之人'||!id)return
    names.set(label,names.has(label)&&names.get(label)!==id?null:id)
  }
  for(const label of ['你','我','主角','玩家',player])put(label,'player')
  for(const [name,p] of Object.entries(save.人物)){
    if(!p.npc信息)continue
    put(name,p.人物ID)
    put(p.npc信息.称呼,p.人物ID)
    for(const label of priorLabels(p.npc信息))put(label,p.人物ID)
  }
  return [...names].sort(([a],[b])=>b.length-a.length)
}

// 撤回和重新授权也要绑定内容。同一收件人的另一件秘密不能借用这次决定。
function topic(event,line){
  const value=signalValue(event)
  if(value)return signal.test(line)||line.includes(value)
  const text=fact(line),summary=fact(event.summary)
  if(summary&&text.includes(summary))return true
  const object=cacheLocation.exec(event.summary??'')?.[3].replace(/^[一二两三四五六七八九十百几\d]+[枚件把个卷册张颗块]/,'')
  return !!(object&&text.includes(object)||event.keywords?.some(k=>
    typeof k==='string'&&k.length>=2&&summary.includes(k)&&text.includes(k)&&!/^(?:秘密|旧事|传音|主角|消息)$/.test(k)))
}

// 引语是说话内容，不是第二套收发人。按本轮的实际对象逐件裁定，
// 一句“告诉他别再问”不构成对任意秘密的授权。
const hush=/一言不发|沉默|闭口不言|什么也不说|守口如瓶|不作声|不说话|绝口不提|守住|不外传|保密/
const refuse=/拒绝|(?:不|未|没|别|勿|无意|休想|没法)(?:会|再|肯|能|想|可以|愿意?|打算|许|准|准备|要|决定)*(?:向|对|给|把|将|告诉|告知|转告|传|答|开口|讲|说|提|透露|揭晓|泄露|分享|公开|道出|回答)/
const revise=/改为|改成|改口|换成|转而|改主意|最终决定|最后决定/
const privateChannel=/传音|密语传声/
const whisper=/低声|轻声|低语|私语|私下|悄声|耳语|耳边|附耳|压低.{0,4}声|只用.{1,8}听见|只有.{1,15}听[得到见]|传音/
function medium(line){
  if(privateChannel.test(line))return '传音'
  if(whisper.test(line))return '私语'
  if(/当众|高声|大声|公开/.test(line))return '公开'
}
function subjects(event,line,events){
  const specific=events.filter(e=>e.type==='秘密'&&e.status==='active'&&e.knownBy?.includes('player')&&
    (signalValue(e)?line.includes(signalValue(e)):topic(e,line)))
  if(specific.includes(event))return 'same'
  if(specific.length)return 'other'
  if(topic(event,line))return 'same'
  return signal.test(line)?'other':null
}
function spokenDecision(speech,event,events){
  // 分句分别保留肯定、否定的宾语。否定可以在条件后、句尾，或脱开前一分句的宾语。
  let decision,focus
  for(const line of speech.split(/[。！？；，,;!?\n]/)){
    if(!line)continue
    const target=subjects(event,line,events)
    if(target)focus=target
    if(focus==='other')continue
    if(hush.test(line)||refuse.test(line)||partial.test(line)||incomplete.test(line))decision=false
    else if(target==='same'&&refersTo(event,line,events,'player'))decision=true
  }
  return decision
}
function withheld(input,names,recipient,event,events,delivery){
  const source=String(input??'')
  if(!source)return false
  const {main,ends,quotes}=narration(source)
  const boundaries=new Set([...ends,...[...main.matchAll(/[。！？；，,;!?\n]/g)].map(m=>m.index+1),main.length])
  let stop=false,lastWasMessage=false,offset=0,authorized=false,previousTargets=[],channel
  for(const end of [...boundaries].sort((a,b)=>a-b)){
    const raw=main.slice(offset,end)
    const spoken=source.slice(offset,end)
    const part=raw.replace(/[。！？；，,;!?\n]$/,'').trim()
    const words=[]
    for(const [a,b] of quotes)if(a>=offset&&b<=end&&/[说问道讲答：:]\s*$/.test(main.slice(offset,a)))
      words.push(source.slice(a+1,b-1))
    offset=end
    if(!part||/听说|据说|回忆|上次|传闻/.test(part))continue
    const persons=mentions(part,names)
    if(persons[0]?.at===0&&persons[0].id!=='player')continue
    const named=persons.filter(p=>p.id!=='player')
    const relevant=!named.length||named.some(p=>p.id===recipient)
    const relates=subjects(event,spoken,events)
    const send=transfer.test(part)||/泄露|透露|分享|公开/.test(part)
    const revision=revise.test(part)
    if(/(?:询问|问|请示).*[：:]\s*$/.test(part)&&(signal.test(spoken)||transfer.test(spoken))){
      if(!authorized||relevant)stop=true
      continue
    }
    const decision=words.length?spokenDecision(words.join('。'),event,events):undefined
    if(relates==='other'&&event.type==='秘密'){
      if((send||revision)&&relevant&&(!authorized||revision)&&!partial.test(part)&&!refuse.test(part)&&decision===undefined)stop=true
      lastWasMessage=false
      continue
    }
    const cancel=/(?:撤回|撤销|取消|收回|作罢|算了|暂缓)(.*)$/.exec(part)
    if(cancel){
      const what=cancel[1]
      const targets=named.length?named:previousTargets
      if((!targets.length||targets.some(p=>p.id===recipient))&&
         (transfer.test(what)||signal.test(what)||lastWasMessage&&/^(?:刚才的?|这次的?|上一次的?)?(?:决定|行动|此事|那件事|了)?$/.test(what)))stop=true
      continue
    }
    if(/^(?:我)?(?:等等|等一下|且慢|稍等)$/.test(part))continue
    if(hush.test(part)&&relevant){stop=true;continue}
    const resume=lastWasMessage&&revision&&named.length
    if(!send&&!signal.test(part)&&!resume&&!refuse.test(part)){
      if(!revision)lastWasMessage=false
      continue
    }
    lastWasMessage=true
    const targets=named.length?named:previousTargets
    previousTargets=targets
    if(!relevant){
      // 只向甲交代“对乙保密”，外层说话的受众依然只有甲。对另一人的拒绝
      // 不撤销已经给当前收件人的许可，除非玩家改换了受众。
      if(!refuse.test(part)&&!partial.test(part)&&(!authorized||revision||decision!==false)&&(
        revision||/(?:只|仅|唯独|单独)(?:把|将|向|对|告诉|转告|给|让)/.test(part)||
        !authorized&&!uncertain.test(part)&&named.some(p=>/(?:传给|交代|告知|告诉|转告|向|给|对)$/.test(part.slice(0,p.at)))))stop=true
      continue
    }
    if(!named.length&&targets.length&&!targets.some(p=>p.id===recipient)&&!relates)continue
    if(decision===false||refuse.test(part)||partial.test(part)||incomplete.test(part)||
       uncertain.test(part.replace(/改口/g,''))||/不得外传|是否|考虑|想过/.test(part)){
      stop=true
      continue
    }
    if(!(send||resume)||!targets.some(p=>p.id===recipient))continue
    // 直接指定对白时，外层的“说”只许可这段对白。闲谈不能解除此前的拒绝。
    if(event.type==='秘密'&&words.length&&decision!==true){
      if(!authorized||revision)stop=true
      continue
    }
    if(stop&&!relates&&!resume&&!/这件事|那件事|这条消息|那个秘密|这条秘密|原话|如实相告/.test(spoken))continue
    if(authorized&&!relates&&!resume)continue
    authorized=true
    channel=medium(part)
    stop=false
  }
  if(stop)return true
  const actual=medium(delivery)
  return channel==='传音'&&actual!=='传音'||channel==='私语'&&actual==='公开'
}

// 仅同一传达动作可构成证据。外层叙述决定发信人和收信人，对白只能补足内容。
// 从可见正文定位引文，不能先剪下引语再把其中的“你”当成现实中的传达者。
function* disclosures(text,scan,start,end){
  const {main:mask,ends}=scan
  const boundaries=/[，,。；;！!？?\n]/g
  let offset=0
  const cuts=[...mask.matchAll(boundaries),...[...ends].map(index=>({index,0:''})),{index:text.length,0:''}]
  for(const cut of cuts.sort((a,b)=>a.index-b.index||a[0].length-b[0].length)){
    const left=Math.max(start,offset),right=Math.min(end,cut.index)
    if(right>left){
      const context=mask.slice(offset,cut.index+cut[0].length)
      const direct=mask.slice(left,right)
      // 前后省略的是修饰语或内容时不可借半句推断已经传达。
      if(!uncertain.test(context)&&!partial.test(context)&&
         !/^\s*(?:若|倘|假使|万一)|想(?:把|将|向|对|告诉|转告)|试图|意欲|本想|考虑|拟于|明晚|明日|届时|虚构|戏文|信中写|信里写/.test(context)&&
         !incomplete.test(context)){
        yield {line:direct,content:text.slice(left,right),start:left,end:right}
      }
    }
    offset=cut.index+cut[0].length
    if(offset>=end)break
  }
}

// 说话者、动词和受众都来自同一段外层叙述。不能用内层引语的“你”替换传达对象。
function* messages(visible,scan,names,start,end){
  for(const span of disclosures(visible,scan,start,end)){
    let {line,content,start:at,end:to}=span
    // “你压低声音，对某人说”可沿用紧邻、单一、有名的主语。不能跨句借用别人。
    if(/^\s*(?:向|对|给|与|同|跟)/.test(line)&&at>start){
      const lead=scan.main.slice(Math.max(start,at-48),at).match(/[^。，；！？,;\n]{1,46}[，,]$/)?.[0]
      const actors=lead&&mentions(lead,names)
      if(actors?.length===1&&actors[0].id&&!uncertain.test(lead)&&!partial.test(lead)&&
          /^(?:压低(?:了)?(?:声音|嗓子|嗓音)|俯身|凑近|靠近|点头|摇头|低下头)[，,]$/.test(lead.slice(actors[0].end))){
        at-=lead.length
        line=lead+line
        content=visible.slice(at,to)
      }
    }
    const people=mentions(line,names)
    const from=people[0]
    if(!from?.id||otherSubject.test(line.slice(from.end)))continue
    if(/(?:请|叫|让|要求|命令|转述|听闻|听到|转告)$/.test(line.slice(0,from.at)))continue
    const verb=transfer.exec(line.slice(from.end))
    if(!verb)continue
    verb.index+=from.end
    const recipient=people.find(p=>p.id!==from.id)
    if(!recipient?.id)continue
    // “把原话告诉了某人”与“向某人转述”。有人在旁、听到名字、受人要求转述均不算送达。
    const intro=line.slice(from.end,Math.min(recipient.at,verb.index))
    const group=[recipient]
    for(const next of people.slice(people.indexOf(recipient)+1)){
      if(!next.id||!/^(?:和|与|、|及|还有)$/.test(line.slice(group.at(-1).end,next.at)))break
      group.push(next)
    }
    if(people.some(p=>p.at>from.at&&p.at<verb.index&&p.id!==from.id&&!group.includes(p)))continue
    if(/(?:叫|请|让|命令|要求|提醒|想让|嘱咐)/.test(intro))continue
    if(recipient.at>verb.index){
      const gap=line.slice(verb.index+verb[0].length,recipient.at)
      if(!/^(?:了|给|过|与|于|向|到|给了)?$/.test(gap))continue
    }else if(!/(?:向|对|给|与|同|跟)$/.test(intro))continue
    const tail=line.slice(group.at(-1).end)
    if(otherSubject.test(tail)||/^(?:的|一旁|不许|不要|别|提醒|让|请|叫|问)/.test(tail))continue
    for(const p of group)yield {sender:from.id,receiver:p.id,content,start:at,end:to}
  }
}

const cannotHear=/(?:未能|没有|没能|没|并未|未曾|不曾|无法|未)(?:听见|听清|听到|听懂|听明白|收到|接到)|听不[清见到懂]|只(?:看见|看到|见到|能看见|能看到)/
const lost=/(?:未能|未曾|并未|没有|没能|没|未|无法|尚未)(?:送达|收到|传到|传出|听到|听见|听清)|传音.{0,5}(?:失败|被阻|被截|阻断|中断|消散)|听不[清见到懂]/
function missed(scan,end,names,receiver){
  // 证据必须带着紧随其后的收听结果，不能靠截短 quote 去掉“对方没有听见”。
  const next=scan.main.slice(end).trimStart().replace(/^[，,。；;！!？?]+/,'').split(/[。；;！!？?\n]/,1)[0]
  const fail=lost.exec(next)
  if(!fail)return false
  const before=next.slice(0,fail.index).split(/只(?:看见|看到|能看见|能看到)/)[0]
  const who=mentions(before,names).at(-1)
  return who?who.id===receiver:/^(?:但|可是|却|然而|不过|只是)*(?:这道|这次|那道)?(?:传音|消息|对方|他|她|收信人|听者)/.test(next)
}

// 对白的听众按发言逐条核对。保密表态、暗号值、对方的回应是三个不同的事实。
// 核验改用间接引语时，仍可按发话人、话题与态度匹配，不拿暗号值的既有听众授权新对话。
const refusal=s=>signal.test(s)&&(refuse.test(s)||hush.test(s)||/拒(?:说|答|绝透露)|不予(?:回答|透露)|无可奉告/.test(s))
const units=s=>String(s??'').split(/[。；;！!？?\n]/).filter(Boolean)
function sameSpeech(words,claim){
  if(!words||!claim)return false
  const exact=fact(words)
  if(exact.length>=2&&fact(claim).includes(exact))return true
  if(refusal(words))return refusal(claim)
  // 间接引语可更换人称或语序。至少两组不同的内容线索，单个地名、说话者或口令不够。
  const anchors=s=>fact(s).replace(/你|我|自己|对方|他们|告诉|转告|传音|暗号|口令|低声|说道|[在了的和]/g,' ')
  const a=anchors(words),b=anchors(claim)
  if(!/(?:说|讲|述|传|告|约|请|让|问|答|明言|表示|交代|提醒)/.test(claim))return false
  for(let i=0;i<a.length-1;i++){
    const pair=a.slice(i,i+2)
    if(pair.includes(' ')||!b.includes(pair))continue
    const rest=b.replaceAll(pair,' ')
    for(let j=i+2;j<a.length-1;j++){
      const next=a.slice(j,j+2)
      if(!next.includes(' ')&&rest.includes(next))return true
    }
  }
  return false
}

// 只解析引语外的本次私语。时间从句里的主语既不是收件人，也不能抢占主句的发话人。
// 先找与发话动作直接相连的宾语，再向左找主句主语，不能靠“恰有两个人名”配对。
function privateRoles(direct,names){
  const line=direct.replace(/\s/g,'')
  const people=mentions(line,names)
  const receiver=people.at(-1)
  if(!receiver)return
  const targeted=p=>{
    const before=line.slice(0,p.at),after=line.slice(p.end)
    if(/^(?:的)?耳(?:边|畔|旁|侧)/.test(after))return /(?:凑|靠|贴|附|俯|在|向|到|近)(?:在|到|近|着|向)?$/.test(before)
    return /[对向给跟同]$/.test(before)&&/^(?:低声|轻声|悄声|私下|压低声音)*(?:耳语|低语|传音|说道?|开口|道|讲|问|交代|嘱咐|[，,])/.test(after)
  }
  // 已转入另一人的动作就不沿用先前的接收者，重名时也不能翻回去猜收件人。
  if(!targeted(receiver))return
  const prefix=line.slice(0,receiver.at)
  let speaker
  for(const clause of prefix.split(/[，,]/)){
    const subject=mentions(clause,names)[0]
    if(!subject)continue
    const intro=clause.slice(0,subject.at)
    if(/(?:之际|的时候|之时|以后|之后|之前|过后|时|后)$/.test(clause)&&
       !/^(?:趁|等|待|当|在|随着|直到|看着|见)/.test(clause.slice(subject.end)))continue
    if(/^(?:随后|接着|于是|而|这时|随后才|才|便|只见|转而)*$/.test(intro))speaker=subject.id
  }
  return {speaker,receiver:receiver.id,others:new Set(people.slice(0,-1).map(p=>p.id))}
}

// 玩家指令只能为同一句已实际说出的私语补足省略主语。不能提供正文中缺失的收件人。
function requestedSpeaker({source,main,quotes,ends},names,words,receiver){
  let previous=0
  for(const [a,b] of quotes){
    const lead=main.slice(previous,a).split(/[。！？；\n]/).at(-1)
    if(ends.has(b))previous=b
    if(fact(source.slice(a+1,b-1))!==fact(words)||!whisper.test(lead)||uncertain.test(lead)||partial.test(lead))continue
    const roles=privateRoles(lead,names)
    if(roles?.receiver===receiver&&roles.speaker==='player')return 'player'
  }
}

function speechAudience({words,links,direct,names,target,context,beats,input}){
  const roles=whisper.test(direct)&&privateRoles(direct,names)
  if(roles){
    const {receiver}=roles
    let speaker=roles.speaker
    if(receiver&&speaker===undefined)speaker=requestedSpeaker(input,names,words,receiver)
    // 只在明确听者已确定时，允许唯一匹配的两人发话拍补足省略主语。旁观者名单不能补人。
    if(receiver&&speaker===undefined){
      const sources=beats.filter(b=>b.observableBy?.includes(receiver)&&
        [b.summary,...(b.newFacts??[])].some(s=>units(s).some(line=>sameSpeech(words,line))))
      if(sources.length===1&&sources[0].observableBy.length===2)
        speaker=sources[0].observableBy.find(id=>id!==receiver&&!roles.others.has(id))
    }
    return {speaker,listeners:new Set([speaker,receiver].filter(Boolean)),bound:true}
  }
  const nearby=mentions(direct,names).filter(p=>p.id)
  const speaker=links[0]?.sender??nearby[0]?.id??(context?'player':undefined)
  const listeners=new Set(links.flatMap(m=>[m.sender,m.receiver]))
  if(!listeners.size){
    if(context&&speaker==='player'&&(!nearby.length||nearby.some(p=>target.has(p.id)))){
      listeners.add('player')
      for(const id of target)listeners.add(id)
    }else if(nearby.length===2)for(const p of nearby)listeners.add(p.id)
  }
  // “他走过去，压低声音开口”可能没有可解析的直接宾语。此时只取唯一相符
  // 的发话拍，不能取下一拍合并反应的在场者，更不能用交接推翻实际未听清。
  if(listeners.size<2){
    const sources=beats.filter(b=>b.observableBy?.length&&(!speaker||b.observableBy.includes(speaker))&&
      [b.summary,...(b.newFacts??[])].some(s=>units(s).some(line=>sameSpeech(words,line))))
    if(sources.length===1)for(const id of sources[0].observableBy)listeners.add(id)
  }
  return {speaker,listeners}
}

// 后来听到须是同一发话或针对该次发话的真实转述。不能凭另一人的态度补足。
function relays(msg,words,listeners,names){
  const scan=narration(msg.content)
  const parts=scan.quotes.size?[...scan.quotes].map(([a,b])=>msg.content.slice(a+1,b-1)):[msg.content]
  return parts.some(s=>{
    if(!sameSpeech(words,s))return false
    if(!refusal(words)||fact(s).includes(fact(words)))return true
    if(/另一|别的|另外|其他|改口|新口令|新暗号|[?？]/.test(s))return false
    const people=mentions(s,names)
    const from=people[0]
    if(from&&from.id!==msg.sender&&!/(?:向|对|给)$/.test(s.slice(0,from.at)))return false
    return people.some(p=>p.id!==msg.sender&&listeners.has(p.id))||/刚才|方才|先前|当时/.test(s)
  })
}

// 见闻的一条 knownBy 会应用到整段摘要、引文和关键词。只给私语内容限定受众，
// 单独观察到两人交谈的事实可以保留自己的目击者。失败时让核验拆分，不擅自改写记忆。
function verifyPrivateAudience(visible,input,names,entries,beats){
  if(!entries.length||!visible)return
  const scan=narration(visible)
  const source=String(input??'')
  const request={source,...narration(source)}
  const requests=request.main
  const requested=mentions(requests,names).filter(p=>p.id&&p.id!=='player')
  const target=new Set(requested.map(p=>p.id))
  const context=whisper.test(requests)&&target.size===1&&transfer.test(requests)
  const reject=()=>{throw Error('私语和旁观动作的知情范围不同。请拆成独立事件，发话原意只给说话者和实际听见者，旁观动作、公开回应另记。保留旧秘密，不要重建。')}
  const bodies=entries.map(e=>{
    const values=[e.summary,e.quote,e.note,...(e.keywords??[])].filter(Boolean)
    return {audience:e.knownBy??[],text:values.map(fact),parts:values.flatMap(units)}
  })
  // 叙述明确某人未听见，且同条摘要又包含了具体内容。
  for(const entry of entries){
    const summary=entry.summary??entry.note??''
    if(!cannotHear.test(summary)||!/[“「『"‘]|(?:透露|说出|告知|转告|告诉|传音).{1,18}(?:是|要|在|去|于)/.test(summary))continue
    const outer=narration(summary).main
    for(const clause of outer.split(/[。；;！!？?\n]/)){
      const denied=cannotHear.exec(clause)
      if(!denied)continue
      const who=mentions(clause.slice(0,denied.index),names).at(-1)
      if(who?.id&&entry.knownBy?.includes(who.id))reject()
    }
  }
  if(!whisper.test(scan.main)&&!context&&!cannotHear.test(scan.main))return
  const addressed=[...messages(visible,scan,names,0,visible.length)]
  // 传音或转述也可以没有引号。只比对实际携带的内容，不限制公开的动作描述。
  for(const msg of addressed){
    if(!whisper.test(msg.content)||/[“「『"‘]/.test(msg.content))continue
    const payload=msg.content.split(/告知|告诉|转告|传音|低声说|耳语|低语|悄声说/).at(-1).replace(/^[：:]/,'')
    if(!payload||fact(payload).length<4)continue
    const listeners=new Set([msg.sender,...addressed.filter(m=>m.start===msg.start).map(m=>m.receiver)])
    if(bodies.some(({audience,text})=>audience.some(id=>!listeners.has(id))&&text.some(t=>t.includes(fact(payload)))))reject()
  }
  let previous=0
  for(const [start,end] of scan.quotes){
    const direct=scan.main.slice(previous,start).split(/[。！？；\n]/).at(-1)
    if(scan.ends.has(end))previous=end
    const links=addressed.filter(m=>m.start<=start&&m.end>=end)
    const words=visible.slice(start+1,end-1)
    const {speaker,listeners,bound}=speechAudience({words,links,direct,names,target,context,beats,input:request})
    const privateTalk=whisper.test(direct)||context&&speaker==='player'&&
      [...target].some(id=>listeners.has(id))&&!/当众|公开|高声/.test(direct)
    if(!privateTalk&&!cannotHear.test(visible.slice(end,end+65)))continue
    if(!links.length&&!/(?:说|道|开口|传音|低语|耳语|问|答|讲|告诉|声明|告知)[：:]?\s*$/.test(direct))continue
    const markers=words.split(/[，。！？；、\s]/).map(fact).filter(w=>w.length>=5)
    const repeats=part=>{
      if(markers.some(k=>fact(part).includes(k)))return true
      if(!sameSpeech(words,part))return false
      // 对话对象可能另有一句自己的话。独立发言不继承前一位的听众。
      const lead=mentions(narration(part).main,names)[0]
      return !speaker||!lead?.id||lead.id===speaker||
        !/^(?:也|则|随后|当众|又|却)*(?:表示|声称|回答|回道|说|明言|拒绝)/.test(part.slice(lead.end))
    }
    for(const {audience,parts} of bodies){
      if(!parts.some(repeats))continue
      for(const id of audience){
        if(id===speaker)continue
        const denied=privateTalk&&((bound||listeners.size>=2)&&!listeners.has(id)||
          !listeners.size&&/两人|二人|两个人/.test(direct)&&audience.length>2)||missed(scan,end,names,id)
        if(!denied)continue
        const relayed=addressed.some(m=>m.start>=end&&m.receiver===id&&listeners.has(m.sender)&&
          !missed(scan,m.end,names,id)&&relays(m,words,listeners,names))
        if(!relayed)reject()
      }
    }
  }
}

// 新事实也按实际说话者、受众、送达和玩家改口核对。这里只返回证据，不更改事件或推定传达内容。
export function directAccounts(save,visible,input,topic){
  const names=identities(save)
  const normalize=s=>s.replace(/解释|坦承/g,'说明')
  const text=normalize(visible),scan=narration(text),result=[]
  for(const msg of messages(text,scan,names,0,text.length)){
    if(missed(scan,msg.end,names,msg.receiver))continue
    if(msg.sender==='player'&&withheld(normalize(input??''),names,msg.receiver,topic,[topic],msg.content))continue
    result.push({...msg,content:visible.slice(msg.start,msg.end)})
  }
  return result
}

function conveyed(visible,quote,event,events,names,receiver,playerInput,player){
  if(typeof quote!=='string'||!quote||!visible.includes(quote))return false
  const scan=narration(visible)
  for(const at of positions(visible,quote))for(const msg of messages(visible,scan,names,at,at+quote.length)){
    if(receiver!==msg.receiver||!event.knownBy?.includes(msg.sender))continue
    if(missed(scan,msg.end,names,receiver))continue
    if(msg.sender==='player'&&withheld(playerInput,names,receiver,event,events,msg.content))continue
    // 换称仅限主角亲口、直接引语中的自述。保留整条动作与对象，不用一个同名物件替代旧事。
    if(msg.sender==='player'&&player&&event.summary?.startsWith(player)){
      const speech=/[“「『"](?:刚才|方才|此前|当时)?(?:是)?(我[^”」』"]+)[”」』"]/.exec(msg.content)?.[1]
      if(speech&&fact(player+speech.slice(1))===fact(event.summary))return true
    }
    if(refersTo(event,msg.content,events,msg.sender))return true
  }
  return false
}

// 正文中的矛盾不随核验重试而消失。只检查玩家本人说出的既有秘密，
// 不根据“未提交记忆”推定没说过，也不限制其他原知情者的自主言行。
export function verifySpokenDisclosures(archive,save,visible,input){
  if(!input||!visible||!transfer.test(visible))return
  const events=archive?.events??[]
  const secrets=events.filter(e=>e.type==='秘密'&&e.status==='active'&&e.knownBy?.includes('player'))
  if(!secrets.length)return
  const names=identities(save),scan=narration(visible)
  for(const {sender,receiver,content} of messages(visible,scan,names,0,visible.length)){
    if(sender!=='player')continue
    if(secrets.some(e=>refersTo(e,content,events,sender)&&withheld(input,names,receiver,e,events,content)))
      throw Object.assign(Error('正文中主角向未获授权的收件人披露了旧秘密。请核对本轮拒绝、改口或指定受众，删除记忆操作不能纠正正文。'),{code:'RECEIPT_CONFLICT'})
  }
}

export function verifyDisclosures(archive,memoryDelta,save,visible,playerInput,beats=[]){
  const updates=memoryDelta?.updatedEvents?.filter(e=>e.addKnownBy?.length)
  const events=archive?.events??[]
  const fresh=memoryDelta?.newEvents??[]
  const notes=(memoryDelta?.updatedEvents??[]).filter(x=>x.note).map(x=>({
    note:x.note,knownBy:[...(events.find(e=>e.id===x.id)?.knownBy??[]),...(x.addKnownBy??[])]
  }))
  const picks=(memoryDelta?.milestones??[]).filter(m=>m.text).map(m=>({summary:m.text,knownBy:[m.npcId]}))
  if(!fresh.length&&!notes.length&&!updates?.length&&!picks.length)return
  const names=identities(save)
  const added=[...fresh,...notes,...picks]
  verifyPrivateAudience(visible,playerInput,names,added,beats)
  // 部分公开的内容可另记一件见闻，不能把完整旧秘密复制给新受众来绕过原事件的授权。
  for(const prior of events){
    if(prior.type!=='秘密'||prior.status!=='active'||!prior.summary)continue
    const secret=fact(signalValue(prior)??prior.summary)
    if(!secret)continue
    const authorized=new Set([...(prior.knownBy??[]),...(updates?.find(e=>e.id===prior.id)?.addKnownBy??[])])
    for(const e of added){
      // 拒绝转告时复述了原来那条暗号，不能把重演当成另一份可独立授权的口令。
      if(e.type==='秘密'&&signalValue(prior)&&signal.test(e.summary)&&fact(e.summary).includes(secret)&&
        refusal(playerInput??'')&&e.knownBy?.length===prior.knownBy?.length&&
        e.knownBy.every(id=>prior.knownBy.includes(id))&&!/另约|另设|新暗号|新口令/.test(e.summary))
        throw Error('本轮拒绝转告不产生新口令。保留旧秘密，私语表态只记给实际听见者。')
      if(e.knownBy?.some(id=>!authorized.has(id))&&[e.summary,e.quote,e.note,...(e.keywords??[])].some(v=>fact(v).includes(secret)))
        throw Error('不能将私密口令或完整旧秘密另记给未获知者。须先用原事件的 addKnownBy 和本轮传达原句确认知情，异地还须实际送达。')
    }
  }
  if(!updates?.length)return
  for(const update of updates){
    const original=events.find(e=>e.id===update.id)
    if(!original||original.status==='corrected'||update.status==='corrected'||
      update.addKnownBy.some(id=>!conveyed(visible,update.quote,original,events,names,id,playerInput,heroName(save))))
      throw Error('addKnownBy 须引用原知情者向本人明确传达完整旧事的原句，异地须已送达。没有依据请撤去追加。')
  }
}
