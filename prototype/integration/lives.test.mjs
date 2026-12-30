import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lifeTrial,trialDeath} from './lives.mjs'
import {startTimeline,registerHolding,collectIncome} from './worlds.mjs'
import {hashText} from '../settlement/mvu-commit.mjs'
import {dataFiles,describeRelease,createReleases,planD} from '../../extension/cultivation-remake/src/release-context.mjs'
import {createValleyState} from '../../extension/cultivation-remake/src/save-codec.mjs'
import {makeBinding,stateHash,bindSnapshot,contentReference} from '../../extension/cultivation-remake/src/snapshot.mjs'
import {sealBackup} from '../../extension/cultivation-remake/src/backup-file.mjs'
import {已故} from '../../extension/cultivation-remake/src/reincarnation.mjs'
import {presetChoices} from '../../extension/cultivation-remake/ui/opening/choices.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../../extension/cultivation-remake/data/'+name+'.json',import.meta.url)))
const data=Object.fromEntries(Object.entries(dataFiles).map(([k,name])=>[k,read(name)]))
const manifest=await describeRelease(data)
const releases=createReleases({currentGeneration:1,initial:manifest.releaseId,entries:[{manifest,engine:planD,load:async()=>data}]})
const ref=contentReference(await releases.load())
async function fixture({dead=true,verdict='OK',ghost=false}={}){
  const save=createValleyState(data),p=save.人物.沈青舟
  if(dead)p.寿元.年龄=p.寿元.寿命
  if(ghost)p.种族='冥族'
  p.持有.灵石=543210
  p.记忆=['前世私事']
  p.知情=['密室位置']
  save.剧情={oracle:'前世计划'}
  save.人物.韩映雪.npc信息.关系='前世师父'
  const s=startTimeline(save,{timelineId:'old',lifeId:'shen',start:'base',fallback:'base',
    worlds:[{id:'base',safe:save.地点}],links:[]})
  s.诸界.formId='original'
  s.诸界.offices={宗主:'shen'}
  s.诸界.events=['世界曾有一场大火']
  const stat=registerHolding(s,{id:'field',owner:'shen',manager:'npc_fj_04_002',worldId:'base',
    node:save.地点.节点,amount:10,policy:'clip'})
  const text='他倒了下去。',input='守在洞府。'
  const m={floor:2,swipe:0,commitVersion:'end',inputHash:hashText(input),textHash:hashText(text),memoryParent:null,
    memoryDelta:{newEvents:[],updatedEvents:[]},panels:{},verdict}
  const slot={remake_meta:m,stat_data:stat}
  m.statHash=stateHash(slot)
  bindSnapshot(m,makeBinding(ref,null),'trial')
  const row=mes=>({mes,is_system:false,is_user:false,swipe_id:0})
  const chat=[row('起点'),{...row(input),is_user:true},{...row(text),swipes:[text],variables:{0:slot}}]
  return JSON.stringify(await sealBackup({source:'test',chat,manifests:[manifest]}))
}

test('S7 仅已核验死亡允许试验，未死、核验失败、冥族再死不推断',async()=>{
  await assert.rejects(lifeTrial(await fixture({dead:false}),releases),/死亡候选/)
  await assert.rejects(lifeTrial(await fixture({verdict:'HARD_CONFLICT'}),releases),/死亡候选/)
  await assert.rejects(lifeTrial(await fixture({ghost:true}),releases),/规则待定/)
})

for(const mode of ['rebirth','ghost'])for(const continuity of ['keep','reset'])
  test('S7 '+mode+' '+continuity+'，来源、历史与权属隔离，重试只建一次',async()=>{
    const bytes=await fixture(),trial=await lifeTrial(bytes,releases)
    assert.equal(trial.count(),0)
    const request={mode,continuity,choices:presetChoices(1)}
    const a=await trial.branch(request)
    const s=a.save,g=s.诸界,p=s.人物[s.玩家名]
    assert.equal(g.lifeId==='shen',mode==='ghost')
    assert.equal(p.种族==='冥族',mode==='ghost')
    assert.equal(已故(p),false)
    assert.notEqual(g.formId,'original')
    assert.equal(g.timelineId==='old',continuity==='keep')
    assert.equal(g.origin.lifeId,'shen')
    assert.equal(p.记忆,undefined)
    assert.equal(p.知情,undefined)
    assert.equal(p.修炼进度.大境界,'炼气')
    assert.equal(s.剧情,undefined)
    assert.notEqual(p.持有.灵石,543210)
    assert.equal(p.寿元.年龄,18)
    if(continuity==='keep'){
      assert.equal(s.时间.年,7217)
      assert.equal(g.holdings.field.owner,'shen')
      assert.equal(g.offices.宗主,'shen')
      assert.equal(g.events.length,1)
      assert.equal(s.人物.韩映雪.npc信息.关系,'身份待确认')
      assert.equal(g.priorRelations.npc_fj_04_002.关系,'前世师父')
      assert.throws(()=>collectIncome(s,'field','repeat'),/领取权/)
      assert.deepEqual(s.presentNpcIds,[])
    } else {
      assert.equal(s.人物.韩映雪,undefined)
      assert.equal(g.offices,undefined)
      assert.equal(g.holdings.field,undefined)
      assert.equal(g.events,undefined)
    }
    assert.deepEqual(await trial.branch(request),a)
    assert.equal(trial.count(),1)
    assert.deepEqual(await (await lifeTrial(bytes,releases)).branch(request),a)
    p.寿元.年龄=p.寿元.寿命
    assert.equal(已故(p),true)
    assert.equal(trialDeath(p,'ghost-age-exempt'),mode!=='ghost')
    p.资源池.气血损失=999999
    assert.equal(trialDeath(p,'ghost-age-exempt'),true)
  })
