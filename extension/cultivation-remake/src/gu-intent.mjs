import { actionFrames,characterTargets } from './action-intent.mjs'

// 施蛊与发令按本轮人物表解析，不从叙述和模型拟定的行动反推授权。
// 名称取最长匹配，存档键与公开称呼指向同一人。两个 ID 共用称呼时不能代为选择。
export function* guFrames(input,save,player){
  const names=characterTargets(save,player)
  const labels=[...names.keys()]
  const marked=String(input??'').replace(/[「“『"]问心蛊[」”』"]/g,'问心蛊')
  for(const frame of actionFrames(marked,player,labels)){
    const line=frame.direct.replace(/\s/g,'')
    const people=[]
    for(let at=0;at<line.length;){
      const label=labels.find(n=>line.startsWith(n,at))
      if(!label){at++;continue}
      people.push({name:names.get(label),at,end:at+label.length})
      at+=label.length
    }
    // 动作短语本身是谈论对象时，不能凭借同一串动词认定发生了动作。
    const mention=/(?:问心蛊|施蛊|停手)(?:[—-]+)?(?:这|那)(?:句话|件事|一说|个说法)|(?:只是|不过是|系|是)(?:谣传|误传|谣言)/.test(line)
    yield {...frame,line,people,mention}
  }
}

function* declarations(input,save,player){
  for(const frame of guFrames(input,save,player)){
    if(frame.stage!=='current'||frame.retain||frame.mention||!['self','implicit'].includes(frame.actor))continue
    yield frame
  }
}

const retract=/(?:算了|作罢|反悔|成命|改(?:变|了)?主意)$|(?:撤回|取消|撤销|收回)(?:(?:刚才|上(?:一|个)|前面|之前)(?:的|那条|一个)?|前言)?(?:决定|话|提议|命令|指令)?$/
const implied=/^(?:随后|接着|现在|接下来|我|而|先|再|另|另外|追加|加上|改|转而|为|成|把|将|等到|立刻|直接|当场|这次|马上|本轮|立即|暂时|决定|还是|明确|最后|然后|只|不|别|但|没|又|并|也|对|给|向|朝|冲|在|就)*$/
const relayed=/转告|传达|传话|转述|要求|通知|命令|提醒|叫|让|请|指示|告诉|吩咐|建议|询问|说明/

// 名单按相邻并列人名截取。句中其他名字可能是见证人、消息接收者或下一动作的对象。
export function namedGroup(line,people){
  const list=[people[0]]
  for(const person of people.slice(1)){
    if(!/^(?:和|与|及|、|以及|还有|跟|同)$/.test(line.slice(list.at(-1).end,person.at)))break
    list.push(person)
  }
  return {before:line.slice(0,list[0].at),after:line.slice(list.at(-1).end),list}
}

// “向甲施用问心蛊”和“用问心蛊控制甲”分别把目标放在施用动作之前和之后。
// 只承认直接相连的名单。向某人讲述施蛊、研究使用的后果等，未向此人实际施术。
const targetFirst=/^(?:立即|立刻|当场|亲自|直接|马上|悄悄|暗中|再|就|先|同时|分别|各|暂时|明确)*(不再|不要|尚未|没有|不|未|别|拒绝|禁止|暂缓)?(?:使用|施用|用|施放|释放|发动|种下|种入|下|施|放出|催动|打入|植入)问心蛊(?!的|后果|方法|之前|以前)/
const targetLast=/(?:使用|施用|用|催动|把|将|施放|释放|发动)问心蛊(?:控制|操控|约束|种入|植入|打入|给|向|对|施于|施加给|施在|种在|种到)$/
function castList(line,people,actor,continuation){
  if(!people.length)return
  const {before,after,list}=namedGroup(line,people)
  const prefix=before.match(targetLast)
  if(prefix&&/^(?:的|及|和|与|跟|、|还有)/.test(after))return
  const verb=after.match(targetFirst)
  if(!prefix){
    if(!/[给向朝冲对在]$/.test(before))return
    if(!verb&&!(continuation&&/^(?:施蛊|下蛊)$/.test(after)))return
  }
  const speaker=prefix?before.slice(0,prefix.index):before.slice(0,-1)
  if(relayed.test(speaker)||actor==='implicit'&&!implied.test(speaker))return
  if(/准备|计划|打算|如何|怎么|想知道|说过|[吗呢]$/.test(line))return
  // 否定词只限定施用动作本身。“分别施用”和“施用后让对方不再攻击”均不是撤回。
  const denied=/(?:不|未|没|没有|拒绝|禁止|别|暂缓)(?:再|要|去|会)?$/.test(speaker)||!!verb?.[1]
  return {list,denied}
}

export function declaredTarget(input,save,player){
  const selected=new Set()
  for(const {mode,line,people,actor,delegate,undo,correction} of declarations(input,save,player)){
    if(delegate)continue
    const mentions=/问心蛊|施蛊|下蛊/.test(line)
    if(mode==='cancel'||mode==='negative'){
      if(!mentions&&undo&&!/问心蛊|施蛊|下蛊/.test(undo))continue
      if(!mentions&&!(mode==='cancel'&&(undo||retract.test(line))&&!/指令|命令/.test(line)))continue
      if(!people.length)selected.clear()
      for(const {name} of people)selected.delete(name)
      continue
    }
    const replace=correction==='replace'||/转而/.test(line)
    const cast=castList(line,people,actor,selected.size>0&&(replace||correction==='add'))
    if(!cast){
      // 明确改选的新目标无法唯一识别时，不得退回原目标结契。
      if(replace&&mentions&&/[给向朝冲对].+(?:问心蛊|施蛊|下蛊)/.test(line))selected.clear()
      continue
    }
    const {list,denied}=cast
    if(denied){
      for(const {name} of list)selected.delete(name)
      continue
    }
    // 改选、撤回和并列是三种不同操作。不允许从未消歧的并列目标中任取一人。
    if(replace)selected.clear()
    for(const {name} of list)selected.add(name)
  }
  if(selected.size===1)return selected.values().next().value
}

const orderVerb=/命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐/
const stop=/(?:停手|住手|停止(?:攻击|出手|进攻)|原地不动|跳过行动|停下攻击|(?:不许|禁止|不得|不要|不准|别|停止)(?:再|继续)?(?:出手|攻击|进攻|动手))/
const continueAttack=/(?:不许|禁止|不得|不要|不准|别|不让)(?:再)?(?:停手|住手|停止攻击|原地不动|跳过行动)/

// 两种语序共用一份受令名单。只取紧邻命令的并列人名，攻击、传话等动作的宾语不成为受令者。
function recipients(line,people,actor){
  if(!people.length)return
  const {before,after,list}=namedGroup(line,people)
  const prefix=before.match(/(?:命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐)(?:了|给)?$/)
  const suffix=/[对向]$/.test(before)&&after.match(/^(?:下达|发出)?(?:下令|命令|指令|号令|要求|吩咐)/)
  if((!prefix&&!suffix)||(prefix&&after.startsWith('的')))return
  const speaker=prefix?before.slice(0,prefix.index):before.slice(0,-1)
  if(relayed.test(speaker)||actor==='implicit'&&!implied.test(speaker))return
  return {list:list.map(p=>p.name),start:list.at(-1).end+(prefix?0:suffix[0].length)}
}

// 这里核对的是玩家是否对该人发令。其他人的命令和撤回不影响这份命令。
export function commandFor(input,save,who,player=save.玩家名??'沈青舟'){
  let order,last
  for(const {text,mode,line,people,actor,undo,correction} of declarations(input,save,player)){
    if(mode==='cancel'){
      if(undo&&!orderVerb.test(undo)&&!undo.includes('指令'))continue
      if(!undo&&!retract.test(line)&&!/命令|指令|要求|下令/.test(line))continue
      if(people.length?people.some(p=>p.name===who):/全部|所有/.test(line)||(undo||retract.test(line))&&last?.includes(who))order=undefined
      continue
    }
    if(!orderVerb.test(line)&&!line.includes('指令'))continue
    const orderTo=recipients(line,people,actor)
    if(!orderTo)continue
    const {list,start}=orderTo
    if(mode==='negative'||/(?:不|未|没有|不会|没|别)(?:再)?(?:命令|吩咐|下令|号令|勒令|指令|让|指示|要求|嘱咐)/.test(line)){
      if(list.includes(who))order=undefined
      continue
    }
    if(correction==='replace'&&last?.includes(who))order=undefined
    last=list
    if(!list.includes(who))continue
    // 引号内可以写命令内容，但只有引号外的本人发令和受令名单可以触发约束。
    const content=text.replace(/\s/g,'').slice(start)
    const halt=stop.exec(content)
    // 先定位同一条停手动作，再检查该动作之前是否转交给第三人。所有停手说法共用同一判断。
    const beforeHalt=halt&&content.slice(0,halt.index).replace(/请(?:你|你们)?(?:马上|立刻|立即)?$/,'')
    const indirect=halt&&(relayed.test(beforeHalt)||/劝|阻止|示意/.test(beforeHalt))
    order={stop:!!halt&&!indirect&&!continueAttack.test(content)}
  }
  return order
}
