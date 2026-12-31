import {hasRelic} from '../lib/character/relics.mjs'
import {guFrames,namedGroup,direction} from './gu-intent.mjs'

// 未选择、已选择未使用、已结契三态。只读当前候选，不从面板或旧楼台词恢复使用资格。
const state=(save,player)=>hasRelic(save,player,'gu')?save.天地灵宝.受蛊人??'':null
const conflict=why=>{throw Object.assign(Error('问心蛊：'+why),{code:'RECEIPT_CONFLICT'})}
const transfer=new RegExp('(?:把|将)问心蛊'+direction.source)
const apply=new RegExp(transfer.source+'|'+/(?:施用|使用|施放|催动|发动|施展|放出|种下|种入|植入|打入|用|施|下)了?问心蛊(?!的|契)|施了?蛊(?!(?:的)?(?:资格|机会|次数|能力|方法|代价|时机|者))/.source)
const effect=/(?:身中|中|被(?:你|主角)?(?:种下|植入|打入)|受|被)了?(?:你的|主角的)?问心蛊|中(?:了)?蛊|蛊契(?:已经|已|终|就此)?(?:结成|生效|成了?)/
const failed=/(?:失败|失手|落空|未成|不成|未生效|未命中)/
const released=/解除|解开|解掉|消散|失效|作废|重置|摆脱|拔除|移除|解(?=了?$)/
const credit=/(?:问心蛊|施蛊)(?:的|使用|可用)*(?:次数|资格|机会|名额|能力)/
const restored=/返还|归还|退回|重置|补回|恢复/
const renewed=/(?:恢复|重新获得|重获|补回).{0,14}(?:施蛊|问心蛊).{0,4}(?:资格|机会|次数|能力)|(?:可以|能够|能|可)(?:再度|再次|又一次|重新|再)(?:(?:使用|施用|施放|催动|用)?问心蛊|施蛊)/
const unavailable=/(?:不能|不可|无法|没法|不可能|不能够)(?:再度|再次|又一次|重新|再)?(?:(?:使用|施用|施放|催动|用)问心蛊|施蛊)/
const negative=/(?:不曾|尚未|并未|并非|没有|没|未|不会|不再|无法|不能|不可|不可能|拒绝|不要|不肯|别|不)(?:被|再|曾|能|已|实际|真的|亲自|成功|彻底|真正|对某人|向某人|给某人)*$/
const past=/想起|往事|那日|彼时|当初|[数几一二三四五六七八九十两\d]+(?:天|日|月|年)前/
const unreal=/(?:假若|假使|倘若|如果|一旦|若(?:给|向|对|用|是|有|能|再)|试想|设想|准备|打算|计划|是否)/
const resumed=/^(?:但|而今|如今|这一次|这次|现实中|现在|最终|实际上|事实上|眼下|你(?:终于|最终|立刻))/

// 只认施用动作所指向的那组人，旁观者和后续命令里的其他人不获得蛊契。
function subjects(line,people){
  const placement=transfer.exec(line)
  const start=placement?people.findIndex(p=>p.at===placement.index+placement[0].length):
    people.findIndex(p=>/(?:对|给|向|朝|种入|打入|植入|控制)$/.test(line.slice(0,p.at)))
  return start<0?people:namedGroup(line,people.slice(start)).list
}

function verify(proof,save,text){
  const {player,bound,fresh}=proof
  if(state(save,player)!==bound)conflict('候选的结契对象或使用资格与回执不符。')
  if(!text||!/问心蛊|施蛊|蛊契|中蛊/.test(text))return
  let background=false
  for(const {line,stage,reset,people,mention,actor} of guFrames(text,save,player)){
    if(reset||resumed.test(line))background=false
    if(past.test(line)||unreal.test(line))background=true
    if(background||stage!=='current'||mention)continue
    if(!/问心蛊|蛊契|施蛊|中蛊/.test(line))continue
    // 无关的普通蛊毒不归这件灵宝判断。持有灵宝时允许同一句内把问心蛊简称为“蛊”。
    if(bound===null&&!/问心蛊|蛊契/.test(line))continue
    const words=people.reduceRight((s,p)=>s.slice(0,p.at)+'某人'+s.slice(p.end),line)
    const ids=subjects(line,people).map(p=>p.name&&save.人物[p.name]?.人物ID)
    const same=ids.every(id=>id&&id===bound)
    const includesBound=!ids.length||ids.includes(bound)
    const assertion=pattern=>{
      const found=pattern.exec(words)
      if(found)return !negative.test(words.slice(0,found.index))
    }
    const blocked=unavailable.test(words)
    const applied=blocked?undefined:assertion(apply)
    if(applied===true&&(!fresh||!same||actor==='other'&&!/被|由你|遭你/.test(words)))
      conflict('本轮施用及对象须与 use_relic 实际结契回执相符。')
    if(applied===false&&fresh&&includesBound)conflict('正文否认本轮已完成的施用。')
    const hit=assertion(effect)
    if((hit===true&&(!bound||!same))||(bound&&includesBound&&(hit===false||assertion(failed))))
      conflict('结契结果或受蛊人与存档不符。')
    if((/问心蛊|蛊契/.test(line)&&assertion(released))||(credit.test(words)&&assertion(restored))||(!blocked&&assertion(renewed)))
      conflict('本世契约不可解除，也不能恢复使用次数。')
  }
}

// 只保存表示本次授权和结果的最小凭据。对话、规划摘要和记忆均无权创建或变更蛊契。
export const guClaims={
  id:'gu-claims',
  capture({receipt}){
    const event=receipt.result?.战外使用?.灵宝
    if(event?.source==='gu'&&event.op==='施蛊')return {by:event.人物,id:event.对象ID}
  },
  plan({initial,save,player,summary},rows){
    const before=state(initial,player),fresh=rows.length>0
    if(fresh&&(rows.length!==1||before!==''||rows[0].by!==player||!rows[0].id))
      conflict('本轮施蛊人、次数或初始资格不符。')
    const proof={player,bound:fresh?rows[0].id:before,fresh}
    verify(proof,save,summary)
    return proof
  },
  story(proof,{save,text}){verify(proof,save,text)},
  check(proof,{save,text,memory}){
    verify(proof,save,text)
    for(const evt of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])]){
      verify(proof,save,evt.summary)
      verify(proof,save,evt.quote)
    }
  }
}
