import test from 'node:test'
import assert from 'node:assert/strict'
import {startStory,stage,allocate,settleScene,sceneReceipt,suggest,revise,beforePlan,picture,pinImage} from './story.mjs'
import {hashText} from '../settlement/mvu-commit.mjs'
import {createArtManager} from '../../extension/cultivation-remake/src/art-packs.mjs'
import {sha256} from '../../extension/cultivation-remake/src/release-context.mjs'
import {startTimeline,enableWorld,cross} from './worlds.mjs'

function scene(branch='main'){
  const save={玩家名:'甲',人物:{甲:{持有:{灵石:7}}},时间:{年:30,月:1,日:1,时辰:'子时',秒:0},地点:{节点:'arena'}}
  const s=startTimeline(save,{timelineId:'timeline',lifeId:'life',start:'school',fallback:'base',
    worlds:[{id:'school',safe:save.地点},{id:'base',safe:{节点:'dock'}}],links:[['base','school']]})
  return startStory(s,{branch,opponent:'opponent',investigator:'investigator'})
}
const regular={arenaOpen:true,opponentPresent:true},alarm={...regular,alarm:true}

test('S8 多线并行与抢占，调查须等核验才获线索，重试与回看不会漏奖或重发',()=>{
  const s=scene()
  s.剧情.lines[0].locals={round:3}
  assert.deepEqual(stage(s,regular).accepted,['duel','investigation'])
  const plan=stage(s,alarm),r=sceneReceipt(plan,'fire/1',true)
  assert.deepEqual(plan.accepted,['fire','investigation'])
  assert.deepEqual(plan.blocked,[{id:'duel',by:'fire'}])
  assert.throws(()=>settleScene(s,alarm,{...r,verdict:'HARD_CONFLICT'}),/核验/)
  const falseAlarm=settleScene(s,alarm,sceneReceipt(plan,'alt',false))
  assert.equal(falseAlarm.剧情.effects.length,0)
  assert.equal(falseAlarm.剧情.lines[0].status,'active')
  assert.throws(()=>settleScene(scene('other'),alarm,r),/依据/)
  assert.throws(()=>settleScene(s,regular,r),/依据/)
  const n=settleScene(s,alarm,r)
  assert.equal(n.剧情.lines[0].status,'paused')
  assert.equal(n.剧情.lines[0].locals.round,3)
  assert.equal(n.剧情.lines[1].locals.clue,'烧焦的字条')
  assert.equal(n.人物.甲.持有.灵石,8)
  assert.deepEqual(settleScene(JSON.parse(JSON.stringify(n)),alarm,r),n)
  assert.throws(()=>settleScene(n,alarm,{...r,fire:false}),/冲突/)
  assert.equal(s.剧情.facts.length,0)
  assert.equal(s.人物.甲.持有.灵石,7)
  const off=enableWorld(n,'school',false)
  assert.deepEqual(stage(off,regular).accepted,[])
  const back=cross(enableWorld(off,'school',true),'school')
  for(const opts of [{arenaOpen:true},{opponentPresent:true}])
    assert.equal(stage(back,opts).accepted.includes('duel'),false)
  const continued=settleScene(back,regular,sceneReceipt(stage(back,regular),'return',false))
  assert.equal(continued.剧情.lines[0].status,'active')
  assert.equal(continued.剧情.lines[0].entry,1)
  assert.equal(continued.剧情.effects.length,1)
})

test('S8 玩家行动优先，同级冲突和不可打断场景不预设裁定',()=>{
  const s=scene(),opts={...alarm,detour:true},p=stage(s,opts)
  assert.deepEqual(p.accepted,['depart','investigation'])
  assert.throws(()=>settleScene(s,opts,sceneReceipt(p,'detour',true)),/有效现场/)
  const a={actors:['npc'],place:'school',id:'a',priority:1}
  const b={...a,id:'b',place:'lake'}
  assert.throws(()=>allocate([a,b]),/同级/)
  assert.throws(()=>allocate([a,{...b,priority:2}]),/不可打断/)
})

test('S8 神谕区分草稿、采用、撤回、停用和过期答复，不能操作时钟或钱袋',()=>{
  const s=scene(),draft=suggest(s,'DS','去灵界')
  assert.equal(beforePlan(s).direction,null)
  const a=revise(s,draft),old=suggest(a,'DS','再探灵界'),b=revise(a,suggest(a,'player','改道冥界'))
  assert.equal(beforePlan(a).direction,'去灵界')
  assert.equal(beforePlan(b).direction,'改道冥界')
  assert.equal(beforePlan(b,{oracle:false}).direction,null)
  assert.equal(beforePlan(revise(b)).direction,null)
  assert.throws(()=>revise(b,old),/依据/)
  assert.throws(()=>suggest(b,'DS','{{run}}'),/纯文本/)
  assert.deepEqual(beforePlan(b).facts,[])
  assert.deepEqual(b.时间,s.时间)
  assert.deepEqual(b.人物,s.人物)
  assert.throws(()=>beforePlan({...b,诸界:{...b.诸界,formId:'other'}}),/当前人生/)
})

test('S8 真实图包管理器装卸，正文修订、切换候选、缺图或未公开均隐藏插图',async t=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  const path='ui/prose/media/illustration.png',bytes=png.length,version=await sha256(png)
  const manifest={version:1,packs:[{id:'prose',label:'插图',bundled:false,file:'prose.rart',bytes,sha256:version,
    files:[{path,offset:0,bytes}]}]}
  const art=createArtManager({cache:async()=>undefined,fetchImpl:async()=>new Response(JSON.stringify(manifest))})
  t.after(()=>art.dispose())
  const text='浓烟弥漫。\n查到烧焦的字条。',meta={candidateId:'a',textHash:hashText(text),verdict:'OK',panels:{7:'结算'}}
  const floor={text,meta},original=structuredClone(floor)
  const pin=JSON.parse(JSON.stringify(pinImage(floor,1,{path,version})))
  const pack={version,art,publicPaths:new Set([path])}
  assert.equal(picture(floor,pin,pack),null)
  await art.install('prose',new Blob([png]))
  assert.match(picture(floor,pin,pack).url,/^blob:/)
  assert.equal(picture({text,meta:{...meta,candidateId:'b'}},pin,pack),null)
  assert.equal(picture({text:text+'。',meta},pin,pack),null)
  assert.equal(picture(floor,pin,{...pack,publicPaths:new Set()}),null)
  assert.equal(picture(floor,pin,{...pack,version:'next'}),null)
  await art.remove('prose')
  assert.equal(picture(floor,pin,pack),null)
  assert.deepEqual(floor,original)
  assert.equal(JSON.stringify(pin).includes('base64'),false)
})
