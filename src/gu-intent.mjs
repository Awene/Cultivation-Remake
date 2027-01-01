import { actionFrames,characterTargets,directSpeaker } from './action-intent.mjs'

// 施蛊与发令按本轮人物表解析，不从叙述和模型拟定的行动反推授权。
// 名称取最长匹配，存档键与公开称呼指向同一人。两个 ID 共用称呼时不能代为选择。
export function* guFrames(input,save,player,options){
  const names=characterTargets(save,player)
  const labels=[...names.keys()]
  const marked=String(input??'').replace(/[「“『"]问心蛊[」”』"]/g,'问心蛊')
  for(const frame of actionFrames(marked,player,labels,options)){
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
  let foreign=false
  for(const frame of guFrames(input,save,player)){
    if(frame.reset||frame.actor==='self')foreign=false
    if(frame.actor==='other'||frame.actor==='group'||frame.stage!=='current')foreign=true
    if(foreign||frame.stage!=='current'||frame.retain||frame.mention||!['self','implicit'].includes(frame.actor))continue
    yield frame
  }
}

const retract=/(?:算了|作罢|反悔|成命|改(?:变|了)?主意)$|(?:撤回|取消|撤销|收回)(?:(?:刚才|上(?:一|个)|前面|之前)(?:的|那条|一个)?|前言)?(?:决定|话|提议|命令|指令)?$/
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
// 只接受动词与术名之间的单次修饰，不改写人名、并列范围或“再”等动作时态。
const targetFirst=/^(?:立即|立刻|当场|亲自|直接|马上|悄悄|暗中|再|就|先|同时|分别|各|暂时|明确)*(不再|不要|尚未|没有|不|未|别|拒绝|禁止|暂缓)?(?:使用|施用|动用|用|施放|释放|发动|种下|种入|下|施|放出|催动|打入|植入)(?:[一1]次)?问心蛊(?!的|后果|方法|之前|以前)/
// 施术方向与事实核对共用。动词后可有完成标记，叙述中的后续宾语不改变受蛊人。
export const direction=/(?:控制|操控|约束|(?:种|植|打|注)(?:进|入|到|在)|施(?:于|加给|在)|给|向|对)了?/
const targetLast=new RegExp('(?:(?:使用|施用|动用|用|催动|施放|释放|发动)(?:[一1]次)?|把|将)问心蛊'+direction.source+'$')
function castList(line,people,player,continuation){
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
  const voice=directSpeaker(speaker,player)
  if(!voice)return
  const tail=prefix?after:after.slice(verb?.[0].length??0)
  if(/准备|计划|打算|如何|怎么|想知道|说过|[吗呢]$/.test(line)||
    /^(?:这一?事|只是|也只是|不过是|是假|是个|算是|以前|之前|之时|的话|时(?:候)?再|吗|呢)/.test(tail))return
  // 否定词只限定施用动作本身。“分别施用”和“施用后让对方不再攻击”均不是撤回。
  const denied=voice==='deny'||!!verb?.[1]
  return {list,denied}
}

// 唯一名额对应一个本轮施术事件。focus 只在同一动作内允许省略谓语改选，
// selected 保存仍有效的目标。遇到无法消歧的替换作废原选择，不猜新目标。
const spell=/问心蛊|施蛊|下蛊/
function replacement(value,people){
  if(!people.length)return
  const {list,before,after}=namedGroup(value,people)
  if(!/^(?:对|向|给|朝|冲)?$/.test(before)||!/^(?:本人|一人|吧|了)?$/.test(after))return
  return list
}
function revisedGroup(line,people,value){
  const start=line.length-value.length
  return people.filter(p=>p.at>=start).map(p=>({...p,at:p.at-start,end:p.end-start}))
}
export function declaredTarget(input,save,player){
  const selected=new Set()
  let focus=false,foreign=false,paused=false,proposal
  for(const frame of guFrames(input,save,player)){
    const {mode,line,people,actor,delegate,undo,correction,revision}=frame
    if(frame.reset||frame.replacesProposal||/^(?:现在|此刻|这次|眼下|实际上|本轮)/.test(line))foreign=false
    const direct=frame.stage==='current'&&!frame.retain&&!frame.mention&&!delegate
    const mentions=spell.test(line)
    // 初步打算只提供省略的道具，不能提供执行权。只改人名也不生效。
    // 同一人明确重述施术动词和受术者后，才能接回这份方案。
    if(frame.proposal&&actor==='self'&&!delegate&&line.includes('问心蛊')){
      const intent=castList(frame.proposal,revisedGroup(line,people,frame.proposal),player,false)
      proposal=intent&&!intent.denied&&intent.list.length===1?{name:intent.list[0].name}:undefined
    }else if(proposal){
      if(direct&&revision?.kind==='pause')continue
      if(direct&&revision?.kind==='replace'&&!mentions){
        const list=replacement(revision.value,revisedGroup(line,people,revision.value))
        proposal=list?.length===1&&list[0].name?{name:list[0].name}:undefined
        continue
      }
      if(direct&&mode==='act'&&!['group','other'].includes(actor)&&people.length===1&&
         proposal.name&&proposal.name===people[0].name&&/(?:施蛊|下蛊)$/.test(line)){
        const confirmed=castList(line,people,player,true)
        if(confirmed&&!confirmed.denied){
          selected.clear()
          selected.add(proposal.name)
          focus=true
          foreign=false
          proposal=undefined
          continue
        }
      }
      proposal=undefined
    }
    // 省略修改的对象只能来自同一发起人尚未结束的操作。换目标不必重复说一遍施蛊。
    if(direct&&focus&&revision&&!mentions&&!foreign){
      if(revision.kind==='replace'||revision.kind==='resume'&&paused){
        // 带单位的其他参数不可能是受术者。“换成一个路人”则明确否定旧目标。
        if(revision.slot&&/数量|金额|时长|时间/.test(revision.slot))continue
        const next=replacement(revision.value,revisedGroup(line,people,revision.value))
        selected.clear()
        for(const p of next??[])selected.add(p.name)
        paused=false
        focus=!!next
        continue
      }else if(revision.kind!=='resume'){
        selected.clear()
        paused=focus=revision.kind==='pause'
        continue
      }
    }
    if(!direct||actor==='other'||actor==='group'||foreign&&actor==='implicit'){
      foreign=actor==='other'||actor==='group'||delegate||!direct||foreign
      if(!frame.retain)focus=false
      continue
    }
    foreign=paused=false
    if(mode==='cancel'||mode==='negative'){
      const generic=mode==='cancel'&&focus&&(undo||retract.test(line))&&!/指令|命令/.test(line)
      if(mentions||generic){
        if(!people.length)selected.clear()
        for(const {name} of people)selected.delete(name)
      }
      focus=mentions&&selected.size>0
      continue
    }
    const replace=correction==='replace'||/转而/.test(line)
    const cast = castList(line,people,player,focus&&(replace||correction==='add'))
    if(!cast){
      if(replace&&mentions&&/[给向朝冲对].+(?:问心蛊|施蛊|下蛊)/.test(line))selected.clear()
      focus=false
      continue
    }
    if(replace&&!cast.denied)selected.clear()
    for(const {name} of cast.list)if(cast.denied)selected.delete(name);else selected.add(name)
    focus=!cast.denied
  }
  if(selected.size===1)return selected.values().next().value??undefined
}

const orderVerb=/命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐/
const stop=/(?:停手|住手|停止(?:攻击|出手|进攻)|原地不动|跳过行动|停下攻击|(?:不许|禁止|不得|不要|不准|别|停止)(?:再|继续)?(?:出手|攻击|进攻|动手))/
const continueAttack=/(?:不许|禁止|不得|不要|不准|别|不让)(?:再)?(?:停手|住手|停止(?:攻击|出手|进攻)|原地不动|跳过行动)/

// 两种语序共用一份受令名单。只取紧邻命令的并列人名，攻击、传话等动作的宾语不成为受令者。
function recipients(line,people,player){
  if(!people.length)return
  const {before,after,list}=namedGroup(line,people)
  const prefix=before.match(/(?:命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐)(?:了|给)?$/)
  const suffix=/[对向]$/.test(before)&&after.match(/^(?:下达|发出)?(?:下令|命令|指令|号令|要求|吩咐)/)
  if((!prefix&&!suffix)||(prefix&&after.startsWith('的')))return
  const speaker=prefix?before.slice(0,prefix.index):before.slice(0,-1)
  const voice=directSpeaker(speaker,player)
  if(!voice)return
  return {voice,list:list.map(p=>p.name),start:list.at(-1).end+(prefix?0:suffix[0].length)}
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
    const orderTo=recipients(line,people,player)
    if(!orderTo)continue
    const {list,start}=orderTo
    if(mode==='negative'||orderTo.voice==='deny'){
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
    const indirect=halt&&(relayed.test(beforeHalt)||/劝|阻止|示意|喊/.test(beforeHalt)||
      people.some(p=>p.at>=start&&p.end<=start+halt.index))
    order={stop:!!halt&&!indirect&&!continueAttack.test(content)}
  }
  return order
}
