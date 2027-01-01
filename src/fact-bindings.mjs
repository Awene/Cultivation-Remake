import {actionClauses} from './action-intent.mjs'

// 只核对能定位到同一个人物、随行或行动的陈述。原始事实继续由各域保存，
// 私密答复不再抄入第二份草稿，也不出现在错误提示中。
const quote=/[“「『"]([^”」』"\n]*)[”」』"]/g
const uncertain=/如果|假如|假设|要是|倘若|或许|以为|传闻|听说|据说|似乎|打算|准备|本想|原想|是否|能否|[？?]/
const negative=/没(?:有|能|曾)?|并非|不是|并不|不曾|尚未|从未|未曾|不肯/
const escape=s=>s.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')
const alternatives=names=>names.slice().sort((a,b)=>b.length-a.length).map(escape).join('|')
const parts=text=>text.split(/[，,。；;！!\n]/).map(x=>x.trim()).filter(Boolean)

// 只在说话者和答复有明确语法关系时比较。无名对白或代词不借用上一句话的主语。
function verifyRecall(recall,text){
  if(!recall?.length)return
  const people=alternatives(recall.map(p=>p.name))
  const saying='(?:低声|轻声|悄声|独自|单独|私下|又|也)?(?:说出|答道|复述|回答|念出|轻念|记得|记起|回忆起|说|道|答|念)'
  const speaker=new RegExp('('+people+')(?:'+saying+'(?:了|道|的)?|的?(?:暗号|口令|密语)(?:是|为)|(?=[:：]))[：:“「『"\\s]*$')
  const after=new RegExp('^[。！!，,]?[”」』"][，,\\s]*('+people+')'+saying+'(?=[。！!，,；;\\s]|$)')
  for(const {phrase} of recall){
    const holders=recall.filter(p=>p.phrase===phrase)
    for(const hit of text.matchAll(new RegExp(escape(phrase),'g'))){
      const prefix=text.slice(Math.max(0,hit.index-100),hit.index).split(/[。；;！？!?\n]/).at(-1)
      if(uncertain.test(prefix)||negative.test(prefix))continue
      const name=speaker.exec(prefix)?.[1]??after.exec(text.slice(hit.index+phrase.length))?.[1]
      if(name&&!holders.some(p=>p.name===name))
        throw Error('单独复述的口令与该答话人实际知情范围不符。')
    }
  }
}

function companions(read){
  return read('companionAnswers')?.rows??read('combat')?.allies??[]
}

// 同名不猜。以实际出战配置或战报为准，别名只用于识别明确陈述。
function verifyCompanions(rows,player,text){
  const aliases=new Map(rows.map(({owner})=>[owner,owner]))
  for(const {owner} of rows)if(owner===player||owner==='主角'){
    for(const alias of [player,'主角','你'])aliases.set(alias,owner)
  }
  const owner='('+alternatives([...aliases.keys()])+')'
  for(const unit of rows){
    if(rows.some(x=>x!==unit&&x.name===unit.name))continue
    const name=escape(unit.name)
    const following=new RegExp(name+'(?:才|正|就|原来)?(?:是|属于|归|的主人是)(?:'+owner+'(?=的|所有|$)的?)?(?:一只|一具|一头)?(灵兽|傀儡)?')
    const leading=new RegExp(owner+'(?:的|放出|唤出)(?:了|的)?(?:一只|一具|一头)?(灵兽|傀儡)(?:名为|名叫|叫做|是)?'+name)
    for(const line of parts(text)){
      if(!line.includes(unit.name)||uncertain.test(line)||negative.test(line))continue
      const clause=line.replace(/[“”「」『』"\s]/g,'')
      const match=following.exec(clause)??leading.exec(clause)
      if(!match)continue
      const [,who,kind]=match
      if(kind&&kind!==unit.kind||who&&aliases.get(who)!==unit.owner)
        throw Error('随行的类别或主人与本轮配置、战报不符。')
    }
  }
}

const refusal=/^(?:明确|正式|当面|果断|直接|还是|最终|坚决|决定|选择|当场|却|仍|并|已){0,3}(?:拒绝|拒接|谢绝|推掉|推辞|婉拒|不肯接|未曾接|没有接|并未接|没接|未接)(?:了|下|受|取|那|这|一|项|笔|桩|份|个|此|该){0,6}(?:委托|任务|差事|悬赏|单)/
const noDelivery=/^(?:仍然|最终|依然|明确|仍|并|还){0,3}(?:没有|没|尚未|并未|未能|拒绝)(?:交付|交差|结清|交割)(?:了|这|份|一|项|个){0,5}(?:委托|任务|差事|悬赏)/
const collected=/(?:拾起|捡起|捡走|拾取|收走|拿走|取走)|(?:收下|拿到)了?(?:这|那|其|全部|[两一二三四五六七八九十\d]+)[块件枚把张柄颗本只个份]|(?:收入|收进|装进|装入|塞进|放进|放入)(?:了|自己的?|你的?)?(?:荷包|囊中|口袋|行囊|怀里|储物袋|背包|包里)/

function verifyActions(quests,readOnly,player,text){
  const accepted=quests.some(r=>r.op==='接取'),delivered=quests.some(r=>r.op==='交付')
  const actor=new RegExp('^(?:随后|于是|最终|最后|当即|这次|此番|当场|而后)?(?:你|我|主角|'+escape(player)+')')
  // 对话中的“我”不一定是主角。以当前叙述为准，排除假设、旧事和转述。
  for(const clause of actionClauses(text)){
    if(clause.mode==='reported'||clause.mode==='conditional')continue
    const part=clause.text.replace(quote,'')
    if(!actor.test(part)||uncertain.test(part)||/上次|上回|当年|曾经|此前|本来|原先|原本|想起/.test(part))continue
    const action=part.replace(actor,'')
    if(accepted&&refusal.test(action))
      throw Error('正文或事件否认了本轮已有接取回执的委托。')
    if(delivered&&noDelivery.test(action))throw Error('正文或事件否认了本轮已经交付的委托。')
    if(readOnly&&clause.mode==='act'&&collected.test(action)&&!negative.test(action)&&
       !/不|别|拒绝|未|原有|随身|自带|自己的.{1,8}(?:收进|放进|装进)|让|看见|看到|提醒/.test(action))
      throw Error('本轮明确不取物，背包也无对应入账，不能记为已收走。')
  }
}

function verify(player,text,read){
  verifyRecall(read('messages')?.recall,text)
  const rows=companions(read)
  if(rows.length)verifyCompanions(rows,player,text)
  const quests=read('quests')?.rows??[],readOnly=read('claims')?.readOnly
  if(quests.length||readOnly)verifyActions(quests,readOnly,player,text)
}

export const bindingRule={
  id:'factBindings',
  plan({player},_,read){
    if(read('messages')?.recall?.length||companions(read).length||
      read('quests')?.rows?.length||read('claims')?.readOnly)return {player}
  },
  story({player},{text},read){verify(player,text,read)},
  check({player},{memory},read){
    for(const event of [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])])
      if(event.summary)verify(player,event.summary,read)
  }
}
