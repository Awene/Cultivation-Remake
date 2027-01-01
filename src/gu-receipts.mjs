import {assertionParts,agrees,outcome,occurrence} from './event-assertions.mjs'
import {factAudience,checkFactAudience,audienceHint} from './fact-audience.mjs'
import {hasRelic,relicName} from '../lib/character/relics.mjs'
import {guFrames,namedGroup,direction} from './gu-intent.mjs'

// 未选择、已选择未使用、已结契三态。只读当前候选，不从面板或旧楼台词恢复使用资格。
const state=(save,player)=>hasRelic(save,player,'gu')?save.天地灵宝.受蛊人??'':null
const conflict=why=>{throw Object.assign(Error('问心蛊：'+why),{code:'RECEIPT_CONFLICT'})}
const transfer=new RegExp('(?:把|将)问心蛊'+direction.source)
const apply=new RegExp(transfer.source+'|'+/(?:施下|施用|使用|动用|施放|催动|发动|施展|放出|种下|种入|植入|打入|用|施|下)了?(?:[一1]次)?问心蛊(?!的|契)|施了?蛊(?!(?:的)?(?:资格|机会|次数|能力|方法|代价|时机|者))/.source)
const effect=/(?:身中|中|被(?:你|主角)?(?:种下|植入|打入)|受|被)了?(?:你的|主角的)?问心蛊|中(?:了)?蛊|蛊契(?:已经|已|终|就此|当场)?(?:结成|生效|成了?)/
// 单字“解”须是术名或契约的谓语。不能只因这句话提过蛊契，就把词尾的“解”当成解契。
const released=/解除|解开|解掉|消散|失效|作废|重置|摆脱|拔除|移除|(?:问心蛊|蛊契)(?:已经|已然|现已|就此|随之|终于|彻底|已|被(?:某人|他|她|你|我|主角)?)*(?:化|破|得)?解(?=了?$)/
const credit=/(?:问心蛊|施蛊)(?:的|使用|可用)*(?:次数|资格|机会|名额|能力)/
const restored=/返还|归还|退回|重置|补回|恢复/
const renewed=/(?:恢复|重新获得|重获|补回).{0,14}(?:施蛊|问心蛊).{0,4}(?:资格|机会|次数|能力)|(?:可以|能够|能|可)(?:再度|再次|又一次|重新|再)(?:(?:使用|施用|施放|催动|用)?问心蛊|施蛊)/
const unavailable=/(?:不能|不可|无法|没法|不可能|不能够)(?:再度|再次|又一次|重新|再)?(?:(?:使用|施用|施放|催动|用)问心蛊|施蛊)/
const past=/想起|往事|那日|彼时|当初|[数几一二三四五六七八九十两\d]+(?:天|日|月|年)前/
const unreal=/(?:假若|假使|倘若|如果|一旦|若(?:给|向|对|用|是|有|能|再)|试想|设想|准备|打算|计划|是否)/
const resumed=/^(?:但|而今|如今|这一次|这次|现实中|现在|最终|实际上|事实上|眼下|你(?:终于|最终|立刻))/

// 受术人只取与本次谓语相接的名单，后面的命令、见证人不能改变已结契的对象。
function subjects(line,people,verb){
  if(!people.length)return []
  const tail=line.slice(verb.index+verb[0].length)
  const directionAfter=direction.exec(tail)
  const dest=transfer.test(verb[0])?verb.index+verb[0].length:
    directionAfter?.index===0?verb.index+verb[0].length+directionAfter[0].length:-1
  const after=people.findIndex(p=>p.at===dest)
  if(after>=0)return namedGroup(line,people.slice(after)).list
  const before=people.filter(p=>p.end<=verb.index)
  let group=[],directed
  while(before.length){
    const {list}=namedGroup(line,before)
    group=list
    if(/[对向给朝冲]$/.test(line.slice(0,list[0].at)))directed=list
    before.splice(0,list.length)
  }
  return directed??group
}

function* assertions(frame){
  const {line,people}=frame
  const begins=(tail,left,link)=>{
    // 顿号本身可以是并列人名。带介词的改选或独立谓语才另起一项。
    if(/^(?:只|改|并未|未曾|尚未|没有|未|没|不|再|非|只改)*(?:[对向给朝冲]|把问心蛊|将问心蛊)/.test(tail))
      return !!link||/问心蛊|施蛊/.test(left)
    if(!/问心蛊|中蛊|施蛊|蛊契/.test(left))return false
    return apply.test(tail)||effect.test(tail)||/蛊契/.test(tail)
  }
  for(const {text,from,connector} of assertionParts(line,begins)){
    const targets=people.filter(p=>p.at>=from&&p.end<=from+text.length)
      .map(p=>({...p,at:p.at-from,end:p.end-from}))
    yield {line:text,people:targets,connector}
  }
}

function verify(proof,save,text){
  const {player,bound,fresh}=proof
  if(state(save,player)!==bound)conflict('候选的结契对象或使用资格与回执不符。')
  if(!text||!/问心蛊|施蛊|蛊契|中蛊/.test(text))return
  let background=false,omitted=false,proposed=false
  for(const frame of guFrames(text,save,player,{narrator:player})){
    const revised=proposed&&frame.replacesProposal
    proposed=!!frame.proposal&&apply.test(frame.line)
    if(frame.reset||frame.replacesProposal||resumed.test(frame.line))background=false
    if(past.test(frame.line)||unreal.test(frame.line))background=true
    if(frame.reset)omitted=false
    if(background||frame.stage!=='current'||frame.mention){omitted=false;continue}
    for(const part of assertions(frame)){
      const {people,connector}=part
      let {line}=part
      // 仅同一旧意后的“改施于某人”承接术名，随后仍须核对确切目标与回执。
      if(revised&&people.length===1&&people[0].end===line.length&&line.slice(0,people[0].at).endsWith('改施于'))line+='施蛊'
      // 紧邻的改口可省略同一谓语。另一动作、整句结束或独立记忆不能借用它。
      if(omitted&&people.length===1&&people[0].end===line.length&&
         (/改|而是/.test(connector)||/改/.test(line))&&
         /^(?:而|是|改|只|最终|随后)*(?:对|向|给)$/.test(line.slice(0,people[0].at)))line+='施蛊'
      omitted=false
      if(!/问心蛊|蛊契|施蛊|中蛊/.test(line))continue
      if(bound===null&&!/问心蛊|蛊契/.test(line))continue
      const mask=(line,group)=>group.reduceRight((s,p)=>s.slice(0,p.at)+'某人'+s.slice(p.end),line)
      const words=mask(line,people)
      const blocked=unavailable.test(words)
      const contract=/蛊契(?:当场|已经|还|依然|仍然|仍)?(并未|尚未|未曾|没有|没|未|不曾)(?:结成|生效|成)/.exec(line)
      if(contract&&bound&&(!people.length||people.some(p=>save.人物[p.name]?.人物ID===bound)))
        conflict('结契结果或受蛊人与存档不符。')
      for(const pattern of [apply,effect]){
        if(blocked&&pattern===apply)continue
        const verb=pattern.exec(line)
        if(!verb)continue
        const group=subjects(line,people,verb)
        const ids=group.map(p=>p.name&&save.人物[p.name]?.人物ID)
        const prefix=mask(line.slice(0,verb.index),group.filter(p=>p.end<=verb.index))
          .replace(/某人(?:(?:和|与|及|、|以及|还有|跟|同)某人)+/g,'某人')
        const suffix=line.slice(verb.index+verb[0].length)
        const active=pattern===apply
        // “被施蛊一事”是谈论对象。仅跳过名词化的这一个谓语，不能免检同句另一动作。
        if(active&&/被$/.test(prefix)&&/^(?:一事|的(?:事|经历|感受|后果))/.test(suffix))continue
        const {prefix:scope,again}=occurrence(prefix)
        const claim=outcome(scope,suffix)
        const other=active&&frame.actor==='other'&&!/被|由你|遭你/.test(prefix)
        if(active&&claim==='no'&&!again&&!other&&ids.length===1)omitted=true
        const actual=active?fresh&&!other&&!again:!!bound
        const yes=actual&&ids.every(id=>id&&id===bound)
        const no=!actual||ids.length>0&&!ids.includes(bound)
        if(!agrees(claim,{yes,no}))conflict(active?'本轮施用及对象须与 use_relic 实际结契回执相符。':'结契结果或受蛊人与存档不符。')
      }
      // 无视境界必中，不能从没有施术或其他动作失败推导出问心蛊失败。
      if(/(?:问心蛊|蛊契)(?:的)?(?:施放|施用|施展|结契)?(?:失败|失手|落空|未生效|未命中)/.test(words))
        conflict('没有问心蛊施术失败的回执。')
      const asserted=pattern=>{
        const m=pattern.exec(words)
        return m&&outcome(words.slice(0,m.index))==='yes'
      }
      if((/问心蛊|蛊契/.test(line)&&asserted(released))||(credit.test(words)&&asserted(restored))||(!blocked&&asserted(renewed)))
        conflict('本世契约不可解除，也不能恢复使用次数。')
    }
  }
}

// 传达同一次施蛊可换称、换主被动。只为单一动作给等价证据，不能借动作授权额外条款。
function directUse(line,save,{bound,player}){
  const frames=[...guFrames(line,save,player,{narrator:player})]
  if(frames.length!==1||frames[0].mention||!line.includes(relicName('gu')))return false
  const {people,line:words}=frames[0]
  const verb=apply.exec(words)??effect.exec(words)
  if(!verb||verb.index+verb[0].length!==words.length)return false
  const [target,other]=subjects(words,people,verb)
  if(!target||other||save.人物[target.name]?.人物ID!==bound)return false
  const prefix=words.slice(0,target.at)+words.slice(target.end,verb.index)
  return /^(?:我|你|主角)?(?:刚才|方才|刚|已|已经)?(?:对|向|给)?$/.test(prefix.replace(player,''))
}

// 每世仅一个已核实的受蛊人。旧楼的施术、成契事实可以证明来源，
// 公开动作或单独提及术名不能证明旁人了解这份契约。只在核验时读，不增加草稿字段。
function existingContract({fresh,bound,player}){
  if(fresh||!bound)return
  const labels=[relicName('gu'),'蛊契']
  const identifies=(part,save,linked)=>{
    const verb=apply.exec(part)??effect.exec(part)??/(?:结成|订立|缔结)了?蛊契/.exec(part)
    if(!verb||unreal.test(part)||/听说|并未|没有|并非|未曾/.test(part))return false
    const {prefix,again}=occurrence(part.slice(0,verb.index))
    if(again||outcome(prefix,part.slice(verb.index+verb[0].length))!=='yes')return false
    // 明确点名优先，省略对象才回看此事件的参与 ID。旁观另一人的旧事不能补权。
    const [frame]=guFrames(part,save,player,{narrator:player})
    if(!frame||frame.mention)return false
    const action=apply.exec(frame.line)??effect.exec(frame.line)
    const named=action?subjects(frame.line,frame.people,action):frame.people
    return named.length?named.some(p=>save.人物[p.name]?.人物ID===bound):linked
  }
  // 术名作讨论对象与断言某人已受制不同。关键词也会进入检索，不能从核对中漏掉。
  const contains=part=>/蛊契|中蛊|受蛊|施蛊/.test(part)||
    part.includes(labels[0])&&!/(?:谈论|讨论|讲解|询问)(?:了)?问心蛊的/.test(part)
  return {subject:bound,labels,identifies,contains}
}

// 只保存表示本次授权和结果的最小凭据。对话、规划摘要和记忆均无权创建或变更蛊契。
export const guClaims={
  id:'gu-claims',
  capture({receipt}){
    const event=receipt.result?.战外使用?.灵宝
    if(event?.source==='gu'&&event.op==='施蛊')return {by:event.人物,id:event.对象ID,panel:receipt.panelId}
  },
  plan(context,rows){
    const {initial,save,player,summary}=context
    const before=state(initial,player),fresh=rows.length>0
    if(fresh&&(rows.length!==1||before!==''||rows[0].by!==player||!rows[0].id))
      conflict('本轮施蛊人、次数或初始资格不符。')
    const proof={player,bound:fresh?rows[0].id:before,fresh}
    verify(proof,save,summary)
    if(fresh)proof.scope=factAudience(context,{panel:rows[0].panel,parties:['player',proof.bound],labels:[relicName('gu'),'蛊契']})
    return proof
  },
  story(proof,{save,text}){verify(proof,save,text)},
  settle(proof){return audienceHint(proof.scope)},
  check(proof,context){
    const {save,text,memory}=context
    verify(proof,save,text)
    checkFactAudience(proof.scope??existingContract(proof),context,(claim,spoken,sender)=>
      sender==='player'&&directUse(claim,save,proof)&&directUse(spoken,save,proof))
    for(const evt of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])]){
      verify(proof,save,evt.summary)
      verify(proof,save,evt.quote)
    }
  }
}
