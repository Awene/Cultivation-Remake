import {actionFrames} from './action-intent.mjs'
import {hasRelic} from '../lib/character/relics.mjs'
import {narration,mentions} from '../lib/npc/narration.mjs'
import {directAccounts,identities} from '../lib/memory/disclosure.mjs'

// 一条事件只有一个 knownBy。看见后果不能据此回填隐蔽行为的施动者、手段或身份。
// 按本轮候选的交接、行动和正文取证，不为隐身引入开关、永久状态或新的交接字段。
const hidden=/隐身(?!符|衣)|隐形(?!符|衣)|隐匿|隐去踪迹|(?:隐去|隐没|藏匿|隐遁|敛去)(?:了)?(?:身形|行踪|气息)|(?:身形|身影|踪迹|身体)(?:渐渐|彻底|悄然)?(?:隐|消失|隐没|隐去|淡去|不见)/
const appear=/现身|显(?:出|露|了|现)(?:了)?身形|(?:身形|身影|身体)(?:重新|再度|渐渐)?(?:显|浮现)|(?:解除|撤去|撤掉|结束|退出|取消|收起|散去)(?:了)?(?:魔戒的?)?(?:隐身|隐形)/
const doubt=/没有|没能|并未|尚未|未曾|不曾|是否|能否|不会|不再|不(?=隐)|没(?=隐)|未(?=隐)|未能|不能|无法|不是|否认|以为|猜测|怀疑|似乎|仿佛|或许|若是|假如|倘若|如果|本想|打算|准备|传说|回想|回忆|上次|曾经|[?？]/
const compact=s=>String(s??'').replace(/[\s，,。！；、“”「」：:]/g,'')
const chunks=s=>s.split(/[。！？；\n，,;!?]/).map(x=>x.trim()).filter(Boolean)
const fields=e=>[e.summary,e.note,e.quote,...(e.keywords??[])].filter(Boolean)
const action=s=>hidden.test(s)&&!appear.test(s)&&!doubt.test(s)
const ringCause=s=>s.includes('魔戒')&&hidden.test(s)
const fieldPower=/(?:因为?|借助|依靠|凭借|受到?|得益于|靠)平然立场|平然立场(?:使|让|令|直接|自动|强制)/
const fieldConflict=/(?:凭空|无端|自动|立刻|立即|直接)(?:就)?(?:知道|得知|知晓|认出|看穿).{0,10}(?:姓名|来历|师承|秘密|身份)|(?:自动|强制|直接)(?:提升|增加|改变|改写).{0,8}(?:好感|关系)/
const fieldClaim=s=>!doubt.test(s)&&fieldPower.test(s)&&(fieldConflict.test(s)||
  /平然立场(?:让|令|使).{1,6}(?:知道|知晓|得知).{0,6}(?:姓名|来历|师承|秘密|身份)/.test(s))
const privateTopic={type:'见闻',summary:'主角隐身隐形隐去身形魔戒',keywords:['隐身','隐形','隐去身形','魔戒']}

function contradiction(message){
  throw Object.assign(Error(message),{code:'RECEIPT_CONFLICT'})
}

// 仅核对外层叙述中明说的因果。人物猜想、对白、对可见后果的反应都不能当作直接看破。
export function checkSceneStory({save,player,battle,text,input,ringChecks}){
  if(battle||save.战况)return
  const field=hasRelic(save,player,'field'),ring=hasRelic(save,player,'ring')
  if(!field&&!ring)return
  const main=narration(text).main
  const active=ring&&(ringChecks?.length||chunks(narration(input).main).some(action))
  for(const sentence of main.split(/[。；\n]/)){
    if(doubt.test(sentence)||/(?:未|没|不|别|难以|何曾|岂能)(?:曾|能|敢|会|真|直接|真的)?(?:看|识|察觉|发现|锁定|反击|还击|回击|向你|对你|朝你)/.test(sentence))continue
    if(field&&chunks(sentence).some(fieldClaim))
      contradiction('平然立场只改变战外态度，不能直接提供身份知识或改写关系。')
    if(!active||/能否|能不能|险些|差点|想象|假设|若[是能]|不可能|试图|不能|无法|否定|未必|怎么可能/.test(sentence))continue
    for(const clause of chunks(sentence)){
      const part=clause.replaceAll(player,'主角').replace(/我(?!们)/g,'主角')
      if(appear.test(part)||/事后|先前|当时|方才|之前|事先|传闻|据说|误以为|试图|差点|险些/.test(part))continue
      if(/(?:看破|识破|看穿|察觉到?|发现)(?:了)?(?:你|主角)的?魔戒(?:的)?隐身/.test(part)||
        /(?:看见|看清|察觉到|发现|锁定)(?:了)?(?:仍在|正(?:在)?|还在)?(?:魔戒)?隐身(?:中|时|状态下)的(?:你|主角)(?=$|正|仍|还|正在)/.test(part)||
        /(?:你|主角)(?:仍在?|还在|尚在|正(?:在)?)隐身(?:中|时|期间).{0,8}(?:对|向|朝|针对)(?:你|主角)(?:发起)?(?:反击|还击|回击)/.test(part))
        contradiction('战外魔戒隐身时不能看破主体或对其反击，能观察到的是行动后果。')
    }
  }
}

// 生成本轮临时观察记录，不改变交接和历史事件。叙事中的“我”指主角，
// 对白内的“我”不参与主体推断。另一人开始行动只切换施动者，不结束主角的隐身。
const speculation=/猜(?:测|想|到|是)?|怀疑|推测|或许|也许|莫非|可能是|说不定|疑心|疑是|以为|似乎|仿佛|好像|是否|难道|若是|假如|如果|[？?]/
const negate=/并未|并没有|没有|不曾|尚未|未曾|不再|(?:不|没|未)(?:用|借|再|曾)?(?:隐|现身|解除|显露)|并非|否认/
const uncertain=s=>negate.test(s)||speculation.test(s)||/传闻|听说|打算|本想|准备|回忆|上次|曾经/.test(s)
const perception=/^(?:(?:却|只|仅|忽然|突然|又|还|正|亲眼|才|也|猛然|刚好|当场|回头|抬眼|抬头|终于|就|随即|刚才|随后)*)(?:看见|看到|看清|听见|听到|看|望|瞧|听|发现|察觉|注意|目睹|见到|见证|见|闻|感到|观察|感知)/
const clauseText=s=>s.split(/[。！？；\n，,;!?]/).map(x=>x.trim()).filter(Boolean)
function subject(line,names,previous){
  const first=mentions(line,names)[0]
  if(first&&!/(?:向|从|朝|给|跟|找|对|与|问|望|见|冲|看着|听到|在|让|把|将|借|被)$/.test(line.slice(0,first.at))&&
    !/^(?:们|脚边|身旁|面前|背后|身后|手中|附近|旁边|眼前|的(?:脚|手|面|身旁|面前|背后))/.test(line.slice(first.end)))
    return first
  // 第三人称只接紧邻的具名主语。“我/你”后面的“他”不回指主角。
  if(/^[他她](?!们)/.test(line)&&previous?.id&&!['我','你'].includes(previous.label))
    return {...previous,at:0,end:1}
  if(/^(?:他|她|对方|旁人|众人|有人)/.test(line))return {id:null,at:0,end:1}
}
// 分开切换前后动作。肯定的现身不公开之前的所作所为，是否告知另凭正文核实。
function* spans(text){
  for(const part of clauseText(narration(text??'').main)){
    const end=appear.exec(part)
    if(end&&end.index>0&&!uncertain(part)&&hidden.test(part.slice(0,end.index))){
      yield part.slice(0,end.index)
      yield part.slice(end.index)
    }else yield part
  }
}
function timeline(sources,names){
  let concealed=false,actor,previous
  const rows=[]
  for(const {text,receipt=false,allowed,order} of sources){
    if(receipt){concealed=true;actor='player'}
    for(const line of spans(text)){
      const who=subject(line,names,previous)
      if(who){actor=who.id;previous=who}
      const verb=line.slice(who?.end??0)
      if(uncertain(line))continue
      const observes=perception.test(verb)
      const self=actor==='player'||actor===undefined
      const start=self&&!observes&&action(line)
      const end=self&&!observes&&appear.test(line)
      if(start||end){
        concealed=start
        actor='player'
      }
      const raw=start?verb.split(hidden).at(-1):end?verb.split(appear).at(-1).replace(/^后/,''):verb
      rows.push({line,start,end,order,allowed,concealed,actor,observes,move:stem(raw)})
    }
  }
  return rows
}

// 对齐同一分句的动作和对象。允许“把某物翻面 / 翻了某物”换序，
// 仅命中物件或同一人物不算归因。避免把不同句子的两个字拼成动作。
const stem=s=>compact(s).replace(/(?:借助?|使用|靠|凭借|戴上?|用)?魔戒/g,'').replace(/了(?:一个|个)?|着|的|一下|[这那一][只块件盏张]|把|将|随后|然后|接着|先|再|试图|悄悄|伸手|刚才|当时|原来|是由|自己|轻轻|成功|失败|试着|想要|[地去却又]/g,'')
function overlaps(a,b){
  if(a.length<2||b.length<2)return false
  if(a===b)return true
  if(a.length<3||b.length<3||!a.includes(b[0])&&!b.includes(a[0]))return false
  const chars=new Set(b)
  if(new Set([...a].filter(c=>chars.has(c))).size<3)return false
  const pairs=new Set()
  for(let i=0;i<a.length-1;i++)pairs.add(a.slice(i,i+2))
  for(let i=0;i<b.length-1;i++)if(pairs.has(b.slice(i,i+2)))return true
  return false
}
function observe({input,text,plan,save,player,battle,ringChecks=[]}){
  const names=identities(save,player)
  const ring=!battle&&!save.战况&&hasRelic(save,player,'ring')
  const frames=actionFrames(input,player,names.filter(([,id])=>id&&id!=='player').map(([n])=>n))
  const instructions=[]
  for(const f of frames){
    if(f.actor==='other'||f.delegate||f.stage!=='current')continue
    if(f.undo||hidden.test(f.direct)&&negate.test(f.direct)){
      instructions.length=0
    }else if(f.mode==='act')instructions.push({text:f.direct})
  }
  const requested=timeline(instructions,names)
  const beats=timeline((plan?.beats??[]).map(b=>({
    text:[b.summary,...(b.newFacts??[])].join('。'),allowed:b.observableBy,order:b.order,
    receipt:ringChecks.includes(b.panelId)
  })),names)
  const written=timeline([{text}],names)
  const attempted=requested.some(r=>r.start)
  const performed=written.some(r=>r.start)
  const moved=r=>r.actor==='player'&&!r.observes&&r.move.length>=2
  const planned=beats.filter(r=>r.concealed)
  // 交接与本轮指令同时指明的私因，即使正文只写后果，也不能直接授权给旁观者。
  // 不从计划造出事件。明确改意、未执行或当面演示仍按实际叙述。
  const implied=attempted&&planned.length>0&&
    !clauseText(narration(text).main).some(s=>hidden.test(s)&&negate.test(s))
  const use=ring&&(ringChecks.length>0||implied||performed&&(attempted||planned.length>0))
  const actual=written.filter(w=>w.concealed&&moved(w))
  const privateMoves=[...actual,...planned.filter(moved),...requested.filter(r=>r.concealed&&moved(r))]
  const released=written.findIndex(w=>w.end)
  const open=written.filter((w,i)=>!w.concealed&&moved(w)&&
    (performed||released>=0&&i>=released||/当面|当众|当着.{1,12}面/.test(w.line)))
  return {names,beats,performed,use,privateMoves,open,actual}
}

// 仅在本轮含隐身时纠正“整拍直接见闻”的歧义，不给常规回合增加提示。
export function sceneAudience(ctx){
  if(!hasRelic(ctx.save,ctx.player,'ring')||ctx.battle||ctx.save.战况)return
  const {use,beats}=observe(ctx)
  if(use)return new Set(beats.filter(r=>r.concealed).map(r=>r.order))
}

// 每条记忆的所有字段共用一份受众。匹配“是谁做的”和“用了什么”两项独立证据，
// 不能只提一句用了魔戒就授权同一段中所有动作。猜想只能保留为猜想。
function claims(entry,{names,use,privateMoves,open,actual}){
  const acts=new Set()
  let method=false,ring=false
  for(const value of fields(entry)){
    let actor,after=false,previous
    for(const raw of clauseText(value)){
      const part=raw.split(/(?:却|但是?|只是|可惜)(?=并没|未能|没有|没能|未曾)/)[0]
      if(speculation.test(part)||negate.test(part))continue
      const who=subject(part,names,previous)
      if(who){actor=who.id;previous=who}
      const seeing=perception.exec(part.slice(who?.end??0))
      // “林弦看到我挪开铜铃”中我仍是施动者，不能用观察者替换动作主体。
      const asserted=seeing?part.slice((who?.end??0)+seeing[0].length).replace(/^了/,''):part
      const subjectOfFact=seeing?subject(asserted,names):who
      const owner=seeing?subjectOfFact?.id:actor
      if(owner!==undefined&&owner!=='player')continue
      const verb=asserted.slice(subjectOfFact?.end??0)
      if(appear.test(verb))after=true
      const concealed=action(verb)
      if(concealed){method=true;after=false}
      if(use&&verb.includes('魔戒'))ring=true
      if(seeing&&owner===undefined||perception.test(verb))continue
      const move=stem(verb.replace(hidden,'').replace(appear,'')).replace(/^(?:是[他她我你]|随后|之后|后|再|并|还)+/,'')
      if(!move)continue
      const matches=privateMoves.filter(r=>overlaps(r.move,move))
      if(!matches.length)continue
      // 省略主语时需有连续动作证据。不能因物件和动作相同就拒绝“铜铃被挪开”。
      if(owner!=='player'&&!concealed&&!/^(?:把|将|伸手|亲手)/.test(verb))continue
      if(!concealed&&!/刚才|先前|之前|方才|原来/.test(part)&&open.some(r=>overlaps(move,r.move))&&
        (after||!matches.some(r=>actual.includes(r))))continue
      acts.add(move)
    }
  }
  return {acts,method,ring}
}

function fail(){
  throw Error('隐蔽行为和可见后果的知情人不同。请拆成独立事件，施动者和手段仅给 player，旁观者只记可见后果或明确的猜想。摘要、关键词和引语都不要带入私有原因。明确告知后才可给实际听见者增知。')
}

export function checkSceneMemory(ctx,memory){
  const {save,player,battle,text,input,archive}=ctx

  const fresh=memory.newEvents??[],updates=memory.updatedEvents??[]
  const merged=memory.milestones??[]
  if(!fresh.length&&!updates.length&&!merged.length)return
  const old=archive?.events??[]
  const entries=[...fresh,...merged.map(m=>({summary:m.text,knownBy:[m.npcId]}))]
  for(const u of updates){
    const prior=old.find(p=>p.id===u.id)
    if(!prior||u.status==='corrected')continue
    if(u.note)entries.push({note:u.note,knownBy:[...(prior.knownBy??[]),...(u.addKnownBy??[])]})
  }
  const ring=hasRelic(save,player,'ring')
  const field=hasRelic(save,player,'field')
  if(field&&!battle&&!save.战况&&entries.some(e=>fields(e).some(s=>chunks(narration(String(s)).main).some(fieldClaim))))
    throw Error('平然立场不能为事件提供身份知识或直接改变关系，请按实际信息来源重提。')
  if(!entries.some(e=>e.knownBy?.some(k=>k!=='player'))&&!updates.some(u=>u.addKnownBy?.length))return
  if(!ring&&!ctx.plan?.beats?.some(b=>[b.summary,...(b.newFacts??[])].some(t=>hidden.test(t))))return
  const story=chunks(narration(text).main)
  const scope=observe(ctx)
  const {use,performed,beats}=scope
  // 普通隐匿须有明确的私人交接和正文配对，不能拿魔戒的规则覆盖普通行动。
  const acts=beats.filter(r=>r.start&&r.allowed?.includes('player'))
  const restricted=use||performed&&acts.length>0

  const revisit=updates.some(u=>u.addKnownBy?.length)||!restricted&&entries.some(e=>fields(e).some(ringCause))
  const history=ring&&revisit?old.filter(e=>e.status!=='corrected'&&
    e.knownBy?.includes('player')&&fields(e).some(ringCause)):[]
  if(!restricted&&!history.length)return
  const accounts=directAccounts(save,text,input,privateTopic)
  const shared=(id,test,senders=['player'])=>accounts.some(a=>a.receiver===id&&senders.includes(a.sender)&&
    !/(?:猜测|如果|假如|并未|没有|并非|不是|不曾|听说|是否|[?？])/.test(a.content)&&
    !Object.keys(save.人物).some(n=>n!==player&&a.content.includes(n)&&
      /^(?:当时|刚才|曾经|自己|借助?魔戒|使用魔戒)*(?:隐身|隐形|隐去身形)/.test(a.content.split(n).at(-1)))&&
    test(a.content,a.sender))
  // 增知必须传达旧事件的完整主张。共用一种手段或一件物品，不等于同一次动作。
  const retold=(id,p,quote)=>shared(id,(s,sender)=>{
    if(quote&&!quote.includes(s))return false
    const prior=compact(p.summary),words=compact(s)
    if(!prior)return false
    if(words.includes(prior))return true
    return sender==='player'&&prior.startsWith(player)&&words.includes('我'+prior.slice(player.length))
  },p.knownBy)
  for(const u of updates){
    if(!u.addKnownBy?.length)continue
    const prior=history.find(e=>e.id===u.id)
    if(prior&&u.addKnownBy.some(id=>!retold(id,prior,u.quote)))fail()
  }
  for(const e of entries){
    const parts=fields(e)
    const {acts:moves,method,ring:tool}=claims(e,scope)

    for(const id of e.knownBy??[]){
      if(id==='player')continue
      if(!restricted){
        // 只比对同一旧事。另一件已经公开的事情不能给本条补授权，也不永久禁止谈论这件灵宝。
        for(const p of history){
          const key=compact(p.summary)
          if(key&&parts.some(s=>compact(s).includes(key))&&!p.knownBy.includes(id)&&!retold(id,p))fail()
        }
        continue
      }
      if(!use&&(!acts.some(f=>!f.allowed.includes(id))||publicWitness(story,save,id)))continue
      if((method||tool)&&!shared(id,s=>(!method||hidden.test(s))&&(!tool||s.includes('魔戒'))))fail()
      for(const move of moves)if(!shared(id,s=>clauseText(s).some(t=>overlaps(move,stem(t)))))fail()
    }
  }
}

function publicWitness(story,save,id){
  const name=Object.keys(save.人物).find(k=>save.人物[k].人物ID===id)
  return name&&story.some(s=>s.startsWith(name)&&!doubt.test(s)&&
    /^(?:当场|已|立即|也|果然|竟然|竟|直接)*(?:看破|看穿|发现|识破)(?:了)?(?:你|主角)的?(?:隐身|隐形|隐匿)/.test(s.slice(name.length)))
}
