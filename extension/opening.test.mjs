import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {buildOpening, openingMessage, stateHash} from './cultivation-remake/src/opening-state.mjs'
import {greeting} from './cultivation-remake/src/entrance.mjs'
import {startOpening, previousCommittedProse, ensureExtensionSettings} from './cultivation-remake/src/host-tt.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {degree,presetChoices,availablePoints,isHome,parseChoices,choiceVersion,sampleRequest} from './cultivation-remake/ui/opening/choices.mjs'
import {创建样本,境界项,字段} from './cultivation-remake/lib/character/profile/model.mjs'
import {painting,portrait} from './cultivation-remake/ui/opening/paintings.mjs'
import {yearsButton} from './cultivation-remake/ui/opening/years.mjs'
import {acquire,generate} from './cultivation-remake/ui/opening/loadout.mjs'
import {foundationRecord} from './cultivation-remake/ui/opening/foundation.mjs'
import {readMemoryBranch} from './cultivation-remake/lib/memory/branch.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const reload=x=>JSON.parse(JSON.stringify(x))
const turn=(previousStat,opts={})=>createPlanDTurnSession(data,{playerInput:'稍候片刻',previousStat:reload(previousStat),...opts})
const act=(s,name,args)=>{const r=s.execPlannerTool(name,args);assert.ok(r.accepted,r.error);return r}
const hero='柳听雪'
test('九族男女主角各有独立画稿和头像取景，横竖屏保留原封面',()=>{
  const ids=new Set()
  for(const race of 字段.种族.enum)for(const sex of [0,1]){
    const {id,x,y,zoom}=portrait(race,sex)
    assert.ok(!ids.has(id),id)
    ids.add(id)
    const file='月下问道/画稿/九族主角/'+race+'_'+(sex?'女':'男')+'.webp'
    assert.equal(painting[id],file)
    assert.ok(existsSync(new URL('../doc/美术/'+file,import.meta.url)),file)
    // 画稿约为 4:5，眼线在头像框的 45% 处。裁切不得露出画外空白。
    assert.ok(Math.min(x,100-x)*zoom>=50&&y*zoom*1.25>=45&&(100-y)*zoom*1.25>=55,id)
  }
  assert.equal(painting.vista,'月下问道/画稿/镜湖问月.webp')
  assert.equal(painting.cover,'朱砂开局/画稿/封面.webp')
})

function custom(i=1) {
  return {...presetChoices(i),name:hero,appearance:'眉尾有一颗小痣',background:'自幼在客店长大'}
}

test('年岁留空使用根基推算，逐项覆盖后保留到首楼、规划、正文交接和重读',()=>{
  const c={...custom(),race:'妖族',origin:'白狐'}
  const p=创建样本(sampleRequest(c),c.seed,foundationRecord(c)).p
  assert.deepEqual(buildOpening(data,c).save.人物[hero].寿元,{...p.寿元,外观年龄:18})
  c.years.look=25
  assert.deepEqual(buildOpening(data,c).save.人物[hero].寿元,{...p.寿元,外观年龄:25})
  c.years={age:512,life:800,look:25}
  const slot=reload(openingMessage(buildOpening(data,c),'本格修仙')).variables[0]
  const s=turn(slot.stat_data)
  const actual=s.exportRecoveryDraft().stagedSave.人物[hero]
  assert.deepEqual(actual.寿元,{年龄:512,寿命:800,外观年龄:25})
  assert.equal(actual.修炼进度.修炼进度,0)
  const plan=s.buildPlanningUserMessage()
  act(s,'submit_plan_handoff',{scene:{presentNpcIds:[]},refs:{characters:[]},elapsedSeconds:60,
    stopAt:'稍候',beats:[{order:1,summary:'稍候片刻',panelId:''}]})
  for(const brief of [plan,s.getGeminiBriefText()]){
    for(const t of ['已开智，具有人形','白狐','外观年龄', '25','512','散修'])assert.ok(brief.includes(t),t)
  }
})

test('姓名下只显示外观年龄，旧版空值沿用 18 岁，手填值独立于实龄',()=>{
  const c=custom()
  assert.equal(c.years.look,18)
  for(const look of [null,0,32]){
    c.years={...c.years,age:99,life:130,look}
    assert.ok(yearsButton(c).includes('<span>外观年龄</span><b>'+(look??18)+' 岁</b>'))
    assert.deepEqual(buildOpening(data,c).save.人物[hero].寿元,{年龄:99,寿命:130,外观年龄:look??18})
  }
})

test('零点自由选境界与年岁，拒绝寿尽和非法岁数',()=>{
  const c={...custom(),level:5,L:境界项.at(-1)[0]}
  c.years={age:0,life:8000,look:37}
  assert.equal(availablePoints(c),0)
  const p=buildOpening(data,c).save.人物[hero]
  assert.equal(p.寿元.年龄,0)
  assert.equal(p.修炼进度.修炼进度,0)
  for(const patch of [{age:-1},{life:0},{age:8000},{look:3.5},{age:NaN}]){
    assert.throws(()=>buildOpening(data,{...c,years:{...c.years,...patch}}))
  }
})

test('所有起始境界修为为零，读旧试选忽略手填进度，续档保留实际修为',()=>{
  for(const [L] of 境界项){
    const c={...custom(L?1:2),L}
    assert.ok(!Object.hasOwn(c.years,'progress'))
    const {save}=buildOpening(data,c)
    assert.equal(save.人物[hero].修炼进度.修炼进度,0)
  }
  const old=custom()
  old.years.progress=75
  const c=parseChoices({版本:'月下问道试选6',选择:old},data.rawGraph.nodes.filter(isHome))
  assert.ok(!Object.hasOwn(c.years,'progress'))
  const {save}=buildOpening(data,old)
  assert.equal(save.人物[hero].修炼进度.修炼进度,0)
  save.人物[hero].修炼进度.修炼进度=38.5
  assert.equal(turn(save).exportRecoveryDraft().stagedSave.人物[hero].修炼进度.修炼进度,38.5)
})

test('试选 5 的强大档不改变新版基础修习，当前试选拒绝额外档位且不污染原文件',()=>{
  const c=custom()
  const {years,partners,kit,freeIdentity,...previous}=c
  const old={版本:'月下问道试选5',选择:{...previous,power:'强大'}}
  const towns=data.rawGraph.nodes.filter(isHome)
  const migrated=parseChoices(old,towns)
  assert.deepEqual(migrated,c)
  assert.equal(old.选择.power,'强大')
  assert.equal(sampleRequest(migrated).同阶实力,'普通')
  assert.throws(()=>parseChoices({版本:choiceVersion,选择:{...c,power:'强大'}},towns))
  assert.equal(sampleRequest(custom(2)).同阶实力,'入门')
  assert.ok(!('power' in custom(0)))
})

test('旧雪谷封存保留当时的原文与预置人物，玩家改写不会被认成默认剧情',()=>{
  const prose='冬末，你随飞雪剑脉脉主韩映雪沿东线巡山。刚转过冰崖，石阶上便横出一名绿衫修士。袖口的鹿纹在风里一闪，一面灵盾已封住去路。'
  const old={...custom(0),prose}
  const built=buildOpening(data,old)
  assert.ok(built.prompt.includes(prose))
  assert.deepEqual(built.save.presentNpcIds,['npc_fj_04_002','npc_enemy_li'])
  assert.deepEqual(buildOpening(data,{...old,prose:'巡山归来。'}).save.presentNpcIds,[])
})

test('开局只使用手选根基和行囊，三种故事分离故乡与起点，非雪谷档无样例污染',()=>{
  for(const i of [0,1,2]){
    const c=custom(i)
    if(i!==0)c.loc=data.rawGraph.nodes.find(p=>isHome(p)&&p.domain==='锦州').id
    c.yin=false;c.yang=null
    if(i===2)c.mortalRoot='无灵根'
    const {save,prose}=buildOpening(data,c)
    const p=save.人物[hero],base=foundationRecord(c)
    assert.equal(p.性别,'女')
    assert.equal(p.体质.元阴,false)
    assert.equal(p.体质.元阳,null)
    assert.deepEqual(p.先天属性,base.先天属性)
    assert.deepEqual(p.灵根,base.灵根)
    assert.equal(p.故乡.节点,c.loc)
    assert.equal(save.地点.节点,i===0?'loc_fj_04_001':c.loc)
    assert.equal(save.时间.年,i===1?7156:7217)
    assert.equal(p.持有.灵石,0)
    assert.deepEqual(p.持有.装备,{})
    assert.deepEqual(p.持有.物品,{})
    assert.equal(p.出战配置,undefined)
    assert.equal(save.presentNpcIds.length,i===0?2:0)
    assert.ok(!save.人物.沈青舟)
    const s=turn(save,{previousProse:prose})
    assert.match(s.buildPlanningUserMessage(),/柳听雪/)
    assert.doesNotMatch(s.buildPlanningUserMessage(),/沈青舟/)
    if(i!==0)assert.doesNotMatch(s.buildSelectionContext(),/厉无常|韩映雪|雪谷/)
  }
  assert.deepEqual(Object.keys(buildOpening(data,{...custom(0),prose:'我独自进山。'}).save.人物),[hero])
})

test('开局物品、装备槽、灵兽和傀儡技能经过交接、核验、提交与重读仍可用',()=>{
  const c=custom()
  c.level=0
  for(const kind of ['装备','物品','灵石','灵兽','傀儡','灵石']) acquire(c.basket,generate({kind},17,c.L),availablePoints(c))
  const opened=buildOpening(data,c),msg=reload(openingMessage(opened,'本格修仙'))
  const first=msg.variables[0],p=first.stat_data.人物[hero]
  assert.equal(stateHash(first),first.remake_meta.statHash)
  assert.equal(previousCommittedProse(msg),'月下问道 · 萍水仙缘')
  assert.ok(opened.prompt.includes(c.prose))
  const branch=readMemoryBranch([msg])
  assert.ok(branch.key)
  assert.equal(p.持有.灵石,200)
  assert.equal(Object.keys(p.战斗配装.装备栏).length,1)
  assert.equal(p.出战配置.类别,'灵兽')
  const s=turn(first.stat_data,{previousProse:msg.mes,memoryParent:branch.key})
  act(s,'submit_plan_handoff',{scene:{presentNpcIds:[]},refs:{characters:[]},elapsedSeconds:60,stopAt:'稍候',
    beats:[{order:1,summary:'稍候片刻',panelId:''}]})
  const brief=s.getGeminiBriefText()
  for(const text of [hero,c.appearance,c.background])assert.ok(brief.includes(text),text)
  assert.doesNotMatch(brief,/沈青舟|韩映雪|厉无常/)
  const prose='你在原地等了一会儿。'
  s.buildSettlementUserMessage(prose)
  const settled=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(settled.accepted,settled.error)
  const {finalSave}=reload(s.getCommitCandidate())
  const after=turn(finalSave).exportRecoveryDraft().stagedSave
  assert.equal(after.玩家名,hero)
  assert.equal(after.时间.秒,60)
  assert.equal(after.人物[hero].持有.灵石,200)
  assert.deepEqual(after.人物[hero].战斗配装,p.战斗配装)
  assert.deepEqual(after.物品库,first.stat_data.物品库)
  for(const k of ['灵兽','傀儡'])for(const unit of Object.values(p.持有[k]))
    for(const id of unit.技能)assert.ok(after.功法库[id])
  for(const id of p.持有.功法)assert.ok(after.功法库[id])
})

test('自定义玩家可依照真实姓名开战与续战',()=>{
  const s=turn(buildOpening(data,custom(0)).save)
  const ids=['player','npc_enemy_li']
  act(s,'create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))})
  const battle=s.execPlannerTool('advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
  assert.equal(battle.ended,false,battle.error)
  const next=turn(s.exportRecoveryDraft().stagedSave)
  assert.ok(next.exportRecoveryDraft().stagedSave.战况.参战[hero])
  act(next,'inspect_battle',{})
})

test('自创体质的文字占一格，五维和所选灵根实际参与年龄推演，重读不重抽',()=>{
  const c=custom(0)
  c.story=2
  c.body.关键词=[]
  c.bodyText='拂晓指尖凝露'
  c.points=foundationRecord(c).先天属性
  c.points.悟性--
  c.points.根骨++
  const one=buildOpening(data,c).save
  const p=one.人物[hero]
  assert.deepEqual(p.先天属性,c.points)
  assert.equal(p.体质.效果,undefined)
  assert.equal(p.体质.叙述效果,c.bodyText)
  assert.match(turn(one).buildPlanningUserMessage(),/拂晓指尖凝露/)
  assert.deepEqual(buildOpening(data,reload(c)).save,one)
  c.roots=['金','木','水','火','土']
  assert.ok(buildOpening(data,c).save.人物[hero].寿元.年龄>p.寿元.年龄)
})

test('同名冲突、伪造行囊、超支和错误地点均在写入前拒绝',()=>{
  for(const patch of [{name:'韩映雪'},{name:'__proto__'},{loc:'不存在'},{level:5,roots:['水']},{appearance:123}]){
    assert.throws(()=>buildOpening(data,{...custom(),...patch}))
  }
  const c=custom()
  acquire(c.basket,generate({kind:'灵石'},1,c.L),20).price=99999
  assert.throws(()=>buildOpening(data,c))
})

test('所有难度从封存完整回读，开篇包含所选主角、地点、身份、装备与伙伴，不泄露立绘和隐藏人物',()=>{
  const towns=data.rawGraph.nodes.filter(isHome)
  for(const [i,[level]] of degree.entries()){
    const c={...custom(2),level:i,years:{age:29,life:90,look:28},freeIdentity:'执药人',relic:'mirror',
      partners:['沈梨','沈桃','沈杏'].map(name=>({name,sex:'女',race:'人族',L:1,relation:'同门',appearance:'白衣',personality:'寡言'}))}
    if(!i)acquire(c.basket,generate({kind:'灵石'},1,c.L),1)
    const restored=parseChoices(reload({版本:choiceVersion,选择:c}),towns,data.npcCatalog)
    assert.deepEqual(restored,c)
    const {prompt,save}=buildOpening(data,restored)
    assert.equal(save.开局.难度,level)
    for(const word of [level,hero,'凡人','执药人','松津城','药铺门前','照心璧','29 岁','28 岁',c.appearance,c.background,c.prose,'沈杏','白衣'])
      assert.ok(prompt.includes(word),word)
    assert.doesNotMatch(prompt,/凡人凡人|base64|remake_meta|stat_data|undefined|\[object Object\]/)
    if(!i)assert.ok(prompt.includes('灵石'))
  }
  const {prompt}=buildOpening(data,custom(0))
  assert.match(prompt,/天玄剑宗飞雪剑脉弟子/)
  assert.match(prompt,/申时末.*剑麓外山雪谷/)
  assert.doesNotMatch(prompt,/厉无常|npc_enemy_li/)
})

function host() {
  const id='原聊天'
  const original=[{mes:greeting,variables:[{第三方:42}]}]
  const ctx={characterId:0,characters:[{avatar:'修仙.png',name:'本格修仙',data:{extensions:{cultivation_remake_opening:true}}}],getCurrentChatId:()=>id}
  ensureExtensionSettings(ctx).boundCharacters['修仙.png']=true
  const st={name1:'玩家名',chat:original,replaceChatContents(rows){this.chat=reload(rows)},async saveChatConditional(){this.disk=reload(this.chat)},
    async reloadCurrentChat(){this.chat=reload(this.disk)}}
  return {original,ctx,options:{st,context:()=>ctx,choices:custom(2),source:id,getStaticData:async()=>data}}
}
test('TT 原聊天问候保存初始 MVU，开局原文只在玩家楼出现一次，回读后拒绝重复提交',async()=>{
  const {options,ctx}=host(),{st}=options
  const sent=await startOpening(options)
  assert.equal(ctx.getCurrentChatId(),'原聊天')
  assert.equal(st.chat.length,2)
  assert.equal(sent,st.chat[1])
  assert.equal(sent.name,'玩家名')
  assert.equal(sent.is_user,true)
  assert.equal(sent.variables,undefined)
  assert.equal(sent.mes.split(options.choices.prose).length,2)
  assert.equal(previousCommittedProse(st.chat[0]),'月下问道 · 自由开局')
  assert.equal(st.chat[0].variables[0].第三方,42)
  assert.equal(st.chat[0].variables[0].stat_data.玩家名,hero)
  assert.deepEqual(st.disk,st.chat)
  await assert.rejects(startOpening(options),/不能覆盖/)
  assert.deepEqual(st.disk,st.chat)
})

test('群聊、切卡、聊天有进度、保存失败或回读不符时不触发首轮，写入失败恢复原问候',async()=>{
  for (const setup of [
    ({ctx})=>{ctx.groupId='群聊'},
    ({ctx})=>{ensureExtensionSettings(ctx).boundCharacters['修仙.png']=false},
    ({options:o})=>{o.source='另一聊天'},
    ({options:o})=>{o.st.chat=[{is_user:true,mes:'先前的行动'}]},
    ({options:o})=>{o.st.chat=[{mes:greeting,variables:[{stat_data:{旧档:true}}]}]},
    ({options:o})=>{o.st.chat=[{mes:'旧文'}]},
    ({options:o})=>{o.st.chat=[{mes:greeting,swipes:[greeting,'另一份']} ]},
    ({options:o})=>{o.st.flushDebouncedChatSave=async()=>{o.st.chat.push({is_user:true,mes:'先前的行动'})}},
    ({options:o})=>{o.st.saveChatConditional=async()=>false},
    ({options:o})=>{o.st.reloadCurrentChat=async()=>{o.st.chat[0].variables[0].stat_data.人物[hero].持有.灵石++}},
    ({options:o})=>{o.st.reloadCurrentChat=async()=>{o.st.chat[1].mes='改过的输入'}},
    ({options:o,ctx})=>{o.getStaticData=async()=>{ctx.characterId=1;return data}}
  ]){
    const h=host()
    setup(h)
    const {st}=h.options,prior=st.chat
    await assert.rejects(startOpening(h.options))
    if(!st.disk)assert.deepEqual(st.chat,prior)
  }
})
