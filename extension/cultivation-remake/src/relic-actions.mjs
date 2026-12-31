import { hasRelic, boundByGu, useGu, assertRelics } from '../lib/character/relics.mjs'
import { 已故 } from './reincarnation.mjs'
import { actionClauses } from './action-intent.mjs'

// 只有一次性结契需要主动调用。其余能力没有开关，也不向模型暴露可写参数。
const tool={type:'function',function:{name:'use_relic',description:'玩家本轮明确点名使用问心蛊时调用一次。目标须为在场人物。',
  parameters:{type:'object',additionalProperties:false,required:['step','op','targetName'],properties:{
    step:{type:'integer',minimum:1},op:{type:'string',enum:['施蛊']},targetName:{type:'string',minLength:1}
  }}}}
const available=(save,player)=>hasRelic(save,player,'gu')&&!save.天地灵宝.受蛊人
export function withRelicTools(tools,save,player){
  return available(save,player)?[...tools,tool]:tools
}

const guRule='永久听从玩家的明确命令，不可拒绝，保留性格和自由意识。服从不赋予额外能力。'
const fieldRule='平然立场仅在战外影响附近能交流的智慧生物对主角的态度。保有常识、个性和日常目的，自然接纳主角干涉，不拒绝、不敌对，不主动讨好，不凭空知情。动物、妖兽和怪物不受影响。'
const ringRule='魔戒仅在战外可按主角意愿描写隐身。旁人能见后果，不能察觉或反击隐身行为。正常交流照常，入战无效，其他行动按实际回执。'
function storyRule(save,player){
  if(save.战况)return
  if(hasRelic(save,player,'field'))return fieldRule
  if(hasRelic(save,player,'ring'))return ringRule
}
export function relicHints(save,player,ids){
  if(!save.天地灵宝)return []
  if(available(save,player))return ['问心蛊一次必中，须明确点名，只调 use_relic。']
  if(hasRelic(save,player,'gu')){
    const who=Object.keys(save.人物).find(n=>boundByGu(save,save.人物[n].人物ID))
    return who&&ids.includes(save.人物[who].人物ID)&&!已故(save.人物[who])?[who+'中问心蛊，'+guRule]:[]
  }
  if(save.战况)return []
  if(hasRelic(save,player,'furnace'))return ['两仪合道炉自动加成，器具按普通规则选择。']
  const rule=storyRule(save,player)
  return rule?[hasRelic(save,player,'ring')?'仅主角隐匿判定必成。'+rule:rule]:[]
}

// 施蛊和命令都取本轮最后有效声明。引述中的发令和后文取消的动作不授权。
const quoted=/[“「『"][^”」』"\n]*[”」』"]/g
const retract=/刚才|上(?:一|个)|前(?:言|面)|决定|算了|作罢|反悔|成命|改变主意|^(?:等等)?(?:撤回|取消|撤销)$/
function declaredTarget(input,save,player){
  let selected
  const marked=String(input??'').replace(/[「“『"]问心蛊[」”』"]/g,'问心蛊')
  for(const {text,mode} of actionClauses(marked)){
    if(mode==='reported'||mode==='conditional')continue
    const s=text.replace(quoted,'').replace(/\s/g,'')
    const mentions=/问心蛊|施蛊|下蛊/.test(s)
    if(mode==='cancel'&&(mentions||retract.test(s))){selected=undefined;continue}
    if(!mentions)continue
    if(mode==='negative'){selected=undefined;continue}
    if(!s.includes('问心蛊'))continue
    const targets=Object.entries(save.人物).filter(([n,p])=>n!==player&&
      [n,p.npc信息?.称呼].some(x=>typeof x==='string'&&x&&s.includes(x)))
    if(targets.length!==1){
      if(targets.length>1)selected=null
      continue
    }
    const [name,p]=targets[0]
    const verb=[name,p.npc信息?.称呼].filter(Boolean).reduce((line,n)=>line.replaceAll(n,'某人'),s)
    if(/^某人|^(?:他|她|别人|对方|旁人|有人)|以后|准备|计划|打算|可否|可以吗|如何|怎么|假使|询问|问道|想知道|说过|[吗呢]$/.test(verb))continue
    if(!/(?:用|施放|释放|发动|种下|种入|下|施|放出|催动|打入|植入)问心蛊|问心蛊.{0,6}(?:施蛊|种入|植入|打入|控制|下蛊)/.test(verb))continue
    if(/不|未|没有|取消|拒绝|禁止|别|暂缓/.test(verb)){selected=undefined;continue}
    // 一生只能选一次。并列点名尚未消歧，不能由规划任择其一。
    if(/改为|改对|改向|改成|转而/.test(s))selected=name
    else if(selected===undefined||selected===name)selected=name
    else selected=null
  }
  return selected
}

// “不要出手”否定攻击，“不要停手”否定停手，“不命令”则没有发令。
function commandFor(input,who){
  let order
  const addressed=/(?:命令|吩咐|下令|号令|勒令|让|指示|要求|嘱咐)(?:了|给)?某人|(?:对|向)某人(?:下达|发出)?(?:下令|命令|指令|号令|要求|吩咐)/
  for(const {text,mode} of actionClauses(input)){
    if(mode==='reported'||mode==='conditional')continue
    const s=text.replace(/\s/g,'')
    if(mode==='cancel'&&(retract.test(s)||s.includes(who)||/命令|指令/.test(s))){order=undefined;continue}
    const direct=s.replace(quoted,'')
    if(!direct.includes(who)||!addressed.test(direct.replaceAll(who,'某人')))continue
    const line=s.replaceAll(who,'某人')
    if(/^(?:他|她|对方|旁人|听人|有人)(?:曾|又|也|在|正)?(?:命令|要求|让|请|嘱咐)/.test(line))continue
    if(mode==='negative'||/(?:不|未|没有|不会|没|别)(?:再)?(?:命令|吩咐|下令|号令|勒令|指令|让|指示|要求|嘱咐)/.test(line)){
      order=undefined;continue
    }
    const stop=/(?:停手|住手|停止(?:攻击|出手|进攻)|原地不动|跳过行动|停下攻击|(?:不许|禁止|不得|不要|不准|别|停止)(?:再|继续)?(?:出手|攻击|进攻|动手))/.test(line)
      &&!/(?:不许|禁止|不得|不要|不准|别|不让)(?:再)?(?:停手|住手|停止攻击|原地不动|跳过行动)/.test(line)
    order={stop}
  }
  return order
}
export function executeRelic(input,player,args,ids,text){
  const {op,targetName}=args
  if(op!=='施蛊'||!available(input,player))throw Error('未获得问心蛊或已使用。')
  if(!targetName||declaredTarget(text,input,player)!==targetName)throw Object.assign(Error('问心蛊须由玩家明确声明并点名唯一目标。'),{code:'ACTION_DENIED'})
  const p=input.人物[targetName]
  if(!p?.npc信息||!ids.includes(p.人物ID)||已故(p))throw Error('问心蛊须指定在场且在世的人物。')
  const save=structuredClone(input)
  useGu(save,player,p.人物ID)
  const 摘要=player+'对'+targetName+'施用问心蛊，蛊契已成。'+targetName+guRule
  return {save,elapsedSeconds:0,变化:{},战外使用:{名称:'问心蛊',摘要,明细:['本世仅可结契一次，已使用。'],
    灵宝:{op,source:'gu',人物:player,对象ID:p.人物ID}}}
}

function proseCheck(x,text){
  if(x.bound){
    for(const part of text.split(/[。！？\n]/).filter(s=>s.includes(x.bound)||
        x.command&&x.onlyBound&&/^(?:她|他|对方|受蛊者|中蛊者)/.test(s.trim()))){
      if(/(?:失去|丧失|抹去)(?:了)?(?:全部|所有|自己的)?(?:自主|自由|自我)?(?:意识|意志)|成为.{0,4}无意识的傀儡/.test(part.replace(/(?:没有|并未|不会|未曾|并没有)(?:失去|丧失|抹去|成为)/g,''))||
         x.command&&/(?:当场|公然|明确|断然|坚决|竟然)?(?:拒绝(?:了)?(?:执行|听从|服从|你|主角|命令|指令|玩家)|拒绝了|拒不|违抗|抗命|不肯执行|不听从)/.test(part.replace(/(?:没有|并未|无法|不能|不敢|不可|未曾)(?:再|去)?(?:拒绝|抗命|违抗)/g,'')))
        throw Error(x.bound+'受问心蛊约束，保留意识但不能拒绝玩家命令。')
    }
  }
}
// 已中蛊者保留自主行动；玩家明确要求其停手时，主、额外动作均不可交给自动攻击。
export function guBattleOrders(save,state,input,args){
  const id=save.天地灵宝?.受蛊人
  if(!boundByGu(save,id)||args.event)return args
  const who=Object.keys(save.人物).find(n=>save.人物[n].人物ID===id)
  if(!who||!state.参战[who]||state.参战[who].离场)return args
  if(!commandFor(input,who)?.stop)return args
  const orders=(args.orders??[]).filter(x=>x.id!==id)
  if(args.rounds>1)throw Error(who+'奉命停手，本次只推进一轮，不能再交给托管攻击。')
  return {...args,orders:[...orders,{id,主要:{类型:'跳过'},额外:{类型:'跳过'}}]}
}

export const relicRule={
  id:'official-relics',
  capture({receipt}){
    const r=receipt.result.战外使用?.灵宝
    if(r)return r.对象ID
  },
  plan({initial,save,player,input,battle,interrupted,summary,audience},rows){
    if(!initial.天地灵宝)return
    assertRelics(save)
    const lines=[]
    const expected=structuredClone(initial.天地灵宝)
    if(rows.length)expected.受蛊人=rows[0]
    if(rows.length>1||save.天地灵宝?.标识!==expected.标识||save.天地灵宝?.受蛊人!==expected.受蛊人)throw Error('天地灵宝改变须有对应的结契回执。')
    if(!interrupted&&available(save,player)){
      const target=declaredTarget(input,save,player)
      const p=target&&save.人物[target]
      if(p&&audience.includes(p.人物ID)&&!已故(p))throw Error('尚无施蛊回执，请按声明调用 use_relic。')
    }
    // 纯叙事规则随本局自动生效。战斗回合不提供隐身或平然特权。
    const rule=!battle&&!initial.战况&&storyRule(save,player)
    if(rule)lines.push(rule)
    const bound=save.天地灵宝.受蛊人&&Object.keys(save.人物).find(n=>boundByGu(save,save.人物[n].人物ID)&&
      (audience.includes(save.人物[n].人物ID)||rows.includes(save.人物[n].人物ID)))
    if(bound)lines.push(bound+'受问心蛊约束，'+guRule)
    const command=!!bound&&!!commandFor(input,bound)
    const proof={lines,bound,command,onlyBound:audience.length===1,ledger:expected}
    proseCheck(proof,summary)
    return proof
  },
  writer:x=>x.lines,settle:x=>x.lines,
  story(x,{text}){proseCheck(x,text)},
  check(x,{save,memory}){
    assertRelics(save)
    if(save.天地灵宝?.标识!==x.ledger.标识||save.天地灵宝?.受蛊人!==x.ledger.受蛊人)throw Error('结算不能改写灵宝授权或持久效果。')
    if(x.bound)for(const ev of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])])
      proseCheck(x,[ev.summary,ev.quote].join(' '))
  }
}
