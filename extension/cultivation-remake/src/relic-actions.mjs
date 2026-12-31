import { heldRelic, equippedRelic, isInvisible, setInvisible, fieldActive, setField, boundByGu, assertRelics } from '../lib/inventory/relics.mjs'
import { 施用问心蛊 } from '../lib/noncombat/tool.mjs'
import { 隐身脱战 } from '../lib/combat/session.mjs'
import { 标准 } from '../lib/inventory/generate.mjs'
import { 已故 } from './reincarnation.mjs'
import { actionText } from './turn-requirements.mjs'

const orders=['施蛊','隐身','显形','开启平然立场','关闭平然立场']
const kindOf=op=>op==='施蛊'?'gu':op.endsWith('平然立场')?'field':'ring'
const name={type:'string',minLength:1}
const tool={type:'function',function:{name:'use_relic',description:'按明确声明切换或施蛊。施蛊必填在场 targetName，戒指默认玩家，代指佩戴者才填 actorName。',
  parameters:{type:'object',additionalProperties:false,required:['step','op'],properties:{
    step:{type:'integer',minimum:1},op:{type:'string',enum:orders},actorName:name,targetName:name
  }}}}
export function withRelicTools(tools,save){
  const r=save.天地灵宝
  return r?.ring||r?.gu?.持有人||r?.field?[...tools,tool]:tools
}

const guRule='永久听从玩家的明确命令，不可拒绝，保留性格和自由意识。服从不赋予额外能力。'
const fieldRule='平然立场仅在战外影响附近能交流的智慧生物对主角的态度。保有常识、个性和日常目的，自然接纳主角干涉，不拒绝、不敌对，不主动讨好，不凭空知情。动物、妖兽和怪物不受影响。'
const invisibleRule='隐身期间无人能发现或反击其行为，旁人可见后果，不知施为者。隐身即脱战，卸戒仍持续，既有伤害照常。'
export function relicHints(save,player,ids){
  if(!save.天地灵宝)return []
  const lines=[]
  if(heldRelic(save,player,'gu'))lines.push('问心蛊随身，一次必中。施蛊只调 use_relic，须点名。')
  if(heldRelic(save,player,'field')&&!save.战况&&!fieldActive(save,player))lines.push('平然立场随身，可声明开启。')
  if(heldRelic(save,player,'furnace'))lines.push('两仪合道炉随身，新制、复刻由程序结算。')
  for(const [n,p] of Object.entries(save.人物)){
    if(n!==player&&!ids.includes(p.人物ID)||已故(p))continue
    if(boundByGu(save,p.人物ID))lines.push(n+'中问心蛊，'+guRule)
    if(isInvisible(save,n))lines.push(n+'已隐身。'+invisibleRule)
    else if(equippedRelic(save,n,'ring'))lines.push(n+'已佩戴魔戒，隐匿必成，可声明隐身。')
    else if(heldRelic(save,n,'ring'))lines.push(n+'的魔戒须先穿戴再隐身。')
    if(fieldActive(save,n))lines.push(fieldRule)
  }
  return lines
}

// 只认本轮明确声明。询问、否定、转述和计划均不授予一次性消费权。
function declarations(input,save,player){
  const parts=actionText(input.replace(/[「“](问心蛊|魔戒|平然立场)[」”]/g,'$1')).split(/[，,；。！\n]/)
  const rows=[]
  for(const part of parts){
    const s=part.replace(/\s/g,'')
    if(!s||/你能|可否|可不可以|能否|还未|并未|不对|不向|不把|不将|未对|没对|未用|未使用|不要|不想|不再|不必|不用|不打算|不准|不(?:会|能|可|去|要|曾|打算)?(?:进入|施|启|开|使|激|显|隐|退|关)|尚未|取消(?!隐[形身]|魔戒隐[形身])|拒绝|禁止|别|暂缓|暂时不|没有|以后|暂不|也不|先不|准备|计划|打算|能不能|可以吗|如何|怎么|假使|试问|询问|问道|想知道|说过/.test(s))continue
    if(!/问心蛊|魔戒|隐身|隐形|显形|主动现身|平然立场/.test(s))continue
    const others=Object.keys(save.人物).filter(n=>n!==player&&s.includes(n))
    const actor=others.find(n=>s.startsWith(n)||s.startsWith('让'+n)||s.startsWith('命令'+n))??player
    const verb=actor===player?s:s.slice(s.indexOf(actor)+actor.length)
    if(s.includes('问心蛊')&&/(?:使用|施放|释放|发动|种下|种入|下|施|用|放出|催动|打入|植入)问心蛊|问心蛊.{0,6}(?:施蛊|种入|植入|打入|控制|下蛊)|施蛊/.test(s))
      rows.push({op:'施蛊',actor,part:s})
    if(/(?:关闭|收起|解除|撤去|撤销|停用|退出|关掉)平然立场/.test(s))rows.push({op:'关闭平然立场',actor})
    else if(/(?:开启|打开|启用|激活|发动|使用|展开)平然立场/.test(s))rows.push({op:'开启平然立场',actor})
    if(/(?:解除|关闭|取消|退出|结束|脱离)(?:魔戒)?隐[形身]|显形|主动现身/.test(s))rows.push({op:'显形',actor})
    else if(/(?:进入|开启|打开|发动|激活|开始|使用|我|立即|随即|直接|^)(?:魔戒)?隐[身形]|(?:戴上|使用|用|借助|催动)魔戒.{0,4}隐[形身]/.test(verb))rows.push({op:'隐身',actor})
  }
  return rows
}
function namedTarget(part,save,target,player){
  const names=Object.entries(save.人物).filter(([n,p])=>n!==player&&
    [n,p.npc信息?.称呼].some(x=>typeof x==='string'&&x&&part.includes(x)))
  return names.length===1&&names[0][0]===target
}
export function executeRelic(input,player,args,ids,text,previous){
  const {step,actorName:actor=player,targetName:target,op='施蛊'}=args
  const p=input.人物[actor]
  if(!orders.includes(op)||!p||已故(p)||actor!==player&&!ids.includes(p.人物ID)||args.artId||args.itemId&&args.itemId!=='天地灵器/gu'||
     (op==='施蛊')!==!!target||actor!==player&&!['隐身','显形'].includes(op))throw Error('请核对灵宝、在场行动人及目标。')
  const statements=declarations(text,input,player).filter(r=>r.actor===actor&&kindOf(r.op)===kindOf(op))
  const count=previous.filter(a=>a.result.战外使用?.灵宝?.人物===actor&&kindOf(a.result.战外使用.灵宝.op)===kindOf(op)).length
  if(statements[count]?.op!==op)throw Error('须有本轮明确的灵宝声明，不能代为发动或重复使用。')
  if(op==='施蛊'){
    if(!namedTarget(statements[count].part,input,target,player))throw Error('问心蛊须在声明中点名唯一的在场目标。')
    return 施用问心蛊(input,player,{step,targetName:target},ids)
  }
  const save=structuredClone(input),ring=op==='隐身'||op==='显形'
  const source=ring?setInvisible(save,actor,op==='隐身'):setField(save,actor,op==='开启平然立场')
  const exit=op==='隐身'&&隐身脱战(save,actor)
  const 摘要=actor+(ring?'借魔戒':'')+op+(exit?'，立即脱战':'')+'。'
  const 明细=op==='隐身'?[invisibleRule]:op==='开启平然立场'?[fieldRule]:[]
  if(exit)明细.push(exit.停止原因+'，未额外推进战斗轮次。')
  return {save,elapsedSeconds:0,变化:{},战外使用:{名称:save.物品库[source].名称,摘要,明细,
    灵宝:{op,source,人物:actor,...(exit&&{脱战:exit.停止原因,结局:exit.结局,技艺成长:exit.技艺成长})}}}
}

function needed(r,save,player){
  if(r.op==='施蛊')return !!heldRelic(save,player,'gu')
  if(r.op==='隐身')return !isInvisible(save,r.actor)&&!!equippedRelic(save,r.actor,'ring')
  if(r.op==='显形')return isInvisible(save,r.actor)
  return !save.战况&&(r.op==='开启平然立场'?heldRelic(save,player,'field')&&!fieldActive(save,player):fieldActive(save,player))
}
function ruleLines(x){
  return [...x.lines,...x.hidden.map(({name,from,to})=>name+'第'+from+'至'+to+'拍隐身。'+invisibleRule)]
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
  for(const h of x.hidden){
    const fragment=h.full?text:text.split(/[。！？\n]/).filter(s=>/隐身|隐形/.test(s)).join('。')
    const subject=h.id==='player'?'你|主角|'+escapeName(h.name):escapeName(h.name)
    if(new RegExp('(?:发现|察觉|看见|看清|锁定|反击|反扑|识破|感知到)(?:了)?(?:隐身中?的|隐形的)?(?:'+subject+')').test(
       fragment.replace(/(?:没有|并未|无法|不能|未能|未曾|没能|未|无人|不曾|难以|不可能|并没有)(?:再|能|够)?(?:发现|察觉|看见|看清|锁定|反击|反扑|识破|感知到)/g,'')))
      throw Error(h.name+'正隐身，不能被察觉或反击。')
  }
}
// 已中蛊者保留自主行动；玩家明确要求其停手时，主、额外动作均不可交给自动攻击。
export function guBattleOrders(save,state,input,args){
  const id=save.天地灵宝?.gu?.受蛊人
  if(!boundByGu(save,id)||args.event)return args
  const who=Object.keys(save.人物).find(n=>save.人物[n].人物ID===id)
  if(!who||!state.参战[who]||state.参战[who].离场)return args
  const commands=actionText(input).split('，').filter(s=>s.includes(who)&&/(?:命令|吩咐|下令|勒令|让|指示)/.test(s))
  if(!commands.some(s=>/(?:停手|住手|停止攻击|不要出手|原地不动|跳过行动)/.test(s)&&!/(?:不许|禁止|不得|不要|不让)(?:停手|住手|停止攻击|原地不动)/.test(s)))return args
  const orders=(args.orders??[]).filter(x=>x.id!==id)
  if(args.rounds>1)throw Error(who+'奉命停手，本次只推进一轮，不能再交给托管攻击。')
  return {...args,orders:[...orders,{id,主要:{类型:'跳过'},额外:{类型:'跳过'}}]}
}
const escapeName=s=>s.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&')
function visibility(initial,player,plan,rows){
  const result=[]
  if(!initial.天地灵宝?.ring)return result
  const active=new Map(Object.keys(initial.人物).filter(n=>isInvisible(initial,n)).map(n=>[n,1]))
  const close=(name,to)=>{
    const from=active.get(name)
    active.delete(name)
    if(!from||from>to)return
    const id=name===player?'player':initial.人物[name]?.人物ID
    if(id)result.push({name,id,from,to,full:from===1&&to===plan.beats.length})
  }
  for(const beat of plan.beats){
    const r=rows.find(x=>x.panelId===beat.panelId)
    if(r?.op==='显形')close(r.人物,beat.order-1)
    if(r?.op==='隐身')active.set(r.人物,beat.order)
    for(const n of active.keys()){
      const id=n===player?'player':initial.人物[n]?.人物ID
      const action=[beat.summary,...(beat.newFacts??[])].join('。')
      if(!id||!(r?.人物===n||action.includes(n)||n===player&&/你|主角|玩家|隐身|隐形/.test(action)))continue
      if(beat.observableBy?.some(w=>w!==id))throw Error('第'+beat.order+'拍隐身者的行动不可由其他人物直接见闻，请将可见后果另写一拍。')
      beat.observableBy??=[id]
    }
  }
  for(const n of active.keys())close(n,plan.beats.length)
  return result
}

export const relicRule={
  id:'official-relics',
  capture({receipt,after}){
    if(!after.天地灵宝)return
    assertRelics(after)
    const action=receipt.result.战外使用?.灵宝
    if(action)return {panelId:receipt.panelId,op:action.op,人物:action.人物,对象ID:action.对象ID}
  },
  plan({initial,save,player,input,plan,battle,interrupted,summary,audience},rows){
    if(!initial.天地灵宝)return
    assertRelics(save)
    for(const r of declarations(input,save,player)){
      if(initial.战况&&kindOf(r.op)==='field')continue
      if(!interrupted&&!rows.some(x=>x.op===r.op&&x.人物===r.actor)&&needed(r,save,player)&&
        (r.op!=='施蛊'||Object.entries(save.人物).some(([n,p])=>audience.includes(p.人物ID)&&!已故(p)&&namedTarget(r.part,save,n,player))))
        throw Error('尚无'+r.op+'回执，请按声明调用 use_relic。')
    }
    const hidden=visibility(initial,player,plan,rows),lines=[]
    const bound=Object.keys(save.人物).find(n=>boundByGu(save,save.人物[n].人物ID)&&
      (audience.includes(save.人物[n].人物ID)||rows.some(r=>r.对象ID===save.人物[n].人物ID)))
    const command=!!bound&&actionText(input).split('，').some(s=>
      s.includes(bound)&&/(?:命令|吩咐|下令|号令|勒令|指令|让|要求)/.test(s)||/(?:令其|让她|让他)/.test(s))
    if(bound)lines.push(bound+'受问心蛊约束，'+guRule)
    if(fieldActive(save,player)||fieldActive(initial,player)||rows.some(r=>r.op==='开启平然立场'))
      lines.push(fieldRule+'仅限开启到关闭之间。'+(battle||initial.战况||save.战况?'交战时完全暂停，战后恢复。':''))
    if(!lines.length&&!hidden.length&&!rows.length&&!save.天地灵宝.gu?.已用)return
    const proof={lines,hidden,bound,command,onlyBound:audience.length===1,ledger:标准(save.天地灵宝)}
    proseCheck(proof,summary)
    return proof
  },
  writer:ruleLines,settle:ruleLines,
  story(x,{text}){proseCheck(x,text)},
  check(x,{save,memory}){
    assertRelics(save)
    if(标准(save.天地灵宝)!==x.ledger)throw Error('结算不能改写灵宝授权或持久效果。')
    for(const ev of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])]){
      const text=[ev.summary,ev.quote].join(' ')
      proseCheck(x,text)
      for(const h of x.hidden){
        if(!(h.full||/隐身|隐形/.test(text)))continue
        const involved=ev.participants?.includes(h.id)||text.includes(h.name)||h.id==='player'&&/主角|玩家|你/.test(text)
        if(involved&&(ev.addKnownBy??ev.knownBy)?.some(id=>id!==h.id))throw Error('隐身者的行动不能写为旁人的已知事件，请分开记录可见后果。')
      }
    }
  }
}
