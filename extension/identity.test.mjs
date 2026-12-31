import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {currentRoster,rosterBackground} from './cultivation-remake/src/ui.mjs'
import {decodeStat} from './cultivation-remake/src/save-codec.mjs'
import {identityScope} from './cultivation-remake/src/identity.mjs'
import {ageConflict,appearanceProof,publicIntroductions,provesDescription} from './cultivation-remake/lib/npc/evidence.mjs'
import {verifyDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'

const read=file=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+file+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const id='npc_fj_04_004',name='白秋禾',label='蒙面女医'
const roundTrip=save=>decodeStat(JSON.parse(JSON.stringify(save)),data)
function session(playerInput,previousStat){
  const s=createPlanDTurnSession(data,{playerInput,previousStat})
  const call=(tool,args)=>{
    const r=s.execPlannerTool(tool,args)
    assert.equal(r.accepted,true,r.error)
  }
  call('prepare_character',{id})
  call('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[id]},refs:{characters:[{id,fields:['appearance']}]},
    beats:[{order:1,summary:name+'在药馆门前。'}],factsLocked:[name+'手捧药箱。'],stopAt:'等待回应'})
  return s
}
function finish(s,text,reviews){
  s.buildSettlementUserMessage(text)
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK',...reviews})
  assert.equal(r.accepted,true,JSON.stringify(r.errors))
  return s.getCommitCandidate()
}
function first(){
  const s=session('与一位蒙面女医相遇，只看见她戴着面纱。')
  const prose='蒙面女医走进药馆。'
  assert.ok(!s.getGeminiBriefText().includes(name))
  return finish(s,prose+'<panel id="1"/>',{appearanceReviews:[{id,label,quote:prose}]})
}
const initial=first()
test('匿名姓名不进作者标题、亮相指示、锁定事实或行动摘要，公开背景仍可见',()=>{
  const save=roundTrip(initial.finalSave)
  const info=save.人物[name].npc信息
  assert.equal(info.姓名已公开,false)
  info.公开档案={行事习惯:'问诊前会洗手'}
  const s=session('我向蒙面女医打个招呼。',save)
  const brief=s.getGeminiBriefText()
  assert.ok(!brief.includes(name)&&brief.includes(label)&&brief.includes('问诊前会洗手'))
  assert.ok(rosterBackground(info).some(([,v])=>v==='问诊前会洗手'))
  const [row]=currentRoster([{variables:[{remake_meta:{commitVersion:'v',swipe:0},stat_data:save}]}]).filter(x=>x.id===id)
  assert.equal(row.label,label)
  assert.ok(!JSON.stringify(row).includes(name))
  const next=finish(s,'蒙面女医点了点头。')
  assert.equal(next.finalSave.人物[name].人物ID,id)
})
test('本人当面自报后改用化名仍保留已公开姓名，原候选继续隐藏',()=>{
  const s=session('她愿意亲口告诉我自己的本名。',roundTrip(initial.finalSave))
  assert.ok(s.getGeminiBriefText().includes(name))
  const reveal=finish(s,'蒙面女医停下脚步，轻声道：“我叫白秋禾。”白秋禾略一点头。')
  const known=roundTrip(reveal.finalSave)
  assert.equal(known.人物[name].npc信息.姓名已公开,true)
  assert.equal(known.人物[name].npc信息.称呼,name)
  const later=finish(session('与她继续交谈。',known),'白秋禾自称秦霜。')
  assert.equal(later.finalSave.人物[name].npc信息.称呼,'秦霜')
  assert.ok(session('我想起她的姓名。',roundTrip(later.finalSave)).getGeminiBriefText().includes(name))
  assert.ok(!session('点头。',initial.finalSave).getGeminiBriefText().includes(name))
})
test('未公开姓名先于自报出现在正文、旁人引语或档案中，核验与提交前均停止',()=>{
  for(const line of ['白秋禾放下药箱。蒙面女医自称白秋禾。','蒙面女医念着告示：“我叫白秋禾。”','蒙面女医说：“那人自称白秋禾。”']){
    const s=session('她不愿意当面说出自己的本名。',roundTrip(initial.finalSave))
    assert.ok(!s.getGeminiBriefText().includes(name))
    s.buildSettlementUserMessage(line)
    assert.match(s.storyConflict(),/未公开姓名/,line)
    assert.ok(!s.storyConflict().includes(name))
    assert.equal(s.execSettlementTool('submit_settlement',{verdict:'OK'}).action,'PAUSE_HARD_CONFLICT')
    const candidate=s.getCommitCandidate()
    assert.equal(candidate.action,'PAUSE_HARD_CONFLICT')
    assert.equal(candidate.finalSave,undefined)
  }
  const scope=identityScope(initial.finalSave,[],'保持匿名。',[id])
  assert.throws(()=>scope.check('蒙面女医沉默。',[{id,外貌:'白秋禾摘下面纱'}]),/未公开姓名/)
})
test('旧档隐去预设外貌时按旧称保护，姓名相近的另一人和已公开资料不受影响',()=>{
  const old=structuredClone(initial.finalSave)
  delete old.人物[name].npc信息.姓名已公开
  assert.ok(old.人物[name].npc信息.隐藏预设外貌)
  old.人物.白秋禾子={人物ID:'other',npc信息:{称呼:'白秋禾子'}}
  const before=structuredClone(old)
  const scope=identityScope(old,[],'我点头。',[id,'other'])
  assert.equal(scope.brief('白秋禾与白秋禾子'),'蒙面女医与白秋禾子')
  scope.check('白秋禾子朝蒙面女医挥了挥手。')
  assert.deepEqual(old,before)
})

const person=(id,称呼)=>({人物ID:id,npc信息:{称呼}})
const people={玩家名:'江鹤',人物:{江鹤:{},宁远:person('a','宁掌柜'),宁远山:person('b','宁掌柜乙'),楚枫:person('c','楚大夫')}}
const message={id:'s',type:'秘密',status:'active',summary:'口令是银灯初照。',knownBy:['player','a']}
const location={...message,summary:'青石桥下埋着一枚玉印',keywords:['青石桥','玉印']}
function grant(prior,visible,input='',quote=visible){
  verifyDisclosures({events:[prior]},{updatedEvents:[{id:'s',addKnownBy:['b'],quote}]},people,visible,input)
}
test('紧邻两段对话分别找受众，第二段主体不丢首字，引用重复可定位真实原句',()=>{
  const first='宁掌柜对楚大夫说：“我先走了。”'
  const second='宁掌柜对宁掌柜乙说：“口令是银灯初照。”'
  grant(message,first+second)
  grant(message,'纸上写着「'+second+'」随后，'+second,'',second)
  assert.throws(()=>grant(message,second.replace('银灯初照','雨后青山')+first.replace('我先走了','口令是银灯初照')),/addKnownBy/)
})
test('口令写在引号中仍能找到真正受众，问话和其他被撤行动不授权',()=>{
  const gave='你向宁远山说：“口令是银灯初照。”'
  grant(message,gave,'我把口令“银灯初照”告诉宁远山。之后我取消出门。')
  grant(message,gave,'我先把口令告诉宁远山，再把口令告诉楚大夫。')
  for(const input of ['我只告诉宁远口令“银灯初照”。','我问宁掌柜：“要不要将口令传给宁远山？”随后等他回答。','我告诉宁远山口令。撤销这次告知。'])
    assert.throws(()=>grant(message,gave,input),/addKnownBy/)
})
test('部分公开可单独记见闻，旧事完整内容仍只给原知情者',()=>{
  const update={knownBy:['b'],summary:'青石桥是约好碰面的地方。',quote:'宁掌柜对宁远山说：“去青石桥。”'}
  const archive={events:[location]}
  verifyDisclosures(archive,{newEvents:[update]},people,update.quote,'')
  assert.throws(()=>verifyDisclosures(archive,{newEvents:[{...update,summary:location.summary}]},people,update.quote,''),/addKnownBy/)
  assert.throws(()=>grant(location,update.quote),/addKnownBy/)
  assert.throws(()=>grant(location,'宁掌柜对宁远山说：“青石桥和玉印都很出名。”'),/addKnownBy/)
  grant(location,'宁掌柜告诉宁远山：“一枚玉印埋在青石桥下。”')
  assert.throws(()=>grant(location,'宁掌柜的车夫对宁远山说：“青石桥下埋着一枚玉印。”'),/addKnownBy/)
  const quote='宁掌柜告诉宁远山：“青石桥下埋着一枚玉印。”'
  verifyDisclosures(archive,{newEvents:[{...update,summary:location.summary}],updatedEvents:[{id:'s',addKnownBy:['b'],quote}]},people,quote,'')
  assert.deepEqual(location.knownBy,['player','a'])
})
test('不同主体、嵌套引语、同名与连续纠正不会把旧称绑给旁人',()=>{
  for(const text of ['宁掌柜的堂弟自称魏雨。','宁掌柜听见邻座说：“我叫魏雨。”','宁掌柜解释：“他说过『我叫魏雨』。”','宁掌柜自称宁远山。']){
    const state=structuredClone(people)
    publicIntroductions(state,text,['a','b'],{})
    assert.deepEqual(state,people)
  }
  const state=structuredClone(people)
  publicIntroductions(state,'宁掌柜颔首，纠正道：“我叫魏雨。”魏雨又自称宋鸣。',['a'],{})
  assert.equal(state.人物.宁远.npc信息.称呼,'宋鸣')
  assert.deepEqual(state.人物.宁远.npc信息.曾用称呼,['宁掌柜','魏雨'])
})
test('旁人代词和引文不能证明本人到场，真实同句和并肩动作可以',()=>{
  const d={name:'姜雪',id:'snow'}
  const check=(body,quote=body)=>appearanceProof(people,[d],body)(d,quote)
  assert.ok(!check('姜雪的车夫下马，他走来。','他走来'))
  assert.ok(!check('若是顺利，姜雪明日就会出现。','姜雪明日就会出现'))
  assert.ok(check('宁远山与姜雪并肩走来。'))
  assert.ok(check('画上写着“姜雪推门而入。”姜雪推门而入。','姜雪推门而入。'))
})
test('只核对本人的当前外观年龄，同一引文中的衣饰变化按各自的动作区分',()=>{
  const p={种族:'人族',修炼进度:{大境界:'凡人'},寿元:{外观年龄:46}}
  assert.ok(!ageConflict(p,'当年十八周岁时受过的伤已经好了。'))
  assert.ok(ageConflict(p,'看起来已是九旬老翁。'))
  assert.ok(!ageConflict({...p,修炼进度:{大境界:'化神'}},'看上去约十八周岁。'))
  const line='宁掌柜乙换上紫绸衣，宁掌柜换上碧绸衣。'
  const check=(id,value)=>provesDescription(people,id,'着装',line,line,value)
  assert.ok(check('a','碧绸衣')&&check('b','紫绸衣'))
  assert.ok(!check('b','碧绸衣')&&!check('a','紫绸衣'))
})

// R2 候选没有此标记。用正式存档解码和同一个会话入口走到交接、核验和下一楼。
test('旧档无姓名标记时，普通续玩不回填，确认真名只写入自报分支',()=>{
  const legacy=structuredClone(initial.finalSave)
  delete legacy.人物[name].npc信息.姓名已公开
  const raw=JSON.stringify(legacy)
  const fromOld=()=>roundTrip(JSON.parse(raw))
  const silent=session('我与蒙面女医打个招呼。',fromOld())
  assert.ok(!silent.getGeminiBriefText().includes(name))
  const unchanged=finish(silent,'蒙面女医向你点头。')
  const info=roundTrip(unchanged.finalSave).人物[name].npc信息
  assert.equal(Object.hasOwn(info,'姓名已公开'),false)
  assert.equal(info.称呼,label)
  const s=session('蒙面女医愿意当面告诉我自己的姓名。',fromOld())
  const sibling=finish(s,'蒙面女医轻声道：“我叫白秋禾。”')
  const saved=roundTrip(sibling.finalSave)
  assert.equal(saved.人物[name].人物ID,id)
  assert.equal(saved.人物[name].npc信息.姓名已公开,true)
  assert.ok(session('我向她点头。',saved).getGeminiBriefText().includes(name))
  assert.ok(!session('我向她点头。',roundTrip(unchanged.finalSave)).getGeminiBriefText().includes(name))
  assert.equal(JSON.stringify(legacy),raw)
})

test('旧档已有真名称呼时无需再次自报，旧雪谷同行尚未知名的敌人沿用代称',()=>{
  const legacy=roundTrip(initial.finalSave)
  const info=legacy.人物[name].npc信息
  delete info.姓名已公开
  info.称呼=name
  const known=session('我朝她拱手。',roundTrip(legacy))
  assert.ok(known.getGeminiBriefText().includes(name))
  const next=finish(known,'白秋禾点头。')
  assert.equal(Object.hasOwn(next.finalSave.人物[name].npc信息,'姓名已公开'),false)
  const snow={开局:{雪谷同行:true},人物:{厉无常:{人物ID:'npc_enemy_li',npc信息:{}}}}
  const scope=identityScope(snow,[],'我看向远处。',['npc_enemy_li'])
  assert.equal(scope.brief('厉无常站在树下。'),'绿衫修士站在树下。')
  assert.throws(()=>scope.check('厉无常站在树下。',[]),/未公开姓名/)
  assert.deepEqual(snow.人物.厉无常.npc信息,{})
})

test('流式预览和待结算楼层保护未公开姓名，核验与重试仍能发现原文冲突',()=>{
  const s=session('我向蒙面女医点头，仍只用蒙面女医代称。',roundTrip(initial.finalSave))
  const preview=s.prosePreview()
  const good='蒙面女医微微点头。'
  const raw=good+'她正是白秋禾。'
  assert.equal(preview(good),good)
  assert.equal(preview('<p>'+raw+'</p>'),'<p>'+good+'她正是〔未公开姓名〕。</p>')
  assert.ok(!preview('她正是白<b>秋</b>禾。').replace(/<[^>]*>/g,'').includes(name))
  const args={chatId:'local',targetFloor:4,targetSwipe:0,rawProse:raw}
  const draft=JSON.parse(JSON.stringify(s.exportRecoveryDraft(args)))
  assert.equal(draft.rawProse,raw)
  assert.equal(draft.cleanProse,preview(raw))
  const retry=createPlanDTurnSession(data,{restoredDraft:draft,playerInput:draft.playerInput,previousStat:roundTrip(initial.finalSave)})
  for(const current of [s,retry]){
    current.buildSettlementUserMessage(draft.rawProse)
    assert.match(current.storyConflict(),/未公开姓名/)
    assert.equal(current.execSettlementTool('submit_settlement',{verdict:'OK'}).action,'PAUSE_HARD_CONFLICT')
    assert.equal(current.getCommitCandidate().action,'PAUSE_HARD_CONFLICT')
  }
})
test('流式自报须等本人说出口，重排与重复格式化不能使旁白取得提前披露权',()=>{
  const s=session('她愿意当面自报姓名。',roundTrip(initial.finalSave))
  const view=s.prosePreview(),line='蒙面女医轻声道：“我叫白秋禾。”白秋禾微微点头。'
  assert.equal(view(line),line)
  assert.ok(!view('白秋禾微微点头。').includes(name))
  assert.equal(view(line),line)
  assert.equal(s.exportRecoveryDraft({rawProse:line}).cleanProse,line)
  assert.equal(finish(s,line).finalSave.人物[name].npc信息.姓名已公开,true)
})
