import { actionFrames,characterTargets } from './action-intent.mjs'

// 施蛊与发令按本轮人物表解析，不从叙述和模型拟定的行动反推授权。
// 名称取最长匹配，存档键与公开称呼指向同一人。两个 ID 共用称呼时不能代为选择。
function* declarations(input,save,player){
  const names=characterTargets(save,player)
  const labels=[...names.keys()]
  const marked=String(input??'').replace(/[「“『"]问心蛊[」”』"]/g,'问心蛊')
  for(const frame of actionFrames(marked,player,labels)){
    if(frame.mode==='reported'||frame.mode==='conditional'||!['self','implicit'].includes(frame.actor))continue
    const line=frame.direct.replace(/\s/g,'')
    const people=[]
    for(let at=0;at<line.length;){
      const label=labels.find(n=>line.startsWith(n,at))
      if(!label){at++;continue}
      people.push({name:names.get(label),at,end:at+label.length})
      at+=label.length
    }
    yield {...frame,line,people}
  }
}

const retract=/(?:算了|作罢|反悔|成命|改(?:变|了)?主意)$|(?:撤回|取消|撤销|收回)(?:(?:刚才|上(?:一|个)|前面|之前)(?:的|那条|一个)?|前言)?(?:决定|话|提议|命令|指令)?$/
const implied=/^(?:随后|接着|现在|接下来|我|而|先|再|改|转而|为|成|把|将|等到|立刻|直接|当场|这次|马上|本轮|立即|暂时|决定|还是|明确|最后|然后|只|不|别|但|没|又|并|也|对|给|向|朝|冲|在|就)*$/
const relayed=/转告|传达|传话|转述|要求|通知|命令|提醒|叫|让|请|指示|告诉|吩咐|建议|询问|说明/
const apply=/(?:用|施放|释放|发动|种下|种入|下|施|放出|催动|打入|植入)问心蛊|问心蛊.{0,6}(?:施蛊|种入|植入|打入|控制|下蛊)/

export function declaredTarget(input,save,player){
  const selected=new Set()
  for(const {mode,line,people,actor,delegate,undo} of declarations(input,save,player)){
    if(delegate)continue
    const mentions=/问心蛊|施蛊|下蛊/.test(line)
    if(mode==='cancel'||mode==='negative'){
      if(!mentions&&undo&&!/问心蛊|施蛊|下蛊/.test(undo))continue
      if(!mentions&&!(mode==='cancel'&&(undo||retract.test(line))&&!/指令|命令/.test(line)))continue
      if(!people.length)selected.clear()
      for(const {name} of people)selected.delete(name)
      continue
    }
    if(!line.includes('问心蛊')||!people.length||!apply.test(line))continue
    const before=line.slice(0,people[0].at)
    if(relayed.test(before)||actor==='implicit'&&!implied.test(before.split(/(?:施|用|种|催动|打入|释放|植入)/)[0]))continue
    if(!/[给向朝冲对在]$/.test(before)&&!before.includes('问心蛊'))continue
    if(/以后|准备|计划|打算|可否|可以吗|如何|怎么|假使|询问|问道|想知道|说过|[吗呢]$/.test(line))continue
    const words=people.reduceRight((s,p)=>s.slice(0,p.at)+'某人'+s.slice(p.end),line)
    if(/^某人|^(?:他|她|别人|对方|旁人|有人)/.test(words))continue
    if(/不|未|没有|取消|拒绝|禁止|别|暂缓/.test(words)){
      for(const {name} of people)selected.delete(name)
      continue
    }
    // 改选、撤回和并列是三种不同操作。不允许从未消歧的并列目标中任取一人。
    if(/改为|改对|改向|改成|转而/.test(line))selected.clear()
    for(const {name} of people)selected.add(name)
  }
  if(selected.size===1)return selected.values().next().value
}

const orderVerb=/命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐/
const stop=/(?:停手|住手|停止(?:攻击|出手|进攻)|原地不动|跳过行动|停下攻击|(?:不许|禁止|不得|不要|不准|别|停止)(?:再|继续)?(?:出手|攻击|进攻|动手))/
const continueAttack=/(?:不许|禁止|不得|不要|不准|别|不让)(?:再)?(?:停手|住手|停止攻击|原地不动|跳过行动)/

// 两种语序共用一份受令名单。只取紧邻命令的并列人名，攻击、传话等动作的宾语不成为受令者。
function recipients(line,people,actor){
  if(!people.length)return
  const before=line.slice(0,people[0].at)
  const list=[people[0]]
  for(const person of people.slice(1)){
    if(!/^(?:和|与|及|、|以及|还有|跟|同)$/.test(line.slice(list.at(-1).end,person.at)))break
    list.push(person)
  }
  const after=line.slice(list.at(-1).end)
  const prefix=before.match(/(?:命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐)(?:了|给)?$/)
  const suffix=/[对向]$/.test(before)&&after.match(/^(?:下达|发出)?(?:下令|命令|指令|号令|要求|吩咐)/)
  if(!prefix&&!suffix)return
  const speaker=prefix?before.slice(0,prefix.index):before.slice(0,-1)
  if(relayed.test(speaker)||actor==='implicit'&&!implied.test(speaker))return
  return {list:list.map(p=>p.name),start:list.at(-1).end+(prefix?0:suffix[0].length)}
}

// 这里核对的是玩家是否对该人发令。其他人的命令和撤回不影响这份命令。
export function commandFor(input,save,who,player=save.玩家名??'沈青舟'){
  let order,last
  for(const {text,mode,line,people,actor,undo} of declarations(input,save,player)){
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
    last=list
    if(!list.includes(who))continue
    // 引号内可以写命令内容，但只有引号外的本人发令和受令名单可以触发约束。
    const content=text.replace(/\s/g,'').slice(start)
    const indirect=/(?:转告|通知|提醒|传话|劝|阻止|要求|命令|请|叫|让).{1,12}(?:停手|住手|别再出手|停止攻击)/.test(content)
    order={stop:!indirect&&stop.test(content)&&!continueAttack.test(content)}
  }
  return order
}
