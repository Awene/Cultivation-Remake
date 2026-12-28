import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createPlanDTurnSession, PLAN_D_SETTLEMENT_TOOLS } from './cultivation-remake/src/slice-session.mjs'
import { renderProseWithBattlePanels } from './cultivation-remake/src/host-tt.mjs'
import { bodyDetail, bodyPanel, foundationRecord } from './cultivation-remake/ui/opening/foundation.mjs'
import { currentPublic } from './cultivation-remake/lib/npc/registry.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const session=opts=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const reload=x=>JSON.parse(JSON.stringify(x))
const hero='沈青舟',han='npc_fj_04_002',enemy='npc_enemy_li'
const name='generate_physique'
const args={step:1,体质:{品阶:'道体',名称:'玉髓道体',关键词:['修炼速度','遁速']}}
function act(s,tool,params) {
  const r=s.execPlannerTool(tool,params)
  assert.ok(r.accepted,r.error)
  return r
}
function plan(s,ids=[han,enemy],panels=[''],seconds=0) {
  act(s,'submit_plan_handoff',{scene:{presentNpcIds:ids},elapsedSeconds:seconds,stopAt:'停步',
    refs:{characters:ids.map(id=>({id,fields:['appearance']}))},
    beats:panels.map((panelId,i)=>({order:i+1,summary:'第'+(i+1)+'段',panelId}))})
  return s.getGeminiBriefText()
}
function commit(s,story,extra={}) {
  s.buildSettlementUserMessage(story)
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK',...extra})
  assert.ok(r.accepted,JSON.stringify(r))
  return reload(s.getCommitCandidate())
}

test('玩家机缘在对应节拍生效，既有五维、点数、元阴元阳不变，回执重试与跨楼恢复不重抽',()=>{
  const previousStat=state(session()),p=previousStat.人物[hero]
  p.体质.元阳=false
  p.待分配=2
  p.突破记录={元婴:{五维点数:5,已分配:{气感:2,根骨:1}}}
  const before=structuredClone(p)
  const s=session({previousStat})
  assert.match(s.buildPlanningUserMessage(),/荒古圣体/)
  const first=act(s,name,args)
  const r=first.result.体质变更
  assert.equal(first.result.elapsedSeconds,0)
  assert.equal(r.原体质.名称,'荒古圣体')
  assert.deepEqual(r.原体质.效果,{受伤倍率:'-5.52%'})
  assert.equal(r.新体质.名称,'玉髓道体')
  assert.deepEqual(r.新体质.效果,{修炼速度:'+6.37%',遁速:'+9.79%'})
  assert.deepEqual(Object.keys(r.新体质.效果),['修炼速度','遁速'])
  assert.deepEqual(act(s,name,args),first)
  assert.equal(s.execPlannerTool(name,{...args,step:2}).accepted,false)
  const expected={...before,体质:{...r.新体质,元阴:null,元阳:false}}
  assert.deepEqual(state(s).人物[hero],expected)
  assert.deepEqual(p,before)
  assert.equal(s.execPlannerTool('submit_plan_handoff',{scene:{},elapsedSeconds:0,stopAt:'停',beats:[{order:1,summary:'停步'}]}).accepted,false)
  const brief=plan(s,undefined,['',first.panelId],37)
  assert.ok(brief.indexOf('玉髓道体')>brief.indexOf('第2段'))
  assert.match(brief,/玉髓道体，修炼速度提高，遁速提高/)
  assert.match(brief,/体质变化后，单独一行 <panel id="1"\/>/)
  assert.doesNotMatch(brief,/元阴|元阳|6\.37%/)
  assert.equal(s.execPlannerTool(name,args).accepted,false)
  const story='一缕白气没入经脉。你已修成玉髓道体。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:story}))})
  assert.match(restored.buildSettlementUserMessage(story),/玉髓道体/)
  assert.ok(!PLAN_D_SETTLEMENT_TOOLS.some(t=>t.function.name===name))
  assert.equal(restored.execSettlementTool('submit_settlement',{verdict:'OK',体质:args.体质}).accepted,false)
  const pkg=commit(restored,story)
  assert.equal(pkg.panels['1'].data.标题,'体质变更')
  assert.match(pkg.panels['1'].data.变化.join(''),/荒古圣体 → 玉髓道体.*修炼速度/)
  const el={}
  renderProseWithBattlePanels(el,story,'',1,pkg.panels)
  assert.match(el.innerHTML,/体质变更.*荒古圣体.*玉髓道体.*修炼速度/)
  assert.deepEqual(pkg.finalSave.人物[hero].体质,expected.体质)
  const t=session({previousStat:pkg.finalSave})
  assert.deepEqual(state(t).人物[hero].体质,expected.体质)
  assert.match(t.buildPlanningUserMessage(),/玉髓道体/)
  const lost=act(t,name,{step:1,体质:{品阶:'凡体'}})
  assert.deepEqual(lost.result.体质变更.新体质,{品阶:'凡体',名称:'凡骨'})
  assert.equal(state(t).人物[hero].体质.效果,undefined)
  assert.equal(state(t).人物[hero].体质.元阳,false)
  assert.equal(pkg.finalSave.人物[hero].体质.名称,'玉髓道体')
})

test('同楼先打坐、后改体质、再打坐，只有后半段读到新加成，面板顺序不可倒置',()=>{
  const s=session()
  const sit=step=>act(s,'meditate',{step,duration:{value:1,unit:'日'}})
  const first=sit(1),change=act(s,name,{...args,step:2}),last=sit(3)
  assert.ok(Math.abs(last.result.变化.修为/first.result.变化.修为-1.0637)<1e-8)
  assert.throws(()=>plan(s,undefined,['2','1','3']))
  const brief=plan(s,undefined,[first.panelId,change.panelId,last.panelId])
  assert.match(brief,/第1段[\s\S]*第2段[\s\S]*玉髓道体[\s\S]*第3段/)
})

test('全新人物建档一次生成，初见核验、重逢和查档保持结果，未实际登场的草稿丢弃',()=>{
  const s=session(),n='徐遥'
  const create={姓名:n,L:2,体质:{品阶:'仙体',名称:'清霄仙体',关键词:['减伤','命中']}}
  const first=act(s,'prepare_character',{create}).result
  const spare=act(s,'prepare_character',{create:{姓名:'秦黎',L:2}}).result
  assert.ok(spare.体质.品阶)
  assert.equal(Object.keys(first.体质.效果).length,3)
  assert.equal(first.体质.效果.命中,'+1')
  assert.equal(first.体质.效果.受伤倍率,'-4.71%')
  assert.equal(first.体质.元阴,undefined)
  assert.deepEqual(act(s,'prepare_character',{id:first.id}).result.体质,first.体质)
  assert.equal(state(s).人物[n],undefined)
  assert.doesNotMatch(plan(s,[han,enemy,first.id]),/清霄仙体|秦黎/)
  const story='徐遥走到近前。<character_profile id="'+first.id+'"><appearance>黑发及肩</appearance><personality>沉静</personality><background>曾学医</background></character_profile>'
  const {finalSave}=commit(s,story,{appearanceReviews:[{id:first.id,quote:'徐遥走到近前',label:n}]})
  assert.equal(finalSave.人物.秦黎,undefined)
  assert.deepEqual(finalSave.人物[n].体质.效果,first.体质.效果)
  const t=session({previousStat:finalSave})
  assert.deepEqual(act(t,'get_character',{id:first.id}).result.体质,first.体质)
  assert.deepEqual(act(t,'prepare_character',{id:first.id}).result.体质,first.体质)
})

test('定稿人物初见读取原值，变更前后及下一楼所见按实际时点区分，保留原始人物书',()=>{
  const s=session(),n='韩映雪'
  const original=act(s,'prepare_character',{id:han}).result.体质
  assert.equal(original.名称,'先天剑体')
  const r=act(s,name,{...args,npcName:n})
  const first=plan(s,undefined,['',r.panelId])
  assert.match(first,/先天剑体[\s\S]*第1段[\s\S]*第2段[\s\S]*玉髓道体/)
  const {finalSave}=commit(s,'韩映雪迈出灵泉，修成玉髓道体。<panel id="1"/>')
  const t=session({previousStat:finalSave})
  assert.deepEqual(act(t,'get_character',{id:han}).result.体质,r.result.体质变更.新体质)
  const next=plan(t)
  assert.match(next,/玉髓道体/)
  assert.doesNotMatch(next,/先天剑体/)
  for (const entry of data.npcCatalog.filter(n=>n.preset)) {
    const original=entry.layers.public
    const view=currentPublic(entry,{体质:args.体质})
    const old=entry.preset.人物.体质.名称
    for(const k of ['identity','appearance','appearanceDetails','stylePreference'])
      assert.ok(!view[k]?.includes(old),entry.name+' '+k)
    assert.deepEqual(currentPublic(entry,entry.preset.人物),original)
  }
  assert.match(data.hanLore.layers.public.identity,/先天剑体/)
})

test('无效参数、伪造效果、离场、死亡、开战草案和战斗中均不改变人物，也不消耗行动序号',()=>{
  const s=session()
  const before=state(s)
  for(const extra of [{step:2},{npcName:'陌生人'},{npcName:hero},{体质:{品阶:'仙体',效果:{伤害:'+999%'}}},
    {体质:{品阶:'灵体',关键词:['锁血']}},{体质:{品阶:'凡体',关键词:['命中']}},{体质:{品阶:'灵体',名称:'<panel>'}}])
    assert.equal(s.execPlannerTool(name,{...args,...extra}).accepted,false)
  assert.equal(s.execPlannerTool('prepare_character',{create:{姓名:'徐遥',L:2,体质:{品阶:'仙体',元阴:true}}}).accepted,false)
  assert.deepEqual(state(s),before)
  act(s,name,args)
  for(const mode of ['离场','死亡']){
    const previousStat=structuredClone(before)
    if (mode==='离场') previousStat.presentNpcIds=[]
    else previousStat.人物.韩映雪.资源池.气血损失=99999999
    const t=session({previousStat})
    assert.equal(t.execPlannerTool(name,{...args,npcName:'韩映雪'}).accepted,false)
    act(t,name,args)
  }
  const t=session()
  act(t,'create_battle',{battleType:'切磋',participants:[{id:'player',team:1},{id:enemy,team:2}]})
  assert.equal(t.execPlannerTool(name,args).accepted,false)
  assert.equal(t.execPlannerTool('advance_battle',{rounds:1}).roundsSettled,1)
  assert.ok(state(t).战况)
  assert.equal(t.execPlannerTool(name,args).accepted,false)
})

test('开局切换大境界后，图录、词条提示、封存数值和自创体质一致，先天点数保持原样',()=>{
  const s={race:'人族',body:{品阶:'仙体',名称:'并蒂仙体',关键词:['双修分配比例','双修速度','增伤']},
    bodyText:'',bodySeed:17,points:null,L:1,roots:['金','水'],mutation:''}
  const initial=foundationRecord(s)
  const esc=x=>x
  for(const [L,伤害] of [[1,'+4.95%'],[2.4,'+5.4%'],[4,'+6.28%'],[8,'+7.96%'],[1,'+4.95%']]){
    s.L=L
    const record=foundationRecord(s)
    assert.deepEqual(record.先天属性,initial.先天属性)
    assert.equal(record.体质.效果.伤害,伤害)
    assert.ok(bodyPanel(s,esc,esc).includes('title="伤害 '+伤害+'"'))
    let html
    bodyDetail(s,{esc,open:(_,text)=>{html=text}})
    assert.ok(html.includes('伤害<b>'+伤害+'</b>'))
  }
  s.body.关键词=['增伤','双修速度']
  s.bodyText='听见草木低语'
  s.L=4
  const x=foundationRecord(s).体质
  assert.equal(x.叙述效果,s.bodyText)
  assert.deepEqual(x.效果,{伤害:'+6.28%',双修速度:'+6.37%'})
  assert.equal(initial.体质.效果.伤害,'+4.95%')
})

test('同楼更换体质再散功，两个面板各用对应时刻，跨楼按炼气强度继续结算',()=>{
  const s=session()
  const a=act(s,name,args)
  const b=act(s,'disperse_cultivation',{step:2,toName:hero})
  assert.deepEqual(b.result.重修.体质变化.修炼速度,['+6.37%','+5.05%'])
  assert.equal(a.result.体质变更.新体质.效果.修炼速度,'+6.37%')
  assert.equal(state(s).人物[hero].体质.效果.修炼速度,'+5.05%')
  plan(s,undefined,[a.panelId,b.panelId])
  const prose='玉髓道体初成。<panel id="1"/>散去修为，重回炼气前期。<panel id="2"/>'
  const pkg=commit(s,prose)
  assert.match(pkg.panels['1'].data.变化.join(''),/修炼速度\+6\.37%/)
  assert.match(pkg.panels['2'].data.变化.join(''),/修炼速度 \+6\.37% → \+5\.05%/)
  const next=session({previousStat:pkg.finalSave})
  assert.deepEqual(state(next).人物[hero].体质.效果,{修炼速度:'+5.05%',遁速:'+7.82%'})
  assert.match(next.buildPlanningUserMessage(),/玉髓道体.*修炼速度\+5\.05%/)
})
