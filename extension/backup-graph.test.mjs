import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { validateBackupChat, normalizePoint } from './cultivation-remake/src/backup-graph.mjs'
import { BACKUP_LIMITS,sealBackup } from './cultivation-remake/src/backup-file.mjs'
import { projectChat } from './cultivation-remake/src/backup.mjs'
import { createReleases, dataFiles, describeRelease, planD } from './cultivation-remake/src/release-context.mjs'
import { bindSnapshot, checkLineage, contentReference, makeBinding, planUpgrade, recordChange, stateHash } from './cultivation-remake/src/snapshot.mjs'
import { createValleyState } from './cultivation-remake/src/save-codec.mjs'
import { buildOpening, openingMessage } from './cultivation-remake/src/opening-state.mjs'
import { presetChoices } from './cultivation-remake/ui/opening/choices.mjs'
import { makePoint, pointChoices } from './cultivation-remake/src/restore-point.mjs'
import { readMemoryBranch } from './cultivation-remake/lib/memory/branch.mjs'
import { hashText } from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import { 加时 } from './cultivation-remake/lib/growth/clock.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data=Object.fromEntries(Object.entries(dataFiles).map(([k,n])=>[k,read(n)]))
const a=await describeRelease(data),b=await describeRelease(data,{entryRevision:'0.2'})
const {load}=createReleases({currentGeneration:1,initial:a.releaseId,
  entries:[a,b].map(manifest=>({manifest,engine:planD,load:async()=>data}))})
const ref=contentReference(await load()),next=contentReference(await load(b))
const state=createValleyState(data)
const validate=(chat,opts)=>validateBackupChat(chat,{load,...opts})
const npc='npc_fj_04_002'

function reply(chat,release=ref) {
  const floor=chat.length
  const swipes=['甲','乙'].map(side=>side+'候选，山谷风雪暂歇。')
  const vars=swipes.map((prose,swipe)=>{
    const prefix=chat.slice()
    let parent
    if(floor>2) {
      const prev=chat[floor-2]
      prefix[floor-2]={...prev,swipe_id:swipe,mes:prev.swipes[swipe]}
      parent=prev.variables[swipe].remake_meta
    }
    const memoryParent=readMemoryBranch(prefix,prefix.length,{index:false}).key
    const memoryDelta=floor===2?{updatedEvents:[],newEvents:[{
      id:'evt_f2_s'+swipe+'_1',floor,swipe,summary:'山谷里的风雪暂时停歇',status:'active',
      participants:[npc],knownBy:[npc,'player'],quote:'风雪暂歇'
    }]}:{newEvents:[],updatedEvents:[{id:'evt_f2_s'+swipe+'_1',status:'fulfilled'}]}
    const m={floor,swipe,memoryDelta,memoryParent,commitVersion:hashText(floor+'/'+swipe),
      textHash:hashText(prose),inputHash:hashText(chat.at(-1).mes),panels:{}}
    const stat=structuredClone(state)
    stat.时间=加时(stat.时间,floor)
    const slot={stat_data:stat,remake_meta:m}
    m.statHash=stateHash(slot)
    bindSnapshot(m,makeBinding(release,parent),'op-'+floor+'-'+swipe)
    return slot
  })
  return {mes:swipes[1],swipe_id:1,swipes,variables:vars}
}
function fixture(upgrade=false) {
  const chat=[{mes:'雪谷'},{mes:'站定。',is_user:true}]
  chat.push(reply(chat),{mes:'看山。',is_user:true})
  if(upgrade)for(const slot of chat[2].variables)slot.remake_meta=planUpgrade(slot.remake_meta,next)
  chat.push(reply(chat,upgrade?next:ref))
  return projectChat(chat).chat
}
// 单独构造重算过校验的错误状态，验证业务层确实会拦截。
function resign(slot,patch={}) {
  const m=slot.remake_meta
  const binding={...m,...patch,statHash:stateHash(slot)}
  bindSnapshot(m,binding,binding.operationId)
}

test('雪谷问候、并列候选和未选父链，只读取一次资料，过期楼仍保留事件',async()=>{
  const chat=fixture()
  let calls=0
  const before=structuredClone(chat)
  assert.deepEqual(await validate(chat,{load:m=>{calls++;return load(m)}}),
    {turns:2,candidates:4,snapshots:4,expired:0})
  assert.equal(calls,1)
  assert.deepEqual(chat,before)
  const [old,compressed]=Object.values(chat[2].variables)
  old.remake_expired=true
  delete old.stat_data
  compressed.remake_gzip=gzipSync(JSON.stringify(compressed.stat_data)).toString('base64')
  delete compressed.stat_data
  assert.deepEqual(await validate(chat),{turns:2,candidates:4,snapshots:3,expired:1})
  const tail=chat[4].variables[1]
  tail.remake_expired=true
  delete tail.stat_data
  await assert.rejects(validate(chat),/末楼/)
})

const relic=(id,used)=>id?{来源:'官方开局',规则:2,标识:id,...used&&{受蛊人:used}}:undefined
function setRelic(slot,value,parent){
  if(value)slot.stat_data.天地灵宝=value
  else delete slot.stat_data.天地灵宝
  resign(slot,parent?{parentRevision:parent.remake_meta.bindingHash}:{})
}

function pointContext(chat,choice=pointChoices(chat,()=>false)[0]){
  return {chat,choice,pending:()=>false,current:()=>true,load,rulesVersion:ref.rulesVersion}
}

test('恢复点只验所选前缀，坏兄弟不影响热档，早期冷档损坏只保留原始字节',async()=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {service}=await volumeFixture()
  const chat=fixture()
  const src=service(chat,'from')
  const check=async valid=>{
    const before=JSON.stringify(chat)
    const job=pointContext(chat)
    assert.equal((await makePoint(job)).verified,valid)
    const {point,file,verified}=await src.api.preparePoint(job)
    assert.equal(verified,valid)
    assert.equal(point.verified,valid)
    assert.equal(file.kind,valid?'remake-backup':'remake-point')
    const target=service([{mes:'',variables:[{foreign:'存留'}]}],'other')
    const preview=await target.api.inspectFile(JSON.stringify(file))
    assert.equal(preview.canImport,valid)
    if(valid)await target.api.importCopy(preview.token)
    else{
      assert.deepEqual(point.chat[2].variables[1],chat[2].variables[1])
      await assert.rejects(target.api.importCopy(preview.token))
      assert.deepEqual(target.st.chat,[{mes:'',variables:[{foreign:'存留'}]}])
    }
    assert.equal(target.writes(),Number(valid))
    assert.equal(src.writes(),0)
    assert.equal(JSON.stringify(chat),before)
  }
  chat[2].variables[0].stat_data.时间.年++
  await check(true)
  const prior=chat[2].variables[1]
  prior.stat_data.时间.年++
  await check(false)
  prior.remake_gzip=gzipSync(JSON.stringify(prior.stat_data)).toString('base64')
  delete prior.stat_data
  await check(false)
  prior.remake_gzip='损坏的冷快照'
  await check(false)
})

test('已重签的违规父链不能导出为可恢复点，仍可导出分歧前的合法候选',async()=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {service}=await volumeFixture()
  for(const [a,b] of [[relic('gu',npc),relic('gu')],[relic('gu',npc),relic('gu','npc_enemy_li')],
    [undefined,relic('ring')],[relic('ring'),undefined],[relic('ring'),relic('field')]]){
    const chat=fixture(),parent=chat[2].variables[1]
    setRelic(parent,a)
    setRelic(chat[4].variables[1],b,parent)
    const src=service(chat,'from')
    const [tail,earlier]=pointChoices(chat,()=>false)
    for(const choice of [tail,earlier]){
      const job=pointContext(chat,choice)
      const {point,file,verified}=await src.api.preparePoint(job)
      assert.equal(verified,choice===earlier)
      assert.equal((await makePoint(job)).verified,verified)
      assert.equal(point.verified,verified)
      assert.equal(point.selected.swipe,1)
      const target=service([{mes:''}],'to')
      assert.equal((await target.api.inspectFile(JSON.stringify(file))).canImport,verified)
      assert.equal(src.writes()+target.writes(),0)
    }
  }
})

test('最终封装也要检查正文和发行资料，不能在导出时跳过或修复旧数据',async()=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {service}=await volumeFixture()
  for(const missing of [true,false]){
    const chat=fixture(missing)
    if(!missing)chat[0].mes='<style>html{color:red}</style>'
    const src=service(chat,'from')
    const {point,file,verified}=await src.api.preparePoint(pointContext(chat))
    assert.equal(verified,false)
    assert.equal(point.verified,false)
    assert.equal(file,point)
    assert.equal(file.chat[0].mes,chat[0].mes)
    const target=service([{mes:''}],'to')
    const preview=await target.api.inspectFile(JSON.stringify(file))
    assert.equal(preview.canImport,false)
    assert.match(preview.issues.join(' '),missing?/缺少|版本|发行/:/主动内容/)
    assert.equal(src.writes()+target.writes(),0)
  }
})

test('封装中变更所选分支、目标聊天或草稿必须中止，不把过时的副本当保全件',async()=>{
  for(const mode of ['ancestor','selection','owner','draft']){
    const chat=fixture(),job=pointContext(chat)
    let active=true
    const verify=async()=>{
      await Promise.resolve()
      active=false
      if(mode==='ancestor')chat[2].variables[1].stat_data.时间.年++
      if(mode==='selection')chat[4].swipe_id=0
      return mode!=='owner'
    }
    await assert.rejects(makePoint({...job,verify,current:()=>mode!=='owner'||active,
      pending:i=>mode==='draft'&&!active&&i===2}),/聊天已改变|未确认/)
    assert.equal(active,false)
  }
})

test('导出等待中切楼或取消确认不触发下载，成功确认复用同一份已封装文件',async t=>{
  const {downloadPoint}=await import('./cultivation-remake/src/backup-ui.mjs')
  const win=Object.getOwnPropertyDescriptor(globalThis,'window')
  t.after(()=>{if(win)Object.defineProperty(globalThis,'window',win);else delete globalThis.window})
  for(const change of ['switch','dismiss','after','normal']){
    let active=true,prepared=0,asked=0,saved=0
    const choice={floor:4},file={stamp:'原文件'}
    globalThis.window={confirm(text){
      asked++
      assert.match(text,/恢复点/)
      if(change==='after')active=false
      return change!=='dismiss'
    }}
    const controller={async preparePointDownload(selected){
      prepared++
      assert.equal(selected,choice)
      if(change==='switch')active=false
      return {point:{selected},verified:true,file}
    }}
    await downloadPoint(controller,choice,()=>active,(content,type,name)=>{
      saved++
      assert.equal(type,'application/json')
      assert.match(name,/^Remake-恢复点-4-/)
      assert.deepEqual(JSON.parse(content),file)
    })
    assert.equal(prepared,1)
    assert.equal(asked,Number(change!=='switch'))
    assert.equal(saved,Number(change==='normal'))
  }
})

test('问心蛊首次使用只改变本分支，非零候选恢复、重编号与冷读均沿各自父链',async()=>{
  const chat=fixture()
  for(const i of [0,1]){
    const before=chat[2].variables[i],after=chat[4].variables[i]
    setRelic(before,relic('gu',i?undefined:npc))
    setRelic(after,relic('gu',npc),before)
    before.remake_gzip=gzipSync(JSON.stringify(before.stat_data)).toString('base64')
    delete before.stat_data
  }
  assert.equal((await validate(chat)).snapshots,4)
  const pending=()=>false
  const point=await makePoint({chat,choice:pointChoices(chat,pending)[0],pending,current:()=>true,load,rulesVersion:ref.rulesVersion})
  assert.equal(point.verified,true)
  await validate(point.chat,{point:true})
  const copy=normalizePoint(point.chat)
  await validate(copy)
  assert.equal(copy[4].variables[0].stat_data.天地灵宝.受蛊人,npc)
  // 另一条候选已用，不允许将它重置，也不影响原先合法的所选恢复点。
  setRelic(chat[4].variables[0],relic('gu'),chat[2].variables[0])
  await assert.rejects(validate(chat),/问心蛊/)
  await validate(copy)
})

test('同世父子不能丢失、添加、换种、清空或换人，独立封装的旧备份也在预检时拒绝',async()=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {service}=await volumeFixture()
  for(const [parent,child] of [
    [relic('ring'),undefined],[undefined,relic('field')],[relic('field'),relic('furnace')],
    [relic('gu',npc),relic('gu')],[relic('gu',npc),relic('gu','npc_enemy_li')]
  ]){
    const rows=fixture(),prior=rows[2].variables[1],last=rows[4].variables[1]
    setRelic(prior,parent)
    setRelic(last,child,prior)
    const original=JSON.stringify(rows)
    const file=await sealBackup({source:'old',chat:rows,manifests:[a]})
    const target=service([{mes:'',variables:[{foreign:'存留'}]}],'other')
    const check=await target.api.inspectFile(JSON.stringify(file))
    assert.equal(check.canImport,false)
    assert.match(check.issues.join(' '),/天地灵宝|问心蛊/)
    await assert.rejects(target.api.importCopy(check.token))
    assert.deepEqual(target.st.chat,[{mes:'',variables:[{foreign:'存留'}]}])
    const src=service(rows,'source')
    await assert.rejects(src.api.saveCurrent(),/天地灵宝|问心蛊/)
    assert.equal(src.writes()+target.writes(),0)
    assert.equal(JSON.stringify(rows),original)
  }
})

test('过期楼不洗掉先前已知的受蛊人，历史全缺时不擅自补值',async()=>{
  const {volumeFixture}=await import('./qa-backup-fixture.mjs')
  const {sample}=await volumeFixture()
  const rows=projectChat(sample(3,2,false).chat).chat
  let parent
  for(const i of [2,4,6]){
    for(const slot of Object.values(rows[i].variables)){
      slot.stat_data=structuredClone(slot.stat_data)
      setRelic(slot,relic('gu',i===6?undefined:npc),parent)
      if(i===4){delete slot.stat_data;slot.remake_expired=true}
    }
    parent=rows[i].variables[1]
  }
  await assert.rejects(validate(rows),/问心蛊/)
  for(const slot of Object.values(rows[2].variables)){delete slot.stat_data;slot.remake_expired=true}
  const before=JSON.stringify(rows)
  assert.equal((await validate(rows)).expired,4)
  assert.equal(JSON.stringify(rows),before)
})

test('人物志校录只接受对应身份的可编辑字段，重算校验也不能夹带越权路径或重复路径',async()=>{
  for(const [id,paths] of [['player',['持有']],['player',['人物ID']],['player',['持有','持有']],
    ['player',['持有.灵石']],['player',['时地.人物']],['player',['npc信息']],[npc,['时地.天气']],[npc,['持有']]]){
    const chat=fixture(),tail=chat.at(-1).variables[1],prior=tail.remake_meta
    const person=tail.stat_data.人物[id==='player'?'沈青舟':'韩映雪'],before=structuredClone(person)
    person.持有.灵石=125
    tail.remake_meta={...prior,statHash:stateHash(tail)}
    recordChange(tail.remake_meta,prior,{id,kind:'folio',paths},before,person)
    if(id==='player'&&paths.length===1&&paths[0]==='持有')await validate(chat)
    else await assert.rejects(validate(chat),/修订字段/)
  }
})

test('真实自定义开局、校录与所选恢复点，改号仅重绑定父修订和记忆父键',async()=>{
  const start=openingMessage(buildOpening(data,presetChoices(1)),'入口',makeBinding(ref,null,'opening'))
  assert.deepEqual(await validate(projectChat([start]).chat),{turns:0,candidates:1,snapshots:1,expired:0})
  const chat=fixture(),tail=chat.at(-1).variables[1]
  const person=tail.stat_data.人物.韩映雪,prior=tail.remake_meta
  const before=structuredClone(person)
  person.npc信息.特别关注=true
  tail.remake_meta={...prior,statHash:stateHash(tail)}
  recordChange(tail.remake_meta,prior,{id:npc,kind:'follow',paths:['npc信息.特别关注']},before,person)
  const pending=()=>false
  const point=await makePoint({chat,choice:pointChoices(chat,pending)[0],pending,current:()=>true,load,rulesVersion:ref.rulesVersion})
  assert.ok(point.verified)
  const saved=structuredClone(point.chat)
  assert.throws(()=>normalizePoint(point.chat),/核验/)
  await assert.rejects(validate(point.chat))
  await validate(point.chat,{point:true})
  const copy=normalizePoint(point.chat)
  assert.deepEqual(point.chat,saved)
  assert.equal(copy[2].swipe_id,0)
  assert.equal(copy[4].variables[0].remake_meta.candidateId,tail.remake_meta.candidateId)
  assert.equal(copy[4].variables[0].remake_meta.commitVersion,tail.remake_meta.commitVersion)
  assert.deepEqual(copy[4].variables[0].stat_data,tail.stat_data)
  assert.deepEqual(copy[4].variables[0].remake_meta.changes,tail.remake_meta.changes)
  assert.equal(readMemoryBranch(copy).archive.events[0].id,'evt_f2_s1_1')
  checkLineage(copy,copy.length,ref.rulesVersion,ref)
  assert.equal((await validate(copy)).snapshots,2)
  point.chat[2].mes+='修改'
  assert.throws(()=>normalizePoint(point.chat),/核验/)
})

test('非选候选的正文、事件、时间、持有、位置、候选和操作身份同样严格核对',async()=>{
  for(const [edit,error] of [
    [(_,rows)=>{rows[4].swipes[0]='改文'},/正文/],
    [(_,rows)=>{rows[3].mes='改令'},/原话/],
    [slot=>{slot.remake_meta.memoryDelta.updatedEvents[0].id='evt_f2_s1_1';resign(slot)},/事件/],
    [slot=>{slot.stat_data.时间=state.时间;resign(slot)},/时间/],
    [slot=>{slot.stat_data.人物.沈青舟.持有.灵石=-1;resign(slot)},/资源/],
    [slot=>{slot.stat_data.地点.节点='missing';resign(slot)},/地点/],
    [slot=>{slot.stat_data.人物.韩映雪.持有.物品.missing=1;resign(slot)},/物品/],
    [slot=>{slot.remake_meta.swipe=1},/位置/],
    [slot=>resign(slot,{memoryParent:null}),/记忆/],
    [slot=>resign(slot,{parentRevision:'错版'}),/修订/],
    [slot=>resign(slot,{operationId:'op-2-1'}),/重复/],
    [(slot,rows)=>resign(slot,{candidateId:rows[2].variables[1].remake_meta.candidateId}),/重复/],
    [slot=>{slot.remake_pending=true},/快照/]
  ]) {
    const rows=fixture()
    edit(rows[4].variables[0],rows)
    await assert.rejects(validate(rows),error)
  }
})

test('原楼仍按 A 校验，只有显式升级的后续楼采用 B，缺少升级边界拒绝串版',async()=>{
  const chat=fixture(true),seen=[]
  await validate(chat,{load:m=>{seen.push(m.releaseId);return load(m)}})
  assert.deepEqual(seen,[a.releaseId,b.releaseId])
  assert.equal(chat[2].variables[1].remake_meta.releaseId,a.releaseId)
  assert.equal(chat[4].variables[1].remake_meta.releaseId,b.releaseId)
  const bad=fixture()
  resign(bad[4].variables[0],next)
  await assert.rejects(validate(bad),{code:'CONTENT_CHANGED'})
})

test('同一父楼下各自追加知情者与共同经历，兄弟候选的知情和里程碑互不继承',async()=>{
  const chat=fixture(),parent=chat[2].variables[1],children=chat[4].variables
  const event=parent.remake_meta.memoryDelta.newEvents[0]
  event.knownBy=[npc]
  resign(parent)
  for(const child of Object.values(children)){
    const m=child.remake_meta
    m.memoryDelta.updatedEvents=[{id:event.id,addKnownBy:['player'],quote:'风雪暂歇'}]
    m.memoryDelta.milestones=[{id:'ms_f4_s'+m.swipe+'_1',floor:4,npcId:npc,eventId:event.id,
      mergeIds:[],text:event.summary}]
    resign(child,{parentCandidateId:parent.remake_meta.candidateId,parentRevision:parent.remake_meta.bindingHash,
      memoryParent:children[1].remake_meta.memoryParent})
  }
  assert.equal((await validate(chat)).candidates,4)
  assert.deepEqual(event.knownBy,[npc])
  children[0].remake_meta.memoryDelta.updatedEvents=[]
  resign(children[0])
  await assert.rejects(validate(chat),/共同经历/)
})

test('压缩候选超过单槽限制、压缩体破损或异步检查失去目标时停止',async()=>{
  const chat=fixture(),slot=chat[4].variables[0]
  delete slot.stat_data
  slot.remake_gzip='ABCD'
  await assert.rejects(validate(chat),{code:'INVALID_BACKUP'})
  slot.remake_gzip=gzipSync(Buffer.alloc(BACKUP_LIMITS.stat+1,32)).toString('base64')
  await assert.rejects(validate(chat),{code:'BACKUP_LIMIT'})
  let changed=false
  await assert.rejects(validate(fixture(),{load:m=>{changed=true;return load(m)},guard(){if(changed)throw Error('已换档')}}),/已换档/)
})
