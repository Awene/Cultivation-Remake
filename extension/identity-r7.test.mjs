import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {publicIntroductions} from './cultivation-remake/lib/npc/evidence.mjs'
import {identityScope,publicProjection} from './cultivation-remake/src/identity.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {authorizeNoncombat} from './cultivation-remake/src/noncombat-intent.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'

const masked=()=>({人物:{
  程晚:{人物ID:'a',npc信息:{称呼:'青衣药师',姓名已公开:false,曾用称呼:['青衫客']}},
  叶心:{人物ID:'b',npc信息:{称呼:'守门人',姓名已公开:false}}
}})
const ask='我向青衣药师询问姓名。她愿意告诉我自己的本名。'
const line='你开口问她怎么称呼。\n药师停下脚步，隔着面纱看了你一眼，只低声道：“程晚。”'
for(const [index,[story,ids]] of [
  [line+'程晚微微颔首。',['a']],
  ['我问青衣药师：「敢问芳名？」她答道：「程晚。」',['a','b']],
  ['你向青衣药师询问姓名。青衣药师回答：“程晚”',['a','b']],
  [line.replace('程晚。','我叫程晚。'),['a']],
  ['你问她叫什么名字。青衣药师说：“程晚。”',['a']]
].entries())test('R7 短答自报，预览和落档使用相同本人证据 '+index,()=>{
  const s=masked(),panels={p:{kind:'return',characterId:'a',data:{称呼:'青衣药师'}}}
  const view=identityScope(s,[],ask,ids)
  assert.equal(view.preview(story),story)
  view.check(story,[])
  assert.equal(publicProjection(s)('程晚'),'青衣药师')
  const proof=[]
  publicIntroductions(s,story,ids,panels,(...args)=>proof.push(args))
  assert.deepEqual(proof,[['a','程晚',story.indexOf('程晚')]])
  const a=s.人物.程晚.npc信息
  assert.deepEqual(a,{称呼:'程晚',姓名已公开:true,曾用称呼:['青衫客','青衣药师']})
  assert.equal(panels.p.data.称呼,'程晚')
  assert.deepEqual(s.人物.叶心,masked().人物.叶心)
})

const Q='你问青衣药师怎么称呼。'
const reply='青衣药师答道：“程晚。”'
for(const [i,text] of [
  reply,'你问青衣药师伤势如何。'+reply,'你问她的师父叫什么名字。'+reply,
  '你问青衣药师那病人怎么称呼。'+reply,'你没有问青衣药师怎么称呼。'+reply,
  '你问守门人怎么称呼。'+reply,Q+'守门人抢答：“程晚。”',
  Q+'青衣药师的妹妹道：“程晚。”',Q+'青衣药师转述：“程晚。”',
  Q+'青衣药师照着信纸念道：“程晚。”',Q+'她只是想：“程晚。”',
  Q+'青衣药师和守门人齐声道：“程晚。”',Q+'青衣药师没有回答：“程晚。”',
  Q+'青衣药师道：“听见她说『程晚』了。”',Q+'青衣药师答道：“程晚？”',
  Q+'守门人插了一句。'+reply,Q+'青衣药师替别人回答：“程晚。”',
  '昨日你问青衣药师怎么称呼。'+reply,'你问她怎么称呼。她道：“程晚。”',
  '他说：“你问青衣药师怎么称呼。青衣药师回答：『程晚。』”',
  Q+'青衣药师答道：“叶心。”',Q+'青衣药师抬头，书童低声道：“程晚。”',
  Q+'青衣药师道：“程晚。”这是她替师姐报的名字。',Q+'青衣药师道：“程晚。”守门人抢答。',
  Q+'青衣药师准备回答：“程晚。”',Q+'青衣药师答道：“程晚。”那声音却来自一旁的守门人。'
].entries())test('R7 无法绑定本人答名，仍然匿名 '+i,()=>{
  const s=masked(),ids=['a','b']
  const scope=identityScope(s,[],ask,ids)
  assert.throws(()=>scope.check(text,[]),/未公开姓名/,text)
  publicIntroductions(s,text,ids,{})
  assert.deepEqual(s,masked())
})
test('R7 前文泄露、保密指令、同称呼和不在场不会由后文答名追认',()=>{
  const s=masked()
  assert.throws(()=>identityScope(s,[],ask,['a']).check('程晚走来。'+line,[]))
  assert.throws(()=>identityScope(s,[],'仍不公开姓名。',['a']).check(line,[]))
  assert.throws(()=>identityScope(s,[],ask,['b']).check(line,[]))
  s.人物.叶心.npc信息.称呼='青衣药师'
  assert.throws(()=>identityScope(s,[],ask,['a','b']).check(Q+reply,[]))
  s.人物.叶心.npc信息.称呼='蒙面药师'
  assert.throws(()=>identityScope(s,[],ask,['a','b']).check(Q+line.split('\n')[1],[]))
})

const targets={人物:{
  谢云桥:{人物ID:'player'},
  林弦:{人物ID:'l',npc信息:{称呼:'林师姐',曾用称呼:['青衫客']}},
  周砚:{人物ID:'z',npc信息:{称呼:'周师兄'}}
},presentNpcIds:['l','z']}
const authorize=(input,targetName='林弦',actorName)=>authorizeNoncombat({name:'noncombat_check',
  args:{scene:'盗取',targetName,actorName},input,before:targets,player:'谢云桥'})

test('R7 隐身、临时移动、借阅、引述、他人行动和撤销均无盗取授权',()=>{
  for(const line of [
    '我借魔戒隐身。','我把林弦脚边的铜盆倒扣，躲起来看她的反应。','我偷偷翻看林弦的账本，再合上。',
    '我偷偷拿起林弦的药材验看。','我从林弦身边偷偷走开。','我悄悄拿走林弦交给我的书。',
    '我悄悄拿起林弦的钱袋，看看绣样就放回原处。','我摸一下林师姐的荷包。','借用林弦的佩剑试一试。',
    '我从林弦那里借来一张符，带走研读。','我趁林弦不备，偷偷看一眼，并不取走。',
    '我对林弦说：“我会偷你的荷包。”','我记得昨日偷过林弦的荷包。','如果我偷走林弦的药会如何？',
    '我看着周砚偷取林弦的信。','我让周砚偷走林弦的书。','周砚偷走林弦的书。','我翻动林弦偷来的账本。',
    '我隐身，看林弦有没有被偷。','我想看看偷取林弦的戒指需要几步。','我借魔戒隐身，拿走林弦的令牌翻看，再放回。',
    '我偷林弦的药，算了不偷了。','我先偷走林弦的玉牌，不过我决定不偷了。',
    '我不偷走林弦的令牌。','我偷林弦的令牌，算了。','我偷走林弦的令牌，改成只看一眼。',
    '我偷走林弦的玉佩，不，还是只摸一下。','我偷取林弦的药，撤回上一条。','我只看一眼小偷手里的钱袋。'
  ])assert.throws(()=>authorize(line),/盗取/,line)
})
test('R7 逐动作核对目标、旧称与改口；后一个明确行动不受前一个限制',()=>{
  for(const line of [
    '我不摸周砚的书而是偷取林弦的玉简。','我翻看林弦的行李并偷走其中的书。','我偷林弦的药，再偷周砚的药，撤回最后一次。',
    '我偷偷拿走林弦的银票。','我从林弦身上偷一张符。','我翻看周砚的竹简，再偷走林弦的荷包。','我不拿周砚的东西，改偷林弦的符。',
    '我悄悄取走青衫客腰间的玉佩。','我趁林师姐不注意，顺走她手边的钥匙。',
    '我隐身后翻动周砚的竹匾并偷走林弦的钥匙。','我偷走周砚的钱袋，改为林弦。',
    '我借魔戒隐身，先翻动竹匾，再从林弦的腰间取走令牌。','我偷周砚的书，算了，改偷林弦的。',
    '我趁林弦不备，把她的玉牌收入囊中。'
  ]){
    assert.doesNotThrow(()=>authorize(line),line)
    assert.throws(()=>authorize(line,'周砚'),/盗取/,line)
  }
  for(const target of ['林弦','周砚'])assert.doesNotThrow(()=>authorize('我先偷林弦的钥匙，再偷周砚的钱袋。',target))
  assert.doesNotThrow(()=>authorize('我只站着。','谢云桥','林弦'))
  assert.throws(()=>authorize('我偷走她的令牌。'),/防守方/)
  const dup=structuredClone(targets)
  dup.人物.周砚.npc信息.称呼='林师姐'
  assert.throws(()=>authorizeNoncombat({input:'我偷走林师姐的玉佩。',name:'noncombat_check',args:{scene:'盗取',targetName:'林弦'},before:dup,player:'谢云桥'}))
})
const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const make=(playerInput,previousStat)=>createPlanDTurnSession(data,{playerInput,previousStat})
test('R7 退回不留面板、不占步数、隐匿仍按原判或魔戒改判',()=>{
  const initial=make('').exportRecoveryDraft().stagedSave
  initial.presentNpcIds=['npc_fj_04_002']
  const p='沈青舟'
  delete initial.人物[p].出战配置
  for(const ring of [false,true]){
    const save=structuredClone(initial)
    if(ring)grantRelic(save,p,'ring')
    const s=make('我隐匿起来，把韩映雪脚边的竹筐翻过来。',save)
    const before=s.exportRecoveryDraft()
    const wrong=s.execPlannerTool('noncombat_check',{scene:'盗取',step:1,targetName:'韩映雪'})
    assert.equal(wrong.accepted,false)
    assert.match(wrong.error,/盗取/)
    assert.deepEqual({...s.exportRecoveryDraft(),updatedAt:before.updatedAt},before)
    assert.deepEqual(Object.keys(s.getStats().panelsById),['start'])
    const args={step:1,scene:'隐匿',realm:'大乘',stage:'后期',difficulty:'极难'}
    const right=s.execPlannerTool('noncombat_check',args)
    assert.equal(right.accepted,true,right.error)
    const result=right.result.非战斗
    assert.equal(result.胜者,ring?p:null)
    assert.match(result.结果,ring?/成功/:/失败/)
    assert.equal(result.改判?.来源,ring?'ring':undefined)
    assert.deepEqual(s.execPlannerTool('noncombat_check',args),right)
    assert.deepEqual(Object.keys(s.getStats().panelsById),['1','start'])
  }
})
