import {authorizeBattle,battleIntent,verifyBattleActs,verifyRounds} from './battle-receipts.mjs'
import {verifyCombatClaims} from './battle-claims.mjs'
import {eventTexts} from './event-claims.mjs'
import {commandFor} from './gu-intent.mjs'

// 准备、检索和列为备选都不是出场。已有的路人、传闻与只问一次路不强制入档。
const firstMeeting=text=>/初次见面|初见|第一次(?:见|遇|碰见)|素未谋面|从未见过|新认识/.test(text)
const connect=text=>/认真结识|正式结识|长期(?:请教|往来|交往)|日后还要来找|记住.{0,6}(?:外表|相貌|性情|模样)/.test(text)
const failed=text=>/未能见到|未曾露面|没见到|拒绝见面|未能结识|尚未现身/.test(text)

export const acquaintance={
  id:'acquaintance',
  plan({intent,summary,debuts,registry,initial,interrupted,plan}){
    if (interrupted || failed(summary) || !firstMeeting(intent) || !connect(intent)) return
    const known=Object.values(initial.人物).some(p=>p.人物ID && intent.includes(p.姓名) &&
      plan.refs.characters?.some(ref=>ref.id===p.人物ID))
    const named=[...registry.drafts.values()].filter(d=>intent.includes(d.name))
    const label=/(?:人称|大家都叫他|大家都叫她)([^，。！？]{2,8})(?:，|$)/.exec(intent)?.[1]
    const selected=named.length ? named.map(x=>debuts.find(d=>d.id===x.id)) : debuts
    if (!named.length && known && !debuts.length && !label) return
    if (!selected.length || selected.some(d=>!d))
      throw Error('要正式结识新人物，请用 prepare_character 并把本人 ID 放进 refs.characters。')
    // 多个未点名的候选由正文和引文消歧，不能要求所有备选都现身。
    return {every:named.length>0,people:selected.map(({id,panelId})=>({id,panelId}))}
  },
  check({every,people},{save,panels}){
    const installed=({id,panelId})=>panels[panelId]?.characterId===id &&
      Object.values(save.人物).some(p=>p.人物ID===id && p.npc信息)
    if (!(every?people.every(installed):people.some(installed)))
      throw Error('正式结识缺人物或初见面板。请核对 appearanceReviews 本人登场原句，未登场报 HARD_CONFLICT。')
  }
}

const exchanges=text=>/(?:切磋|交手|交锋|过招|对战|比试|打完|防守)(?:了|完|第|只|共|约|过|满|上|打)?(?:一|两|[二三四五六七八九十\d]+)(?:个)?(?:轮|回合)/.test(text)
const finished=text=>/(?:完成|打完|结束)(?:了)?(?:这场|本次|本轮|一场)(?:交锋|战斗|切磋|比试)/.test(text)
const played=text=>exchanges(text)||finished(text)
const didNotFight=text=>/未交手|尚未(?:开始|交锋|出手)|没有(?:交手|开打)|(?:拒绝|取消|暂缓|推迟)(?:了)?(?:比试|交手|切磋|交锋)/.test(text)
function checkAllies(allies,text,where,source='实战随行'){
  for(const {name,kind} of allies){
    const wrong=kind==='灵兽'?'傀儡':'灵兽'
    if (!text.includes(name) || [wrong+name,wrong+'「'+name+'」',wrong+'名为'+name,name+'是'+wrong].some(t=>text.includes(t)))
      throw Error(where+'须与'+source+'一致：'+kind+'「'+name+'」。')
  }
}
// 仅回答点名的在场出战配置。重名、未持有、未配置或不在场时不猜归属。
export function companionQuestion(initial,player,present,input){
  const ask=/是什[么麼]|是何|哪种|什么来头/.test(input) && /跟着谁|谁的|主人|归谁|分别跟/.test(input) &&
    /只(?:想知道|问|说|核对|回答)|别叫|不(?:把.{1,10})?放出|不出战/.test(input) && !played(input)
  if(!ask && !/(?:唤出|放出|随行).*(?:一轮|参战|切磋|试招)|(?:切磋|试招).*(?:唤出|放出|随行)/.test(input))return
  const rows=[]
  for(const [owner,p] of Object.entries(initial.人物)){
    if(owner!==player&&!present.includes(p.人物ID))continue
    const {类别:kind,名称:name}=p.出战配置??{}
    if(!name||name.length<2||!input.includes(name)||!['灵兽','傀儡'].includes(kind))continue
    const unit=p.持有?.[kind]?.[name]
    if(unit?.数量>0)rows.push({name,owner:owner===player?'主角':p.npc信息?.称呼||owner,kind,
      ...(kind==='灵兽'&&unit.种族 && {species:unit.种族})})
  }
  if(rows.length && new Set(rows.map(x=>x.name)).size===rows.length)return {ask,rows}
}

export function companionCue(request){
  if(!request)return []
  const text=request.rows.map(x=>x.owner+'的'+x.kind+'「'+x.name+'」').join('、')
  return [text+(request.ask?'。由本人逐一说明类别与主人，不出战。':'。出战按主人编队，随行不另建人物或野兽。')]
}

export const companionAnswers={
  id:'companionAnswers',
  plan({companions,interrupted,battle}){
    if(!companions?.ask||interrupted)return
    if(battle)throw Error('仅询问随行类别和主人，不推进交锋。')
    return companions
  },
  writer:companionCue,
  story({rows},{text}){
    checkAllies(rows,text,'主线','随行配置')
    for(const {name,owner,kind,species} of rows){
      if(!text.includes(kind)&&!(species&&text.includes(species)))throw Error('随行问答缺少所问类别。')
      // 仅拦截明确断言给另一名在场主人的情形，不从对话中的“我、你、他”猜归属。
      for(const other of rows)if(other.owner!==owner && other.owner!=='主角' &&
          text.split(/(?<=[。！？!?，,\n])/).some(line=>{
            const sentence=line.trim().replace(/^[「“]/,'').replace(/[。！!，,」”]+$/,'')
            return sentence===name+'是'+other.owner+'的'+kind || sentence===name+'归'+other.owner+'所有'
          }))
        throw Error('随行问答中的主人和出战配置不符。')
    }
  }
}

export const combat={
  id:'combat',
  authorize:authorizeBattle,
  plan({input,intent,summary,battle,observedActs,battleFacts,panels,initial,save,player,interrupted,paused}){
    const order=battleIntent(input,player,initial)
    // 停战回执有结束记录但没有计时轮。交锋数量仍由真实轮报核对。
    const settled=battle?.ended&&battle.roundsSettled===0&&battle.elapsedSeconds===0&&
      ['停战','求饶获准'].includes(battle.ending?.结束原因)
    const requiresExchange=settled?exchanges:played
    const waiting=order.actions.beforeExchange&&!order.spectator
    if(waiting&&battle?.roundsSettled>0)throw Error('双方明确暂不交手，不能结算实际交锋。')
    const expected=requiresExchange(summary) && !didNotFight(summary) && !/提议|打算|商议|准备|邀请|如果|假如|上次|回忆/.test(summary) ||
      order.allowed!==false && !(order.background&&order.allowed==null) && !order.spectator && requiresExchange(intent) && !interrupted && !paused && !didNotFight(summary) && !/尚未同意|等.{0,4}(?:同意|答复|回应)|只(?:是)?提议/.test(intent)
    if(!battle){
      const needsMove=(order.actions.main?.kind==='strike'||order.actions.side?.art)&&
        (order.actions.opponent||initial.战况?.参战?.[player])&&order.allowed!==false&&
        !order.spectator&&!interrupted&&!paused&&!didNotFight(summary)
      if(order.stop&&initial.战况&&!paused&&!interrupted)
        throw Object.assign(Error('战斗尚未结束，须先取得停战回执。'),{missingReceipt:'battle'})
      if(waiting&&!needsMove){
        verifyRounds(summary,0,'交接')
        return {waiting:true,roundsSettled:0,allies:[]}
      }
      if(expected||needsMove)throw Object.assign(Error('本轮交锋尚无战报。create_battle 只排阵，实际交手须 advance_battle。'),{missingReceipt:'battle'})
      return
    }
    const {panelId,roundsSettled,participants}=battle
    verifyRounds(summary,roundsSettled,'交接')
    // 首轮只核对本人的明确限制与受蛊者本轮命令。后续托管轮数不能沿用首轮动作。
    for(const row of observedActs??[]){
      if(!row.attacked)continue
      const held=row.id==='player'?order.defend:commandFor(input,save,row.name,player)?.stop
      if(held)throw Error(row.name+'的实际攻击与本轮防守或停手要求冲突。')
    }
    const acts=roundsSettled===1&&observedActs?.length?observedActs:undefined
    verifyBattleActs(acts,summary,'交接')
    const allies=[]
    if(expected && /唤出|放出|随.{0,6}参战|带.{0,6}出战/.test(intent)){
      for(const [owner,p] of Object.entries(initial.人物)){
        if(owner!==player && !participants.some(x=>x.name===owner) && !intent.includes(owner))continue
        for(const kind of ['灵兽','傀儡']){
          for(const name of Object.keys(p.持有?.[kind]??{})){
            if(name.length>=2 && intent.includes(name))allies.push({owner,kind,name})
          }
        }
      }
    }
    const proof={panelId,roundsSettled,allies,...(acts&&{acts}),remember:/记住|记下|记到|记入/.test(intent),expected}
    if(battleFacts){
      proof.facts=battleFacts
      verifyCombatClaims(proof,[summary],'交接',save?.功法库)
    }
    this.check(proof,{panels})
    return proof
  },
  settle({allies,remember}){
    if(!remember||!allies.length)return []
    return ['按战报记入事件摘要，'+allies.map(a=>a.owner+'的'+a.kind+'「'+a.name+'」').join('、')+'。']
  },
  story(proof,{text,save}){
    verifyCombatClaims(proof,[text],'正文',save?.功法库)
    checkAllies(proof.allies,text,'正文')
  },
  check(proof,{panels,memory,save}){
    if(proof.waiting){
      for(const text of eventTexts(memory))verifyRounds(text,0,'记忆')
      return
    }
    const {panelId,roundsSettled,allies,remember,expected}=proof
    const panel=panels[panelId]
    if(panel?.type!=='battle'||!panel.rounds?.length || expected && !roundsSettled)
      throw Error('缺少实际战斗轮报，请核对 advance_battle 的停止原因。')
    if(roundsSettled>0 && panel.rounds.length!==roundsSettled)throw Error('战报轮数与推进回执不符。')
    verifyCombatClaims(proof,eventTexts(memory),'记忆',save?.功法库)
    for(const a of allies){
      if(!panel.replay?.allies.some(x=>x.name===a.name && x.owner===a.owner && x.kind===a.kind))
        throw Error('战报中缺少'+a.owner+'的'+a.kind+'「'+a.name+'」，请核对参战名单。')
    }
    if(memory && remember && allies.length)
      checkAllies(allies,[...memory.newEvents,...memory.updatedEvents].map(x=>x.summary).join('\n'),'memoryOps')
  }
}
