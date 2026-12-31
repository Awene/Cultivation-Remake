import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { buildNpcCatalog } from './build-npcs.mjs'
import { parseYaml } from '../prototype/world/yaml-lite.mjs'
import { buildOpening, openingMessage } from './cultivation-remake/src/opening-state.mjs'
import { presetChoices } from './cultivation-remake/ui/opening/choices.mjs'
import { createNpcRegistry } from '../prototype/npc/registry.mjs'
import { 体质词条 } from '../prototype/character/physique.mjs'
import { dailyPlan } from '../prototype/npc/activity.mjs'
import { hashText, parseInlineProfiles } from '../prototype/settlement/mvu-commit.mjs'
import { previousCommittedProse, renderProseWithBattlePanels } from './cultivation-remake/src/host-tt.mjs'
import { createPlanDTurnSession, PLAN_D_PLANNER_TOOLS, PLAN_D_SETTLEMENT_TOOLS } from './cultivation-remake/src/slice-session.mjs'

const read = n => JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data = {rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const make = opts => createPlanDTurnSession(data,opts)
const copy = value => JSON.parse(JSON.stringify(value))
const han = 'npc_fj_04_002', bai = 'npc_fj_04_004'
function prepare(s, args) {
  const r=s.execPlannerTool('prepare_character',args)
  assert.equal(r.accepted,true,r.error)
  return r.result
}
function plan(s,ids,{here=ids,panelId='',profilesToGenerate=[]}={}) {
  return s.execPlannerTool('submit_plan_handoff',{
    scene:{presentNpcIds:here},elapsedSeconds:0,
    refs:{characters:ids.map(id=>({id,fields:['appearance','manner','deep']}))},
    beats:[{order:1,summary:'相见。',panelId}],profilesToGenerate,stopAt:'会面后'
  })
}
const review = (s,appearanceReviews=[],extra={}) => s.execSettlementTool('submit_settlement',{verdict:'OK',appearanceReviews,...extra})
const block = (id,body) => '<character_profile id="'+id+'">'+body+'</character_profile>'

test('逐本核对私密档案，人物书、打包目录、登场副本各自独立，公开查询不带档案',()=>{
  const dir=new URL('../lore/characters/',import.meta.url)
  const books=fs.readdirSync(dir).filter(f=>f.endsWith('.yaml')).map(f=>parseYaml(fs.readFileSync(new URL(f,dir),'utf8')))
  const save={人物:{}}
  const registry=createNpcRegistry({catalog:data.npcCatalog,save,seed:'test',outfit:()=>'',dead:()=>false})
  for (const book of books) {
    const {id}=book, source=book.layers.nsfw, entry=registry.entries.get(id)
    assert.deepEqual(entry.layers.nsfw,source,id)
    const preview=registry.execute('prepare_character',{id},save)
    const profile=registry.drafts.get(id).人物.私密档案
    assert.deepEqual(profile,source,id)
    if (!source) continue
    assert.ok(!JSON.stringify(preview).includes(source.oral))
    profile.virginityNote.intact='独立副本'
    assert.deepEqual(entry.layers.nsfw,source,id)
  }
  assert.deepEqual(save.人物,{})
})

test('自定义开局只初始化已登场者，开篇提示和面板不带私密档案，旧档缺键下楼补齐',()=>{
  const opening=buildOpening(data,presetChoices(0))
  const slot=copy(openingMessage(opening,'雪谷')).variables[0]
  const source=data.hanLore.layers.nsfw
  assert.deepEqual(slot.stat_data.人物.韩映雪.私密档案,source)
  assert.ok(!JSON.stringify([opening.prompt,slot.remake_meta]).includes(source.oral))
  assert.ok(!Object.values(buildOpening(data,presetChoices(1)).save.人物).some(p=>p.私密档案))
  delete slot.stat_data.人物.韩映雪.私密档案
  const s=make({previousStat:slot.stat_data})
  assert.ok(plan(s,[han]).accepted)
  s.buildSettlementUserMessage('韩映雪停步。')
  assert.ok(review(s).accepted)
  assert.deepEqual(s.getCommitCandidate().finalSave.人物.韩映雪.私密档案,source)
  assert.ok(!Object.hasOwn(slot.stat_data.人物.韩映雪,'私密档案'))
})

test('私密档案随实际登场入档，取消、恢复旧草稿、重逢、局部补缺和跨楼改写互不污染',()=>{
  const id='npc_fj_04_003', source=data.npcCatalog.find(c=>c.id===id).layers.nsfw
  const s=make()
  prepare(s,{id})
  assert.ok(plan(s,[han,id]).accepted)
  const draft=copy(s.exportRecoveryDraft())
  assert.equal(draft.stagedSave.人物.墨诗行,undefined)
  s.buildSettlementUserMessage('只听说墨诗行在闭关。')
  assert.ok(review(s,[{id,quote:''}]).accepted)
  assert.equal(s.getCommitCandidate().finalSave.人物.墨诗行,undefined)

  delete draft.debuts[0].人物.私密档案
  delete draft.stagedSave.人物.韩映雪.私密档案
  const retry=make({restoredDraft:draft})
  const quote='墨诗行推门而入'
  const message=retry.buildSettlementUserMessage(quote+'。')
  assert.ok(review(retry,[{id,quote}]).accepted)
  const pkg=retry.getCommitCandidate(), old=copy(pkg.finalSave)
  assert.deepEqual(old.人物.墨诗行.私密档案,source)
  assert.deepEqual(old.人物.韩映雪.私密档案,data.hanLore.layers.nsfw)
  assert.ok(!JSON.stringify([message,pkg.panels,pkg.memoryDelta]).includes(source.oral))
  old.人物.韩映雪.私密档案={oral:'',responseStyle:null,virginityNote:{intact:'玩家修改'}}
  old.人物.韩映雪.体质.元阴=false
  old.人物.墨诗行.私密档案.oral='另一处修改'
  const next=make({previousStat:old})
  assert.equal(prepare(next,{id}).已登场,true)
  assert.ok(plan(next,[han,id]).accepted)
  const inputs=[next.buildPlanningUserMessage(),next.getGeminiBriefText(),next.buildSettlementUserMessage('两人见礼。')]
  assert.doesNotMatch(JSON.stringify(inputs),/玩家修改|另一处修改/)
  assert.ok(review(next).accepted)
  const saved=copy(next.getCommitCandidate().finalSave)
  const original=data.hanLore.layers.nsfw
  assert.deepEqual(saved.人物.韩映雪.私密档案,{...original,oral:'',responseStyle:null,
    virginityNote:{...original.virginityNote,intact:'玩家修改'}})
  assert.equal(saved.人物.韩映雪.体质.元阴,false)
  assert.equal(saved.人物.墨诗行.私密档案.oral,'另一处修改')
  assert.equal(old.人物.韩映雪.私密档案.virginityNote.lost,undefined)
  assert.deepEqual(pkg.finalSave.人物.韩映雪.私密档案,original)
  assert.deepEqual(pkg.finalSave.人物.墨诗行.私密档案,source)
  assert.deepEqual(make().exportRecoveryDraft().stagedSave.人物.韩映雪.私密档案,original)
})

test('正文仅按授权、场景和点名字段读取本档，元阴空值不套用已失分支',()=>{
  const save=make().exportRecoveryDraft().stagedSave
  const p=save.人物.韩映雪
  Object.assign(p.私密档案,{oral:'本档标记',virginityNote:{intact:'保有标记',lost:'已失标记'}})
  function ask({active=true,fields=['nsfw'],allow=true}={}) {
    const s=make({previousStat:copy(save),allowNsfw:allow})
    const out=s.execPlannerTool('submit_plan_handoff',{scene:{presentNpcIds:[han],nsfwActive:active},elapsedSeconds:0,
      refs:{characters:[{id:han,fields}]},beats:[{order:1,summary:'会面。'}],stopAt:'停步'})
    if (allow!==true) { assert.equal(out.accepted,false); return }
    assert.ok(out.accepted,out.error)
    const brief=s.getGeminiBriefText()
    assert.ok(!brief.includes(data.hanLore.layers.nsfw.oral))
    return brief
  }
  assert.match(ask(),/本档标记[\s\S]*保有标记/)
  assert.doesNotMatch(ask(),/已失标记/)
  p.体质.元阴=false
  const lost=ask()
  assert.match(lost,/本档标记[\s\S]*已失标记/)
  assert.doesNotMatch(lost,/保有标记/)
  for (const v of [null,undefined]) {
    p.体质.元阴=v
    assert.doesNotMatch(ask(),/保有标记|已失标记|当前元阴状态/)
  }
  ask({allow:false})
  ask({allow:'true'})
  assert.doesNotMatch(ask({active:false}),/本档标记/)
  assert.doesNotMatch(ask({fields:['appearance']}),/本档标记/)
  const age=p.寿元.年龄
  for(const invalid of [17,null,'20']){
    p.寿元.年龄=invalid
    assert.doesNotMatch(ask(),/本档标记/)
  }
  p.寿元.年龄=age
  p.私密档案.gate.nsfwOnly=false
  assert.doesNotMatch(ask(),/本档标记/)
  p.私密档案=null
  assert.doesNotMatch(ask(),/亲密体态档案/)
})

test('离线包逐一核对名单、蓝图、预设与定稿签名，韩映雪不再携带二次生成入参',()=>{
  const catalog=buildNpcCatalog()
  assert.deepEqual(copy(catalog),data.npcCatalog)
  const row=data.loreDomains.flatMap(d=>d.nodes).find(n=>n.id==='loc_fj_04_001').roster.find(r=>r.name==='韩映雪')
  assert.equal(row.npcId,han)
  assert.equal(row.mode,'preset')
  assert.ok(!row.tool && !row.args)
  const save={人物:{}}
  const registry=createNpcRegistry({catalog,save,seed:'test',outfit:()=>'',dead:()=>false})
  for (const e of catalog) {
    const r=registry.execute('prepare_character',{id:e.id},save)
    assert.equal(r.name,e.name)
    assert.equal(r.已登场,false)
    const d=registry.drafts.get(e.id)
    assert.equal(d.人物.姓名,e.name)
    const daily=dailyPlan(d.人物,e.role)
    assert.equal(Object.values(daily.万分比).reduce((a,b)=>a+b),10000,e.name)
    if (e.name==='白秋禾') assert.equal(daily.万分比.生产经营,0)
    if (e.name==='公输冶') {
      assert.equal(daily.生产方向[0],'炼器')
      assert.ok(daily.万分比.生产经营>0 && daily.万分比.其他事务>0)
    }
    assert.deepEqual(r.体质.效果,d.人物.体质.效果)
    if (e.mode==='preset') {
      assert.deepEqual(d.人物.技艺,e.preset.人物.技艺)
      const expected=copy(e.preset.人物.体质)
      const 表=体质词条(d.人物.修炼进度.大境界)
      for (const k of Object.keys(expected.效果??{})) expected.效果[k]=表.find(t=>t.字段===k).数值
      assert.deepEqual(d.人物.体质,expected)
    } else {
      assert.equal(Object.keys(d.人物.体质.效果??{}).length,['凡体','灵体','道体','仙体'].indexOf(r.体质.品阶))
    }
    for (const id of Object.keys({...d.功法库,...d.物品库}))
      assert.ok(id.startsWith(e.id+'/')||id.startsWith(e.name+'/'),id)
  }
  assert.deepEqual(copy(catalog),data.npcCatalog)
  assert.equal(registry.drafts.size,catalog.length)
  assert.equal(registry.drafts.get(han).物品库['韩映雪/武器一'].名称,'飞雪重剑')
  assert.deepEqual(save.人物,{})
})

test('别名和地点只给候选，不把听闻、取消登场或未授权补档写入分支',()=>{
  const s=make()
  for (const n of ['search_character','get_character','prepare_character']) assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===n))
  assert.ok(PLAN_D_SETTLEMENT_TOOLS.find(t=>t.function.name==='submit_settlement').function.parameters.properties.appearanceReviews)
  const found=s.execPlannerTool('search_character',{query:'白师姐',nodeId:'loc_fj_04_001'})
  assert.equal(found.result.items[0].id,bai)
  assert.equal(s.execPlannerTool('get_character',{id:bai}).result.已登场,false)
  assert.equal(s.execPlannerTool('prepare_character',{create:{姓名:'韩脉主',L:1}}).accepted,false)
  assert.equal(s.execPlannerTool('prepare_character',{create:{姓名:'沈青舟',L:1}}).accepted,false)
  assert.equal(plan(s,[bai]).accepted,false)
  assert.equal(prepare(s,{id:han}).已登场,true)
  assert.equal(prepare(s,{id:bai}).已登场,false)
  assert.ok(plan(s,[han],{profilesToGenerate:[{id:han,fields:['background','appearance']}]}).accepted)
  assert.deepEqual(s.exportRecoveryDraft().debuts,[])
  s.buildSettlementUserMessage('听人说起白师姐。'+block(han,'<background>伪造来历</background>')+block(bai,'<appearance>伪档</appearance>'))
  assert.ok(review(s).accepted)
  const pkg=s.getCommitCandidate()
  assert.equal(pkg.finalSave.人物.白秋禾,undefined)
  assert.ok(!JSON.stringify(pkg.finalSave).includes('伪造来历'))
  assert.deepEqual(pkg.extractedProfiles,[])
})

test('同楼两人，档案逆序，重试与跨楼重逢保留人物、装备、外貌，面板不公开私事',()=>{
  const s=make()
  const a=prepare(s,{create:{姓名:'陈掌柜',L:2}})
  const b=prepare(s,{create:{姓名:'温七',L:3}})
  assert.deepEqual(prepare(s,{create:{姓名:'温七',L:3}}),b)
  assert.ok(plan(s,[a.id,b.id],{here:[a.id]}).accepted)
  const brief=s.getGeminiBriefText()
  assert.ok(brief.includes(a.id) && brief.includes('<appearance>') && !brief.includes('<clothing>'))
  const raw='伙计迎了上来。'+block(b.id,'<appearance>左眉有疤</appearance>')+'伙计退到后院。'+
    '掌柜揭开帘子。'+block(a.id,'<appearance>眼角有痣</appearance><clothing>伪装束</clothing><personality>慎言</personality><background>旧年行医</background><境界>化神</境界>')
  const draft=copy(s.exportRecoveryDraft({rawProse:raw}))
  assert.equal(draft.cleanProse,'伙计迎了上来。<panel id="2"/>伙计退到后院。掌柜揭开帘子。<panel id="1"/>')
  const t=make({restoredDraft:draft})
  const msg=t.buildSettlementUserMessage(raw)
  assert.ok(msg.includes('眼角有痣') && !msg.includes('伪装束'))
  const reviews=[{id:b.id,quote:'伙计迎了上来',label:'伙计'},{id:a.id,quote:'掌柜揭开帘子',label:'掌柜'}]
  assert.equal(review(t,[reviews[0],reviews[0]]).accepted,false)
  assert.equal(review(t,[reviews[0],{...reviews[1],quote:'旧年行医'}]).accepted,false)
  assert.ok(review(t,reviews,{npcUpdates:[{name:'陈掌柜',affinityDelta:4}],
    presenceReviews:[{id:b.id,status:'离场',quote:'伙计退到后院'}]}).accepted)
  const pkg=copy(t.getCommitCandidate()), save=pkg.finalSave
  const p=save.人物.陈掌柜
  assert.equal(p.npc信息.外貌,'眼角有痣')
  assert.equal(p.npc信息.性格,'慎言')
  assert.equal(p.npc信息.着装,a.着装)
  assert.equal(p.npc信息.好感度,4)
  assert.equal(p.修炼进度.大境界,'筑基')
  assert.equal(p.生平.filter(x=>x==='旧年行医').length,1)
  assert.equal(save.人物.温七.npc信息.外貌,'左眉有疤')
  assert.equal(save.人物.温七.npc信息.离场.状态,'离场')
  assert.equal(save.人物.温七.npc信息.离场.安排.日常修炼占比,save.人物.温七.日常修炼占比)
  assert.deepEqual(save.presentNpcIds,[a.id])
  assert.deepEqual(pkg.panels['1'].data,{称呼:'掌柜',外貌:'眼角有痣',着装:a.着装})
  const el={}
  renderProseWithBattlePanels(el,pkg.cleanProse,'系统',1,pkg.panels)
  assert.ok(el.innerHTML.indexOf('左眉有疤') < el.innerHTML.indexOf('眼角有痣'))
  assert.doesNotMatch(el.innerHTML,/旧年行医|慎言|陈掌柜|character_profile|npc_new_/)
  p.资源池.气血损失=5
  const u=make({previousStat:save})
  const seen=prepare(u,{id:a.id})
  assert.equal(seen.已登场,true)
  assert.equal(seen.资源池.气血损失,5)
  assert.equal(seen.外貌,'眼角有痣')
  assert.ok(plan(u,[a.id,b.id]).accepted)
  assert.doesNotMatch(u.getGeminiBriefText(),/character_profile/)
  const restored=u.exportRecoveryDraft().stagedSave
  for(const id of p.持有.功法) assert.deepEqual(restored.功法库[id],save.功法库[id])
  for(const item of Object.values(p.持有.装备)) assert.ok(restored.物品库[item.物品ID])
  assert.equal(make().execPlannerTool('get_character',{id:a.id}).accepted,false)
})

test('核验可丢弃无依据的背景，旧档修改须有本楼原文，不能把玩家改成 NPC',()=>{
  const s=make()
  const {id}=prepare(s,{create:{姓名:'许道人',L:1}})
  assert.ok(plan(s,[id]).accepted)
  s.buildSettlementUserMessage('许道人挽起袖子。'+block(id,'<appearance>长眉</appearance><background>曾任宗主</background>'))
  assert.ok(review(s,[{id,quote:'许道人挽起袖子',discard:['background']}]).accepted)
  const pkg=s.getCommitCandidate()
  assert.ok(!pkg.finalSave.人物.许道人.生平.includes('曾任宗主'))
  const t=make({previousStat:copy(pkg.finalSave)})
  assert.ok(plan(t,[id]).accepted)
  t.buildSettlementUserMessage('许道人剃去了眉毛。')
  const update={name:'许道人',fields:{外貌:'眉毛剃净'}}
  assert.equal(review(t,[],{npcUpdates:[update]}).accepted,false)
  assert.equal(review(t,[],{npcUpdates:[{name:'沈青舟',affinityDelta:8}]}).accepted,false)
  assert.ok(review(t,[],{npcUpdates:[{...update,quote:'许道人剃去了眉毛'}]}).accepted)
  assert.equal(t.getCommitCandidate().finalSave.人物.许道人.npc信息.外貌,'眉毛剃净')
  assert.equal(pkg.panels['1'].data.外貌,'长眉')
})

test('档案残缺或重复时隐藏原文，DS 只可补录正文出现过的许可字段',()=>{
  const s=make()
  const {id}=prepare(s,{create:{姓名:'裴七',L:1}})
  assert.ok(plan(s,[id]).accepted)
  const req=[{id,fields:['appearance']}]
  const tag=block(id,'<appearance>不可信</appearance>')
  assert.deepEqual(parseInlineProfiles(tag+tag,req).profiles,[])
  assert.equal(parseInlineProfiles('正文<character_profile id="abc"',req).cleanProse,'正文')
  const raw='裴七走入屋，左颊有一粒小痣。<character_profile id="'+id+'"><appearance>截断了'
  assert.doesNotMatch(s.buildSettlementUserMessage(raw),/截断了/)
  const evidence={id,quote:'裴七走入屋'}
  assert.equal(review(s,[{...evidence,fields:{appearance:'面白无须'}}]).accepted,false)
  assert.equal(review(s,[{...evidence,fields:{clothing:'裴七走入屋'}}]).accepted,false)
  assert.ok(review(s,[{...evidence,fields:{appearance:'左颊有一粒小痣'}}]).accepted)
  assert.equal(s.getCommitCandidate().finalSave.人物.裴七.npc信息.外貌,'左颊有一粒小痣')
})

test('初见只在大纲出现，核验撤回时不留面板、在场 ID、物品或功法',()=>{
  const s=make()
  prepare(s,{id:bai})
  assert.ok(plan(s,[bai]).accepted)
  s.buildSettlementUserMessage('有人提起白秋禾。')
  assert.ok(review(s,[{id:bai,quote:''}]).accepted)
  const pkg=s.getCommitCandidate()
  assert.equal(pkg.panels['1'],undefined)
  assert.deepEqual(pkg.finalSave.presentNpcIds,[])
  assert.equal(pkg.finalSave.人物.白秋禾,undefined)
  assert.ok(!Object.keys({...pkg.finalSave.物品库,...pkg.finalSave.功法库}).some(id=>id.startsWith('白秋禾/')))
})

test('初见即可参与判定，失败试算无残留，已发生的成长不可用预设重置或省略人物',()=>{
  const s=make()
  prepare(s,{id:bai})
  const args={step:1,actorName:'白秋禾',scene:'破解阵法',realm:'炼气',stage:'前期',difficulty:'寻常'}
  assert.equal(s.execPlannerTool('noncombat_check',{...args,step:2}).accepted,false)
  assert.equal(s.exportRecoveryDraft().stagedSave.人物.白秋禾,undefined)
  assert.ok(s.execPlannerTool('noncombat_check',args).accepted)
  const after=s.exportRecoveryDraft().stagedSave.人物.白秋禾
  assert.equal(plan(s,[],{panelId:'1'}).accepted,false)
  assert.ok(plan(s,[bai],{panelId:'1'}).accepted)
  const brief=s.getGeminiBriefText()
  assert.ok(brief.includes('<panel id="2"/>'))
  assert.doesNotMatch(brief,/character_profile|性格底色/)
  s.buildSettlementUserMessage('白秋禾快步上前。<panel id="2"/>她破了阵。<panel id="1"/>')
  assert.equal(review(s,[{id:bai,quote:''}]).accepted,false)
  assert.equal(review(s,[{id:bai,quote:'白秋禾快步上前'}],{npcUpdates:[{name:'白秋禾',fields:{外貌:'伪造'}}]}).accepted,false)
  assert.ok(review(s,[{id:bai,quote:'白秋禾快步上前'}]).accepted)
  const save=s.getCommitCandidate().finalSave
  assert.deepEqual(save.人物.白秋禾.技艺,after.技艺)
  assert.deepEqual(save.人物.白秋禾.技艺余量,after.技艺余量)
  assert.equal(save.人物.白秋禾.npc信息.外貌,after.npc信息.外貌)
})

test('初见交易双边只记一次，重试保留已结算金额。正文与成交冲突时整轮暂停',()=>{
  const s=make()
  prepare(s,{id:bai})
  const p=data.npcCatalog.find(e=>e.id===bai).preset.人物
  const args={step:1,npcName:'白秋禾',reason:'交还欠款',currency:-1}
  const first=s.execPlannerTool('change_assets',args)
  assert.ok(first.accepted,first.error)
  assert.deepEqual(s.execPlannerTool('change_assets',args),first)
  assert.ok(plan(s,[bai],{panelId:'1'}).accepted)
  const draft=copy(s.exportRecoveryDraft({rawProse:'白秋禾接过灵石。'}))
  s.buildSettlementUserMessage('无人前来。')
  assert.equal(s.execSettlementTool('submit_settlement',{verdict:'HARD_CONFLICT',conflicts:['无人前来']}).action,'PAUSE_HARD_CONFLICT')
  assert.equal(s.getCommitCandidate().finalSave,undefined)
  const t=make({restoredDraft:draft})
  t.buildSettlementUserMessage(draft.rawProse)
  assert.ok(review(t,[{id:bai,quote:'白秋禾接过灵石'}]).accepted)
  assert.equal(t.getCommitCandidate().finalSave.人物.白秋禾.持有.灵石,p.持有.灵石+1)
})

const passer='柜台后的小药童穿着青布衫，左眉有一道浅疤。他是药铺学徒，去年才来店里。'
const question='我叫住他，问一声掌柜在哪儿。'
const follow={
  create:{姓名:'小药童',L:0},
  fromPrevious:{quote:passer,interaction:'我叫住他',appearance:'左眉有一道浅疤',clothing:'青布衫',
    identity:'药铺学徒',background:'去年才来店里'}
}

function previousReply() {
  const first=make({playerInput:'我走进药铺。'})
  assert.ok(plan(first,[]).accepted)
  first.buildSettlementUserMessage(passer+block('invented','<appearance>不该建档</appearance>'))
  assert.ok(review(first).accepted)
  const pkg=first.getCommitCandidate()
  assert.equal(pkg.cleanProse,passer)
  assert.doesNotMatch(JSON.stringify([pkg.finalSave,pkg.memoryDelta,pkg.panels]),/小药童|浅疤|不该建档/)
  const msg={mes:pkg.cleanProse,swipe_id:1,variables:[null,{stat_data:pkg.finalSave,
    remake_meta:{swipe:1,textHash:pkg.textHash,commitVersion:pkg.commitVersion}}]}
  return {previousProse:previousCommittedProse(msg),previousStat:pkg.finalSave,baseCommitVersion:pkg.commitVersion}
}

test('正文临时路人只保留在已选原文，玩家离开不会补档、建记忆或把上轮带到再下一轮',()=>{
  const base=previousReply()
  const s=make({...base,playerInput:'我直接离开药铺。'})
  assert.ok(s.buildPlanningUserMessage().includes(passer))
  assert.equal(s.execPlannerTool('search_character',{query:'小药童'}).result.total,0)
  assert.equal(s.execPlannerTool('prepare_character',follow).accepted,false)
  assert.ok(plan(s,[]).accepted)
  assert.doesNotMatch(s.getGeminiBriefText(),/小药童/)
  const rawProse='你推门走到了街上。'
  assert.ok(!JSON.stringify(s.exportRecoveryDraft({rawProse})).includes(passer))
  s.buildSettlementUserMessage(rawProse)
  assert.ok(review(s).accepted)
  const pkg=s.getCommitCandidate()
  assert.deepEqual(pkg.finalSave.人物,base.previousStat.人物)
  assert.deepEqual(pkg.finalSave.物品库,base.previousStat.物品库)
  assert.deepEqual(pkg.finalSave.功法库,base.previousStat.功法库)
  assert.deepEqual(pkg.memoryDelta.newEvents,[])
  const next=make({previousProse:pkg.cleanProse,previousStat:pkg.finalSave,playerInput:question})
  assert.doesNotMatch(next.buildPlanningUserMessage(),/小药童/)
  assert.equal(next.execPlannerTool('prepare_character',follow).accepted,false)
})

test('次轮指代补档沿用原文，重试时不重抽，当前正文确认后才可在后续楼层查到',()=>{
  const base=previousReply(), s=make({...base,playerInput:question})
  const who=prepare(s,follow)
  assert.equal(who.外貌,follow.fromPrevious.appearance)
  assert.equal(who.着装,'青布衫')
  assert.deepEqual(who.身份,['药铺学徒'])
  assert.deepEqual(who.生平,['去年才来店里'])
  assert.equal(s.exportRecoveryDraft().stagedSave.人物.小药童,undefined)
  assert.deepEqual(prepare(s,follow),who)
  assert.ok(plan(s,[who.id]).accepted)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/上轮已在场/)
  assert.match(brief,/左眉有一道浅疤/)
  assert.match(brief,/药铺学徒/)
  assert.doesNotMatch(brief,/<appearance>|<clothing>|<background>/)
  const rawProse='小药童回过头，向后院一指。'+block(who.id,'<appearance>眉间无疤</appearance><personality>少言</personality>')
  const draft=copy(s.exportRecoveryDraft({rawProse}))
  const t=make({restoredDraft:draft})
  t.buildSettlementUserMessage(rawProse)
  assert.equal(review(t,[{id:who.id,quote:passer}]).accepted,false)
  assert.ok(review(t,[{id:who.id,quote:'小药童回过头'}]).accepted)
  const pkg=t.getCommitCandidate(),p=pkg.finalSave.人物.小药童
  assert.equal(p.人物ID,who.id)
  assert.equal(p.npc信息.外貌,who.外貌)
  assert.equal(p.npc信息.性格,'少言')
  assert.deepEqual(p.属性,who.属性)
  assert.equal(base.previousStat.人物.小药童,undefined)
  const el={}
  renderProseWithBattlePanels(el,pkg.cleanProse,'系统',2,pkg.panels)
  assert.match(el.innerHTML,/结识 · 小药童/)
  assert.doesNotMatch(el.innerHTML,/初见|去年才来店里/)
  const next=make({previousStat:copy(pkg.finalSave)})
  assert.equal(next.execPlannerTool('search_character',{query:'小药童'}).result.items[0].id,who.id)
  assert.equal(prepare(next,{id:who.id}).着装,'青布衫')
  assert.equal(next.execPlannerTool('prepare_character',follow).accepted,false)
  assert.ok(plan(next,[who.id]).accepted)
  assert.match(next.getGeminiBriefText(),/实时着装：青布衫/)
})

test('上轮接续只读已提交的当前候选，拒绝草稿、改文、串档、隐藏标签和伪造字段',()=>{
  const alt='另一位店主招手。'
  const mes=passer+'<panel id="55"/>'+block('other','<appearance>隐藏的金印</appearance>')
  const msg={mes,swipe_id:1,swipes:[alt,mes],variables:[alt,mes].map((text,swipe)=>({
    remake_meta:{commitVersion:'v'+swipe,swipe,textHash:hashText(text)}
  }))}
  for(const diff of [{is_user:true},{is_system:true},{mes:alt},{swipe_id:0},{variables:[]}])
    assert.equal(previousCommittedProse({...msg,...diff}),'')
  const s=make({previousProse:previousCommittedProse(msg),playerInput:question})
  assert.doesNotMatch(s.buildPlanningUserMessage(),/另一位店主|隐藏的金印|panel id="55"/)
  for(const bad of [{quote:alt},{appearance:'隐藏的金印'},{appearance:'左眉没有伤疤'},{L:5},{interaction:'向他买药'}])
    assert.equal(s.execPlannerTool('prepare_character',{...follow,fromPrevious:{...follow.fromPrevious,...bad}}).accepted,false)
  assert.equal(s.execPlannerTool('prepare_character',{...follow,create:{...follow.create,生平:['身经百战']}}).accepted,false)
  assert.equal(s.execPlannerTool('search_character',{query:'小药童'}).result.total,0)
  const who=prepare(s,follow)
  assert.ok(plan(s,[who.id]).accepted)
  s.buildSettlementUserMessage('你转身离开，没人应声。')
  assert.ok(review(s,[{id:who.id,quote:''}]).accepted)
  assert.equal(s.getCommitCandidate().finalSave.人物.小药童,undefined)
})

test('雪地值夜跨 128 个种子，年貌和实装相容，求证失败不写档',()=>{
  for(let seed=0;seed<128;seed++){
    const save={人物:{}},reg=createNpcRegistry({save,seed,outfit:()=>'',dead:()=>false})
    const a=reg.execute('prepare_character',{create:{姓名:'老更夫',L:0,生平:['山脚更夫','独行'],...(seed%2?{形象:{场景:'雪地值夜'}}:{})}},save)
    const d=reg.drafts.get(a.id),bar=d.人物.战斗配装.装备栏
    assert.ok(a.实际年龄>=60 && a.实际年龄===a.外观年龄 && bar.足部)
    if(seed%2)assert.ok(bar.外套)
    for(const ref of Object.values(bar)) assert.doesNotMatch(d.物品库[d.人物.持有.装备[ref].物品ID].名称,/高跟|长裙|露肩|舞鞋/)
    assert.deepEqual(save.人物,{})
  }
})
test('规划、简报、档案核验与下一楼沿用本人年貌及衣装，重复补录幂等',()=>{
  const s=make()
  assert.equal(s.execPlannerTool('prepare_character',{create:{姓名:'老更夫',L:0,形象:{年龄:80}}}).accepted,false)
  const a=prepare(s,{create:{姓名:'老更夫',L:0,形象:{场景:'雪地值夜',衣着表达:'男款'}}})
  const {id}=a
  assert.ok(plan(s,[id]).accepted)
  const brief=s.getGeminiBriefText()
  assert.ok(brief.includes('外观约'+a.外观年龄+'岁') && brief.includes(a.着装))
  assert.match(brief,/衣饰细节：外套/)
  s.buildSettlementUserMessage('老更夫走来。'+block(id,'<appearance>少年模样</appearance><personality>沉默</personality>'))
  assert.equal(review(s,[{id,quote:'老更夫走来'}]).accepted,false)
  assert.ok(review(s,[{id,quote:'老更夫走来',discard:['appearance'],fields:{personality:'沉默'}}]).accepted)
  const t=make({previousStat:copy(s.getCommitCandidate().finalSave)})
  const b=prepare(t,{id})
  assert.equal(b.外观年龄,a.外观年龄)
  assert.equal(b.着装,a.着装)
})
test('化形童颜、乔装和无外形线索均保留，寿龄另算',()=>{
  const s=make()
  const p=prepare(s,{create:{姓名:'太清',种族:'妖族',原身:'仙鹤',L:5.4,形象:{年貌:'鹤发童颜'}}})
  assert.ok(p.实际年龄>p.外观年龄)
  assert.equal(p.外貌,'鹤发童颜')
  const a=prepare(s,{create:{姓名:'老班主',L:0,元阳:true,生平:['男扮女装','舞姬'],形象:{年貌:'老年',衣着表达:'女款',特殊缘由:'登台唱戏'}}})
  assert.ok(a.实际年龄>=60)
  assert.ok(prepare(s,{create:{姓名:'路人',L:0}}).着装)
})
