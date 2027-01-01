import {hasRelic} from '../lib/character/relics.mjs'
import {narration} from '../lib/npc/narration.mjs'
import {directAccounts} from '../lib/memory/disclosure.mjs'

// 一条事件只有一个 knownBy。看见后果不能据此回填隐蔽行为的施动者、手段或身份。
// 按本轮候选的交接、行动和正文取证，不为隐身引入开关、永久状态或新的交接字段。
const hidden=/隐身|隐形|隐去(?:了)?身形|隐匿(?:了)?(?:身形|行踪|气息)|隐没身形|藏匿身形|隐去踪迹|隐遁身形/
const appear=/现身|显(?:出|露|了|现)(?:了)?身形|(?:解除|撤去|撤掉|结束|退出|取消|收起|散去)(?:了)?(?:魔戒的?)?(?:隐身|隐形)/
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
export function checkSceneStory({save,player,battle,text,input}){
  if(battle||save.战况)return
  const field=hasRelic(save,player,'field'),ring=hasRelic(save,player,'ring')
  if(!field&&!ring)return
  const main=narration(text).main
  const active=ring&&chunks(narration(input).main).some(action)
  for(const sentence of main.split(/[。；\n]/)){
    if(doubt.test(sentence)||/(?:未|没|不|别|难以|何曾|岂能)(?:曾|能|敢|会|真|直接|真的)?(?:看|识|察觉|发现|锁定|反击|还击|回击|向你|对你|朝你)/.test(sentence))continue
    if(field&&chunks(sentence).some(fieldClaim))
      contradiction('平然立场只改变战外态度，不能直接提供身份知识或改写关系。')
    if(!active||/能否|能不能|险些|差点|想象|假设|若[是能]|不可能|试图|不能|无法|否定|未必|怎么可能/.test(sentence))continue
    for(const part of chunks(sentence)){
      if(appear.test(part)||/事后|先前|当时|方才|之前|事先|传闻|据说|误以为|试图|差点|险些/.test(part))continue
      if(/(?:看破|识破|看穿|察觉到?|发现)(?:了)?(?:你|主角)的?魔戒(?:的)?隐身/.test(part)||
        /(?:看见|看清|察觉到|发现|锁定)(?:了)?(?:仍在|正(?:在)?|还在)?(?:魔戒)?隐身(?:中|时|状态下)的(?:你|主角)(?=$|正|仍|还|正在)/.test(part)||
        /(?:你|主角)(?:仍在?|还在|尚在|正(?:在)?)隐身(?:中|时|期间).{0,8}(?:对你|向你|朝你|针对你)(?:发起)?(?:反击|还击|回击)/.test(part))
        contradiction('战外魔戒隐身时不能看破主体或对其反击，能观察到的是行动后果。')
    }
  }
}

const mentionsHero=(s,player)=>s.includes(player)||/(?:你|主角|玩家)(?!们)/.test(s)
// 主体和动作同属一个分句时才核对归因。单纯提及同一件物品不能变成私密事实。
const stem=s=>compact(s).replace(/了(?:一个|个)?|着|的|一下|[这那][只块件盏张]/g,'')
function privateActs(plan,player,prose){
  const facts=[]
  const sources=[...(plan?.beats??[])]
  // 规划可以省略动作细节。隐身后同句内的连续动作仍以实际正文为准，遇显露或新句即止。
  if(prose)for(const sentence of prose.split(/[。；！？\n]/)){
    if(hidden.test(sentence))sources.push({summary:sentence,observableBy:['player']})
  }
  for(const b of sources){
    if(!Array.isArray(b.observableBy)||!b.observableBy.includes('player'))continue
    const parts=chunks(narration(b.summary??'').main)
    const start=parts.findIndex(action)
    if(start<0||!mentionsHero(parts[start],player))continue
    const words=[]
    for(const s of parts.slice(start)){
      if(appear.test(s))break
      const cue=hidden.exec(s)
      const raw=stem(cue?s.slice(cue.index+cue[0].length):s).replaceAll(player,'').replace(/^[你我]/,'')
      if(/只见|只看|只听|发现|察觉|回应|问好/.test(raw))break
      if(raw.length>=3)words.push(raw)
    }
    facts.push({allowed:new Set(b.observableBy),words})
  }
  return facts
}
function attributed(part,player,words){
  if(!mentionsHero(part,player)||doubt.test(part))return false
  const line=stem(part)
  return words.some(w=>line.includes(w))
}
function methodClaim(s,save,player){
  const line=String(s)
  if(!hidden.test(line))return false
  // 独立的法术名、物品名及另一名具名施术者不继承主角的私密来源。
  if(!hidden.test(line.replace(/隐身符|隐形符|隐身衣|隐形衣/g,'')))return false
  if(mentionsHero(line,player)||ringCause(line))return true
  if(doubt.test(line)&&!line.includes('魔戒'))return false
  const before=line.slice(0,hidden.exec(line).index)
  return !Object.keys(save.人物).some(n=>n!==player&&before.replace(/(?:自己|当场|也|突然|又|施法|随即)+$/,'').endsWith(n))
}
function fail(){
  throw Error('隐蔽行为和可见后果的知情人不同。请拆成独立事件，旁观见闻只保留可见后果，摘要、关键词和引语都不要带入私有原因。明确告知后才可给实际听见者增知。')
}

export function checkSceneMemory({save,player,battle,text,input,plan,archive},memory){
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
  const prose=narration(text).main,story=chunks(prose)
  const performed=story.some(s=>action(s)&&(mentionsHero(s,player)||/^(?:借助?魔戒|隐身|隐去身形)/.test(s)))
  const live=ring&&!battle&&!save.战况
  const use=live&&performed&&chunks(narration(input).main).some(action)
  const acts=privateActs(plan,player,use?prose:null)
  // 不把已放弃的计划当成本轮实际见闻。普通隐匿只有交接与正文都成立时才有额外受众限制。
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
    test(a.content))
  for(const u of updates){
    if(!u.addKnownBy?.length)continue
    const prior=history.find(e=>e.id===u.id)
    if(prior&&u.addKnownBy.some(id=>!shared(id,s=>ringCause(s)&&u.quote?.includes(s),prior.knownBy)))fail()
  }
  for(const e of entries){
    const parts=fields(e)
    const needsRing=parts.some(s=>s.includes('魔戒'))
    const methods=parts.some(s=>chunks(String(s)).some(t=>methodClaim(t,save,player)))||use&&e.keywords?.includes('魔戒')
    for(const id of e.knownBy??[]){
      if(id==='player')continue
      if(!restricted){
        // 只比对同一旧事。另一件已经公开的事情不能给本条补授权，也不永久禁止谈论这件灵宝。
        for(const p of history){
          const key=compact(p.summary)
          if(key&&parts.some(s=>compact(s).includes(key))&&!p.knownBy.includes(id)&&!shared(id,ringCause,p.knownBy))fail()
        }
        continue
      }
      const denied=acts.filter(f=>use||!f.allowed.has(id))
      if(!use&&(!denied.length||publicWitness(story,save,id)))continue
      if(methods&&!shared(id,s=>hidden.test(s)&&(!needsRing||s.includes('魔戒'))))fail()
      if(!methods&&denied.some(f=>parts.some(s=>chunks(s).some(t=>attributed(t,player,f.words))))&&
        !shared(id,s=>denied.some(f=>f.words.some(w=>stem(s).includes(w)))))fail()
    }
  }
}

function publicWitness(story,save,id){
  const name=Object.keys(save.人物).find(k=>save.人物[k].人物ID===id)
  return name&&story.some(s=>s.startsWith(name)&&!doubt.test(s)&&
    /^(?:当场|已|立即|也|果然|竟然|竟|直接)*(?:看破|看穿|发现|识破)(?:了)?(?:你|主角)的?(?:隐身|隐形|隐匿)/.test(s.slice(name.length)))
}
