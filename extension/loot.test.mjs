import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'
import {最近展示} from './cultivation-remake/lib/inventory/panels.mjs'
import {战后遗留,搜刮遗留} from './cultivation-remake/lib/inventory/loot.mjs'
import {搜刮意向,更新搜刮意向,遗留卡} from './cultivation-remake/lib/inventory/loot-panel.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const make=opts=>createPlanDTurnSession(data,opts)
const copy=x=>JSON.parse(JSON.stringify(x))
const state=s=>s.exportRecoveryDraft().stagedSave
const han='npc_fj_04_002',li='npc_enemy_li'
const skip=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
const get=(s,step=1)=>s.execPlannerTool('collect_loot',{step})
const msg=c=>({variables:[{remake_meta:{panels:c.panels,commitVersion:c.commitVersion}}]})
const next=(c,playerInput,panels=最近展示([msg(c)]))=>make({previousStat:c.finalSave,playerInput,recentPanels:panels,floor:3})
function commit(s,recover=false) {
  const ok=s.execPlannerTool('submit_plan_handoff',{scene:{presentNpcIds:[]},elapsedSeconds:0,
    refs:{characters:[]},beats:[{order:1,summary:'战场。',panelId:'1'}],stopAt:'雪停'})
  assert.ok(ok.accepted,ok.error)
  const rawProse='风雪消散。<panel id="1"/>'
  if (recover) s=make({restoredDraft:copy(s.exportRecoveryDraft({rawProse}))})
  s.buildSettlementUserMessage(rawProse)
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(r.accepted,r.error)
  return copy(s.getCommitCandidate())
}
function start(ids) {
  const s=make()
  assert.ok(s.execPlannerTool('create_battle',{battleType:'死斗',participants:ids.map((id,i)=>({id,team:i+1}))}).accepted)
  const r=s.execPlannerTool('advance_battle',{orders:ids.map(skip)})
  assert.equal(r.ended,false)
  const save=state(s)
  save.presentNpcIds=ids.slice(1)
  return save
}
function fall(previousStat,name,ids) {
  previousStat.战况.环境伤害=[{名称:'落雷',大境界:'大乘',目标:[name]}]
  const s=make({previousStat})
  const report=s.execPlannerTool('advance_battle',{orders:ids.map(skip)})
  assert.equal(report.elapsedSeconds,1,report.error)
  return s
}

test('不同楼层阵亡，只有终局战报附一份完整遗留清单，草稿恢复和重绘不能入包',()=>{
  const ids=['player',li,han]
  const first=fall(start(ids),'厉无常',ids)
  assert.equal(first.getStats().panelsById[1].loot,undefined)
  const end=fall(copy(commit(first).finalSave),'韩映雪',['player',han])
  const before=state(end).人物.沈青舟.持有
  const c=commit(end,true),panel=c.panels[1]
  assert.deepEqual(panel.loot.条目.filter(row=>row.类别==='尸体').map(x=>x.原主),['厉无常','韩映雪'])
  assert.equal(c.finalSave.展示已取,undefined)
  assert.deepEqual(c.finalSave.人物.沈青舟.持有.物品,copy(before.物品))
  const el={}
  renderProseWithBattlePanels(el,'<panel id="1"/><panel id="1"/>','',1,c.panels)
  assert.equal(el.innerHTML.match(/战场遗留/g)?.length,1)
  assert.ok(el.innerHTML.indexOf('战场遗留')>el.innerHTML.indexOf('remake-battle-panel'))
  assert.ok(el.innerHTML.includes('厉无常的尸体')&&el.innerHTML.includes('韩映雪的尸体'))
  assert.deepEqual(最近展示([msg(c)]),[panel.loot])
  const picks=panel.loot.条目.flatMap((x,i)=>x.类别==='尸体'?[[i+1,1]]:[])
  const t=next(c,搜刮意向(panel.loot,picks))
  assert.ok(get(t).accepted)
  assert.equal(Object.keys(state(t).展示已取).length,2)
})

const ids=['player',li]
const before=start(ids)
const shield='厉无常/武器一', pill='厉无常/随身1'
before.人物.厉无常.持有.装备[shield].完整度=43
before.人物.厉无常.持有.物品[pill]=4
const c=commit(fall(before,'厉无常',ids))
const loot=c.panels[1].loot
const index=key=>1+loot.条目.findIndex(x=>x.类别===key||x.id===key)
const picks=[[index('尸体'),1],[index('灵石'),100],[index(shield),1],[index(pill),2]]
const text=搜刮意向(loot,picks)

test('按玩家选择原样转移装备，取部分灵石和消耗品。尸体按素材入库一次，可用既有素材加工工具',()=>{
  const def=PLAN_D_PLANNER_TOOLS.find(t=>t.function.name==='collect_loot')
  assert.deepEqual(Object.keys(def.function.parameters.properties),['step'])
  const t=next(c,text), before=state(t), a=get(t)
  assert.ok(a.accepted,a.error)
  assert.deepEqual(get(t),a)
  assert.equal(get(t,2).accepted,false)
  assert.equal(a.result.elapsedSeconds,0)
  const d=commit(t,true)
  const h=d.finalSave.人物.沈青舟.持有,dead=d.finalSave.人物.厉无常
  assert.equal(h.灵石,before.人物.沈青舟.持有.灵石+100)
  assert.equal(dead.持有.灵石,before.人物.厉无常.持有.灵石-100)
  assert.equal(dead.持有.物品[pill],2)
  assert.equal(h.物品[pill],2)
  assert.equal(h.装备[shield].完整度,43)
  assert.equal(dead.持有.装备[shield],undefined)
  assert.equal(dead.战斗配装.装备栏.武器一,undefined)
  assert.ok(dead.持有.装备['厉无常/上装'])
  const body=a.result.背包.明细[0].物品ID
  assert.equal(h.物品[body],1)
  assert.equal(d.finalSave.物品库[body].类型,'素材')
  const panels=最近展示([msg(c),msg(d)])
  const replay=next(d,text,panels), old=state(replay)
  assert.equal(get(replay).accepted,false)
  assert.deepEqual(state(replay),old)
  const use=replay.execPlannerTool('process_material',{step:1,materialId:body,name:'寒骨'})
  assert.ok(use.accepted,use.error)
  const rest=next(d,搜刮意向(loot,[[index(pill),2]]),panels)
  assert.ok(get(rest).accepted)
  assert.equal(state(rest).人物.厉无常.持有.物品[pill],undefined)
  assert.equal(state(rest).人物.沈青舟.持有.物品[pill],4)
  assert.ok(get(next(c,text)).accepted)
})

test('不接受模型改数量、原主变动、异地领取、过期或错分支。整批验证失败时一项也不取',()=>{
  const run=(s,args={step:1})=>{
    const old=state(s)
    assert.equal(s.execPlannerTool('collect_loot',args).accepted,false)
    assert.deepEqual(state(s),old)
  }
  run(next(c,'我看看。'))
  run(next(c,text),{step:1,quantity:999})
  run(next(c,text.replace('100 枚灵石','10 枚灵石')))
  assert.equal(next(c,text).execPlannerTool('generate_item',{step:1,form:'杂物',name:'复制品',origin:'战利品'}).accepted,false)
  run(next(c,text+text))
  run(next(c,搜刮意向(loot,[[index('尸体'),1],[index(pill),5]])))
  const elsewhere=copy(c)
  elsewhere.finalSave.地点.具体地点='别处'
  run(next(elsewhere,text))
  const altered=copy(c)
  altered.finalSave.人物.厉无常.持有.装备[shield].完整度=1
  run(next(altered,text))
  const alive=copy(c)
  alive.finalSave.人物.厉无常.资源池.气血损失=0
  run(next(alive,text))
  run(next(c,text,最近展示([{...msg(c),swipe_id:1}])))
  run(next(c,text,最近展示([msg(c),...Array(12).fill(msg({panels:{},commitVersion:'next'}))])))
})

test('取消勾选仅移除本面板的意向，保留玩家输入和其他战场。原主与名称按纯文本显示',()=>{
  const prefix='我先看看四周。'
  const draft=更新搜刮意向(prefix,loot,picks)
  assert.equal(draft,prefix+'\n'+text)
  const changed=更新搜刮意向(draft,loot,[[index('灵石'),9]])
  assert.ok(changed.includes('9 枚灵石')&&!changed.includes('尸体'))
  assert.equal(更新搜刮意向(changed,loot,[]),prefix)
  const other={...loot,id:'ccddccddccddccdd'}
  assert.ok(更新搜刮意向(更新搜刮意向(draft,other,picks),loot,[]).includes(other.id))
  const fake=copy(loot)
  fake.条目[0].称呼='<svg>'
  fake.条目[0].名称='<img>'
  assert.doesNotMatch(遗留卡(fake),/<svg>|<img>/)
})

test('落败、脱战、被俘和已自动交付的兽尸不重复掉落。无人接收的遗骸留在现场',()=>{
  const save=copy(c.finalSave)
  const body=loot.条目.find(x=>x.类别==='尸体').素材
  const end={逐轮:[{轮后:{厉无常:{离场:'落败'},韩映雪:{离场:'被俘获'},沈青舟:{离场:'脱战'}}}],结局:{遗骸:[{名称:'小虎的尸体',数量:1,接收人:'沈青舟'}]}}
  assert.equal(战后遗留(save,'沈青舟',end,'test'),undefined)
  end.结局.遗骸.push({数量:2,素材:{...body,名称:'小狐的尸体'}})
  const view=战后遗留(save,'沈青舟',end,'test')
  assert.ok(view.只读)
  assert.throws(()=>搜刮遗留(save,'沈青舟',[view],搜刮意向(view,[[1,1]])))
  delete end.逐轮[0].轮后.沈青舟
  const panel=战后遗留(save,'沈青舟',end,'other')
  assert.equal(panel.条目.length,1)
  const r=搜刮遗留(save,'沈青舟',[panel],搜刮意向(panel,[[1,2]]))
  assert.equal(r.save.人物.沈青舟.持有.物品[r.背包.明细[0].物品ID],2)
})
