import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {packJSON} from './cultivation-remake/src/history.mjs'
import {createPlanDController} from './cultivation-remake/src/host-tt.mjs'
import {createLocalRecoveryStore, RULES_VERSION} from './cultivation-remake/src/slice-session.mjs'
import {validateBackupChat} from './cultivation-remake/src/backup-graph.mjs'
import {projectChat} from './cultivation-remake/src/backup.mjs'
import {planFolioDelete} from './cultivation-remake/src/folio-delete.mjs'
import {projectFolio} from './cultivation-remake/src/folio.mjs'
import {bindSnapshot,checkSnapshot,contentReference,makeBinding,stateHash,recordChange} from './cultivation-remake/src/snapshot.mjs'
import {createValleyState,decodeStat,encodeStat,encounterCatalog,summarizeOutfitAndWeapon} from './cultivation-remake/src/save-codec.mjs'
import {readMemoryBranch} from './cultivation-remake/lib/memory/branch.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {createNpcRegistry,installNpc} from './cultivation-remake/lib/npc/registry.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const han='npc_fj_04_002',li='npc_enemy_li',item='物品/350',gear='沈青舟/武器一'
const ref=contentReference(data,RULES_VERSION)
const npc=id=>({kind:'npc',id})
const held=(kind,id,more)=>({kind,id,ownerId:'player',...more})
const stack=quantity=>held('item',item,quantity===undefined?{all:true}:{quantity})
const hero=s=>s.人物.沈青舟
const load=async()=>data
const backup=chat=>validateBackupChat(projectChat(chat).chat,{load})

function seed(){
  const s=createValleyState(data)
  s.presentNpcIds=[han]
  s.物品库[item]={...s.物品库['沈青舟/随身1'],名称:'石髓'}
  hero(s).持有.物品[item]=7
  return s
}
function plan(s,...targets){return planFolioDelete(s,targets,{chatId:'chat',meta:{statHash:'test'}})}
function reply(chat,s,copies=1){
  const floor=chat.length,parent=chat.at(-2)?.variables?.[0]?.remake_meta
  const mes='韩映雪在雪谷停下脚步。'
  const memoryParent=readMemoryBranch(chat,chat.length,{index:false}).key
  const variables=Array.from({length:copies},(_,swipe)=>{
    const memoryDelta={updatedEvents:[],newEvents:floor===2?[{id:'evt_f2_s0_1',floor,swipe:0,
      summary:mes,quote:mes,status:'active',participants:[han],knownBy:['player',han]}]:[]}
    const m={floor,swipe,memoryDelta,memoryParent,commitVersion:hashText(floor+'/'+mes),
      textHash:hashText(mes),inputHash:hashText(chat.at(-1).mes),panels:{}}
    const slot={stat_data:structuredClone(s),remake_meta:m}
    m.statHash=stateHash(slot)
    bindSnapshot(m,makeBinding(ref,parent),randomUUID())
    return slot
  })
  return {mes,swipe_id:0,swipes:variables.map(()=>mes),variables}
}

// 真实控制器、存档编解码及写盘重读。仅宿主消息总线、模型和聊天文件位置使用隔离替身。
function fixture(t,s=seed(),siblings=false){
  const file=join(tmpdir(),'remake-delete-'+randomUUID()+'.json')
  const chat=[{mes:'雪谷'},{is_user:true,mes:'站住。'}]
  chat.push(reply(chat,s))
  if(siblings){
    chat.push({is_user:true,mes:'停下。'})
    chat.push(reply(chat,s,2))
  }
  writeFileSync(file,JSON.stringify(chat),{flag:'wx'})
  t.after(()=>unlinkSync(file))
  const bus=new EventEmitter(),events=new Proxy({},{get:(_,k)=>String(k)})
  const input={value:''},queue=[],requests=[]
  const st={chat,event_types:events,eventSource:bus,writes:0,
    async saveChatConditional(){st.writes++;writeFileSync(file,JSON.stringify(st.chat))},
    async Generate(){
      bus.emit(events.CHAT_COMPLETION_SETTINGS_READY,{chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input.value}]})
      const mes='韩映雪在雪谷停下脚步。<story_end/>'
      st.chat.push({is_user:true,mes:input.value},{mes,swipe_id:0,swipes:[mes]})
      bus.emit(events.MESSAGE_RECEIVED,st.chat.length-1,'normal')
      return mes
    }}
  const profile={id:'local',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
  const ctx={characterId:0,characters:[{name:'雪谷'}],getCurrentChatId:()=>'chat',
    mainApi:'openai',chatCompletionSettings:{chat_completion_source:'openai',openai_model:'writer'},
    extensionSettings:{connectionManager:{selectedProfile:'story',profiles:[profile,{id:'story',api:'openai',model:'writer','secret-id':'story-ref'}]},cultivationRemakePlanD:{storyProfileId:'story',profileId:'local',boundCharacters:{雪谷:true}}},
    ConnectionManagerRequestService:{async sendRequest(_,messages,maxTokens,options,{tools}){
      const [name,args]=queue.shift()??[]
      requests.push(name)
      assert.ok(tools.some(x=>x.function.name===name),'意外请求 '+name)
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
        {id:'call'+requests.length,type:'function',function:{name,arguments:JSON.stringify(args)}}
      ]}}]}
    }}}
  const original={document:globalThis.document,SillyTavern:globalThis.SillyTavern}
  globalThis.document={querySelector:key=>key==='#send_textarea'?input:{}}
  globalThis.SillyTavern={getContext:()=>ctx}
  t.after(()=>Object.assign(globalThis,original))
  const memory=new Map()
  const recoveryStore=createLocalRecoveryStore({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)})
  const c=createPlanDController({st,getStaticData:load,recoveryStore})
  const slot=()=>st.chat.at(-1).variables[st.chat.at(-1).swipe_id]
  const reload=()=>{st.chat=JSON.parse(readFileSync(file,'utf8'))}
  const request=targets=>({chatId:'chat',slot:slot(),expectedHash:slot().remake_meta.statHash,targets})
  const commit=async targets=>{
    const q=request(targets),p=await c.previewFolioDelete(q)
    assert.equal(p.ok,true,p.blockers.join('、'))
    return c.deleteFolio({...q,expectedPlanHash:p.planHash})
  }
  async function turn(){
    queue.push(['load_tool_groups',{groups:[]}],['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},
      refs:{characters:[{id:han}]},beats:[{order:1,summary:'韩映雪在雪谷停下脚步。'}],stopAt:'等待下一步'}],
      ['submit_settlement',{verdict:'OK'}])
    const result=await c.runFullTurn('我停下脚步。')
    assert.ok(result.ok,JSON.stringify(result))
    assert.equal(queue.length,0)
    reload()
  }
  return {st,c,slot,request,commit,reload,input,requests,turn}
}

test('同内容同 statHash 的 A/B 候选，旧确认跨选或重排均拒绝，B 新预览只动 B',async t=>{
  const s=seed()
  s.人物.韩映雪.持有.物品[item]=9
  const {st,c,slot,request,reload,requests}=fixture(t,s,true)
  const original=structuredClone(st.chat)
  const targets=[stack(2)],a=request(targets),p=await c.previewFolioDelete(a)
  assert.ok(p.ok)
  const last=st.chat.at(-1)
  last.swipe_id=1
  const b=request(targets)
  assert.equal(b.expectedHash,a.expectedHash)
  assert.equal(b.slot.remake_meta.commitVersion,a.slot.remake_meta.commitVersion)
  assert.notEqual(b.slot.remake_meta.candidateId,a.slot.remake_meta.candidateId)
  await assert.rejects(c.deleteFolio({...a,expectedPlanHash:p.planHash}),/候选/)
  await assert.rejects(c.deleteFolio({...b,expectedPlanHash:p.planHash}),/计划/)
  last.variables.reverse()
  last.swipe_id=0
  last.variables.forEach((v,i)=>v.remake_meta.swipe=i)
  await assert.rejects(c.deleteFolio({...request(targets),expectedPlanHash:p.planHash}),/计划/)
  assert.equal(st.writes,0)
  reload()
  assert.deepEqual(st.chat,original)
  st.chat.at(-1).swipe_id=1
  const q=request(targets),plan=await c.previewFolioDelete(q)
  await c.deleteFolio({...q,expectedPlanHash:plan.planHash})
  await assert.rejects(c.deleteFolio({...q,expectedPlanHash:plan.planHash}))
  reload()
  assert.deepEqual(st.chat.slice(0,-1),original.slice(0,-1))
  assert.deepEqual(st.chat.at(-1).variables[0],original.at(-1).variables[0])
  assert.equal(hero(slot().stat_data).持有.物品[item],5)
  assert.equal(slot().stat_data.人物.韩映雪.持有.物品[item],9)
  assert.equal(st.writes,1)
  assert.deepEqual(requests,[])
  await backup(st.chat)
})

test('装备与伙伴按实际实例解绑，物品整组删，末楼重读和下一轮继承，主角能力不变',async t=>{
  const s=seed(),p=hero(s)
  p.持有.傀儡.乘风=structuredClone(s.人物.厉无常.持有.傀儡.藏雪)
  p.持有.装备.另剑={...p.持有.装备[gear]}
  p.本局校录={伙伴:{灵兽:{乘风:{称呼:'飞羽'}}},物品:{[item]:'灰色'},装备:{[gear]:'旧柄'}}
  const {st,c,slot,request,commit,reload,input,requests,turn}=fixture(t,s)
  const projected=projectFolio(slot().stat_data).people[0]
  const targets=[held('equip',projected.gear[0][5].id),held('beast',projected.entourage.find(x=>x.类别==='灵兽').名称),
    held('item',projected.bag.find(x=>x[6].id===item)[6].id,{all:true}),npc(li)]
  const q=request(targets),before=structuredClone(st.chat)
  input.value='未发送草稿'
  const plan=await c.previewFolioDelete(q)
  assert.ok(plan.ok,plan.blockers.join('、'))
  assert.equal(plan.targets[2].quantity,7)
  assert.match(plan.unbind.join('、'),/卸下武器一.*解除灵兽/)
  assert.deepEqual(st.chat,before)
  assert.equal(st.writes,0)
  const result=await c.deleteFolio({...q,expectedPlanHash:plan.planHash})
  assert.equal(st.writes,1)
  assert.equal(input.value,'未发送草稿')
  assert.deepEqual(requests,[])
  reload()
  const m=slot().remake_meta,a=slot().stat_data,h=hero(a)
  assert.equal(result.hash,stateHash(slot()))
  assert.equal(m.revision,1)
  assert.equal(m.changes[0].kind,'folio-delete')
  assert.equal(m.changes[0].fields[0].after.value.count,4)
  assert.equal(h.持有.物品[item],undefined)
  assert.equal(a.物品库[item],undefined)
  assert.ok(h.持有.装备.另剑&&a.物品库[gear])
  assert.equal(h.持有.装备[gear],undefined)
  assert.equal(h.战斗配装.装备栏.武器一,undefined)
  assert.equal(h.出战配置,undefined)
  assert.equal(h.持有.灵兽.乘风,undefined)
  assert.ok(h.持有.傀儡.乘风)
  assert.doesNotMatch(JSON.stringify(h.本局校录),/飞羽|灰色|旧柄/)
  assert.equal(a.人物.厉无常,undefined)
  assert.equal(h.持有.灵石,p.持有.灵石)
  assert.deepEqual(a.时间,s.时间)
  assert.deepEqual(h.技艺,p.技艺)
  assert.deepEqual(h.修炼进度,p.修炼进度)
  assert.deepEqual(st.chat.map(x=>x.mes),before.map(x=>x.mes))
  await commit([held('puppet','乘风')])
  reload()
  assert.equal(hero(slot().stat_data).持有.傀儡.乘风,undefined)
  await backup(st.chat)
  input.value=''
  await turn()
  assert.equal(slot().stat_data.人物.厉无常,undefined)
  assert.equal(hero(slot().stat_data).持有.装备[gear],undefined)
  assert.equal(hero(slot().stat_data).持有.灵兽.乘风,undefined)
  assert.equal(hero(slot().stat_data).持有.物品[item],undefined)
  await backup(st.chat)
})

test('同名同称号按 ID 删除，旧校录不保留动态档案，事件仍可备份',async t=>{
  const s=seed(),p=s.人物.韩映雪
  p.npc信息.称呼='脉主'
  p.npc信息.外貌='本局动态标记'
  p.npc信息.好感度=-91
  s.人物.另一位={...structuredClone(p),人物ID:'npc_other',npc信息:{称呼:'脉主',外貌:'另一位'}}
  const other=s.人物.另一位
  s.人物.厉无常.npc信息.离场结识=[{id:han,姓名:'韩映雪'},{id:'npc_3',姓名:'林可'}]
  s.联络={上轮:[{人物ID:han,称呼:'脉主'},{人物ID:'npc_other',称呼:'脉主'}]}
  const {st,c,slot,commit,reload}=fixture(t,s)
  const id=projectFolio(slot().stat_data).people.find(x=>x.actor===han).actor
  await c.setFolio({chatId:'chat',slot:slot(),id,expectedHash:slot().remake_meta.statHash,operation:{type:'edit',fields:{favor:55}}})
  const delta=structuredClone(slot().remake_meta.memoryDelta)
  assert.match(JSON.stringify(slot().remake_meta.changes),/本局动态标记/)
  await commit([npc(id)])
  reload()
  const a=slot().stat_data,m=slot().remake_meta
  assert.equal(a.人物.韩映雪,undefined)
  assert.deepEqual(a.人物.另一位,other)
  assert.deepEqual(a.联络.上轮,[{人物ID:'npc_other',称呼:'脉主'}])
  assert.deepEqual(a.人物.厉无常.npc信息.离场结识,[{id:'npc_3',姓名:'林可'}])
  assert.deepEqual(a.presentNpcIds,[])
  assert.doesNotMatch(JSON.stringify([a,m.changes]),/本局动态标记|npc_fj_04_002/)
  assert.deepEqual(m.memoryDelta,delta)
  assert.equal(st.chat.at(-1).mes,'韩映雪在雪谷停下脚步。')
  assert.equal(m.revision,2)
  checkSnapshot(m)
  await backup(st.chat)
  await commit([stack(2)])
  reload()
  await backup(st.chat)
  assert.deepEqual(slot().remake_meta.memoryDelta,delta)
})

test('错量、错人、重复、选错类别、战斗和未结委托整批拒绝，不碰另一主人和官方能力',()=>{
  const s=seed()
  s.天地灵宝={来源:'官方开局',规则:2,标识:'gu',受蛊人:han}
  for(const t of [stack(0),stack(1.5),stack(8),{...stack(1),all:true},held('item',item),held('item','gu',{all:true}),
    {...stack(),ownerId:han},npc('player'),npc('韩映雪'),npc(han),held('puppet','乘风'),held('equip','toString'),
    held('beast','乘风',{quantity:1}),{kind:'relic',id:'gu'}]){
    const out=plan(s,t)
    assert.ok(!out.plan.canDelete&&out.plan.blockers.length,JSON.stringify(t))
    assert.equal(out.save,null)
  }
  assert.equal(plan(s,stack(1),stack(2)).save,null)
  assert.deepEqual(plan(s,stack(1)).save.天地灵宝,s.天地灵宝)
  for(const [patch,target] of [
    [{战况:{}},stack(2)],[{在途:{目的地:'剑麓'}},npc(han)],
    [{历练:{邀约:{人物ID:li,委托方:'同名者'}}},npc(li)],
    [{历练:{交物:{交物:[{类别:'物品',编号:item,数量:6}]}}},stack(2)],
    [{历练:{交剑:{交物:[{类别:'装备',编号:gear,数量:1}]}}},held('equip',gear)],
    [{联络:{在途:{人物ID:li}}},npc(li)]]){
    const a={...seed(),...patch},before=structuredClone(a)
    assert.equal(plan(a,held('beast','乘风'),target).save,null)
    assert.deepEqual(a,before)
  }
  const h=hero(s)
  h.持有.装备[gear].本源ID='本源1'
  assert.equal(plan(s,held('equip',gear)).save,null)
  assert.equal(h.持有.物品[item],7)
  const q={...seed(),历练:{邀约:{人物ID:li,委托方:'韩映雪'}}}
  assert.ok(plan(q,npc(han)).plan.ok)
})

test('角色、伙伴、任务、配方、保留展示、原始和未知引用保留定义，只清本次末份动态定义',()=>{
  for(const set of [
    s=>s.人物.韩映雪.持有.物品[item]=4,
    s=>s.人物.韩映雪.离体本源={装备:{物品ID:item}},
    s=>hero(s).持有.灵兽.乘风.关联材料=item,
    s=>s.历练={有奖:{奖品:[{物品ID:item}]}},
    s=>s.配方库={配方:{材料:[item]}},
    s=>s.保留展示={卡一:{材料:item}},
    s=>s.功法库.招式={材料:item},
    s=>hero(s).研读进度={[item]:true},
    s=>s.尚未知晓={[item]:1}]){
    const s=seed()
    set(s)
    assert.ok(plan(s,stack()).save.物品库[item],String(set))
  }
  const s=seed()
  assert.ok(plan(s,stack(6)).save.物品库[item])
  const panel={type:'items',rows:[{物品ID:item}]}
  for(const options of [{meta:{panels:{1:panel}}},{meta:{},panels:[panel]}])
    assert.ok(planFolioDelete(s,[stack()],options).save.物品库[item])
  s.物品库['物品/88']={名称:'无关'}
  const a=plan(s,stack(),held('item','沈青舟/随身1',{all:true})).save
  assert.equal(a.物品库[item],undefined)
  assert.ok(a.物品库['沈青舟/随身1']&&a.物品库['物品/88'])
})

test('旧雪谷、现行雪谷与自定义同行档都可删除后读回；未管理的缺人坏档仍拒绝',()=>{
  for(const schema of [undefined,1])for(const custom of [false,true]){
    const s=seed()
    if(custom)Object.assign(s,{玩家名:'沈青舟',开局:{故事:'试行',雪谷同行:true}})
    const old=encodeStat(s,schema)
    delete old.人物.厉无常
    assert.throws(()=>decodeStat(old,data,schema),/固定人物/)
    const deleted=plan(s,npc(li),npc(han)).save
    const packed=encodeStat(deleted,schema)
    const read=decodeStat(packed,data,schema)
    assert.deepEqual(Object.keys(read.人物),['沈青舟'])
    assert.equal(read.人物表模式,'本局')
    read.人物.冒名者=structuredClone(s.人物.韩映雪)
    assert.throws(()=>decodeStat(read,data,1),/身份错位/)
  }
})

test('死者删除后重遇从目录重建；已转手的异版定义、持有与旧档绝不覆盖',()=>{
  for(const [id,key] of [[li,'厉无常'],[han,'韩映雪']]){
    const s=seed(),p=s.人物[key],def=key+'/上装'
    p.寿元.年龄=p.寿元.寿命
    p.npc信息.外貌='旧档动态外貌'
    p.npc信息.好感度=-99
    p.持有.灵石=141414
    s.物品库[def].名称='前任改制的孤品'
    hero(s).持有.装备.旧物={...p.持有.装备[def]}
    delete p.持有.装备[def]
    delete p.战斗配装.装备栏.上装
    const registry=save=>createNpcRegistry({catalog:encounterCatalog(save,data,{name:'厉无常'}),save,seed:'重遇',
      outfit:summarizeOutfitAndWeapon,dead:x=>x.寿元.年龄>=x.寿元.寿命})
    assert.throws(()=>registry(s).execute('prepare_character',{id},s),/已故/)
    const a=plan(s,npc(id)).save
    assert.equal(a.人物[key],undefined)
    const r=registry(a)
    assert.equal(r.execute('get_character',{id},a).已登场,false)
    const fresh=r.execute('prepare_character',{id},a)
    assert.equal(fresh.已故,false)
    assert.equal(a.人物[key],undefined)
    installNpc(a,r.drafts.get(id))
    const restored=decodeStat(encodeStat(a,1),data,1)
    const n=restored.人物[key]
    assert.equal(n.人物ID,id)
    assert.notEqual(n.npc信息.外貌,'旧档动态外貌')
    assert.notEqual(n.npc信息.好感度,-99)
    assert.notEqual(n.持有.灵石,141414)
    const top=n.持有.装备[n.战斗配装.装备栏.上装].物品ID
    assert.notEqual(top,def)
    assert.notEqual(restored.物品库[top].名称,'前任改制的孤品')
    assert.equal(restored.物品库[hero(restored).持有.装备.旧物.物品ID].名称,'前任改制的孤品')
    assert.equal(s.人物[key].npc信息.外貌,'旧档动态外貌')
  }
})

test('保存失败、读取损坏、旧确认、数量及槽位变化、非本聊天、生成和待核全拒',async t=>{
  const {st,c,request,reload,slot}=fixture(t)
  const targets=[stack(3),held('equip',gear)]
  const q=request(targets),p=await c.previewFolioDelete(q)
  const commit=extra=>c.deleteFolio({...q,expectedPlanHash:p.planHash,...extra})
  const original=structuredClone(st.chat)
  await assert.rejects(commit({chatId:'other'}))
  await assert.rejects(commit({targets:[stack(2)]}),/计划/)
  await assert.rejects(commit({expectedPlanHash:undefined}),/预览/)
  await assert.rejects(commit({expectedHash:'old'}),/更新/)
  await assert.rejects(commit({targets:[stack(1),npc('player')]}),/主角/)
  st.isGenerating=()=>true
  await assert.rejects(commit({}),/回合/)
  st.isGenerating=()=>false
  slot().remake_pending={pending:true}
  await assert.rejects(commit({}))
  delete slot().remake_pending
  const v=hero(slot().stat_data)
  v.持有.物品[item]--
  await assert.rejects(commit({}))
  v.持有.物品[item]++
  v.战斗配装.装备栏.武器一='非原槽'
  await assert.rejects(commit({}))
  v.战斗配装.装备栏.武器一=gear
  assert.equal(st.writes,0)
  for(const save of [async()=>false,async()=>{throw Error('磁盘写入失败')},async()=>{hero(slot().stat_data).持有.物品[item]=99}]){
    st.saveChatConditional=save
    await assert.rejects(commit({}),/保存|写入/)
    assert.deepEqual(st.chat,original)
  }
  reload()
  assert.deepEqual(st.chat,original)
})

test('重复确认和点击并发最多一笔写盘，保留校录时地与境界的备份依据',async t=>{
  const {st,c,slot,request,reload}=fixture(t)
  await c.setFolio({chatId:'chat',slot:slot(),id:'player',expectedHash:slot().remake_meta.statHash,
    operation:{type:'edit',fields:{'time.year':7218,'bag.0.2':3}}})
  const q=request([stack()]),p=await c.previewFolioDelete(q)
  const submit=()=>c.deleteFolio({...q,expectedPlanHash:p.planHash})
  const results=await Promise.allSettled([submit(),submit()])
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(st.writes,2)
  reload()
  const changes=slot().remake_meta.changes
  assert.deepEqual(changes[0].fields.map(f=>f.path),['时地.时间'])
  assert.equal(changes.length,2)
  await backup(st.chat)
})

test('备份不能借删除绕开陌生历史知情人、修订来源及字段核对',async t=>{
  const {st,commit,reload,slot}=fixture(t)
  await commit([npc(han)])
  reload()
  const m=slot().remake_meta
  m.memoryDelta.newEvents[0].knownBy.push('unknown')
  const first=m.changes[0]
  m.statHash=stateHash(slot())
  const clean={...m,statHash:first.previousHash}
  bindSnapshot(clean,clean,clean.operationId)
  recordChange(m,clean,{id:'player',kind:'folio-delete',paths:['批量删除']},
    {批量删除:first.previousHash},{批量删除:first.fields[0].after.value})
  await assert.rejects(backup(st.chat))
  reload()
  slot().remake_meta.changes[0].fields[0].after.value.extra='伪造档案'
  await assert.rejects(backup(st.chat))
})

test('联络约期与未完成事务不能静默取消，既往重逢记录不妨碍删除，停用目录不能复补',()=>{
  const s=seed(),info=s.人物.韩映雪.npc信息
  const r=info.离场={状态:'离场',优先事务:{活动:'赶路',时长秒:60},累计秒:{赶路:59}}
  assert.match(plan(s,npc(han)).plan.blockers.join(''),/离场事务/)
  r.累计秒.赶路++
  r.联络={约期日:1}
  assert.match(plan(s,npc(han)).plan.blockers.join(''),/联络/)
  r.状态='重逢'
  const a=plan(s,npc(han)).save
  assert.ok(a)
  const local={...data,npcCatalog:data.npcCatalog.filter(x=>x.id!==han)}
  assert.equal(encounterCatalog(a,local,{}).some(x=>x.id===han),false)
  const protectedData={npcCatalog:[{preset:{物品库:{[item]:s.物品库[item]}}}]}
  const b=planFolioDelete(s,[stack()],{meta:{},sourceData:protectedData})
  assert.ok(b.save.物品库[item])
})

test('冷候选回热不带双快照，旧开发档缺候选 ID 时确认不跨对象，固定人物仍能保持缺席',async t=>{
  const {c,slot,request,commit,reload,st}=fixture(t)
  const v=slot()
  v.remake_gzip=await packJSON(JSON.stringify(v.stat_data))
  delete v.stat_data
  await commit([npc(li)])
  reload()
  assert.equal(slot().remake_gzip,undefined)
  assert.equal(slot().stat_data.人物.厉无常,undefined)
  await backup(st.chat)
  const bad=structuredClone(st.chat)
  const m=bad.at(-1).variables[0].remake_meta
  bindSnapshot(m,m,m.operationId)
  await assert.rejects(backup(bad),/人物表/)
  const old=slot(),legacy={}
  for(const k of ['floor','swipe','commitVersion','textHash','inputHash','memoryDelta','memoryParent','panels'])
    legacy[k]=old.remake_meta[k]
  old.stat_data=encodeStat(seed())
  old.remake_meta=legacy
  legacy.statHash=stateHash(old)
  const targets=[npc(li)],q=request(targets)
  const p=await c.previewFolioDelete(q)
  assert.ok(p.ok)
  st.chat.at(-1).variables[0]=structuredClone(old)
  await assert.rejects(c.deleteFolio({...request(targets),expectedPlanHash:p.planHash}),/计划/)
  await commit(targets)
  reload()
  assert.equal(hero(slot().stat_data).姓名,undefined)
  assert.equal(decodeStat(slot().stat_data,data).人物.厉无常,undefined)
})

test('末楼正文尚在快切、已换楼、身份未匹配或计划已过期时，不接受旧确认',async t=>{
  const {st,c,slot,request}=fixture(t)
  const q=request([stack()]),p=await c.previewFolioDelete(q)
  const last=st.chat.at(-1),submit=()=>c.deleteFolio({...q,expectedPlanHash:p.planHash})
  last.swipes[0]='尚未切换完成'
  await assert.rejects(submit(),/切换/)
  last.swipes[0]=last.mes
  st.chat.push({is_user:true,mes:'向前走。'})
  await assert.rejects(submit(),/候选/)
  st.chat.pop()
  const m=slot().remake_meta
  bindSnapshot(m,makeBinding(ref),randomUUID())
  await assert.rejects(submit(),/计划/)
  assert.equal(st.writes,0)
  assert.equal(hero(slot().stat_data).持有.物品[item],7)
})

test('大批量只清理本次孤立定义，编号前缀、嵌套复合引用和机巧功法不串项',()=>{
  const s=seed(),h=hero(s).持有,targets=[]
  for(let n=1;n<=1000;n++){
    const key='制造/'+n
    h.物品[key]=1
    s.物品库[key]={名称:'同名材料'}
    targets.push(held('item',key,{all:true}))
  }
  s.物品库['制造/1099']={名称:'未触及'}
  s.功法库['制造/机巧/1']={名称:'旧技'}
  s.功法库['制造/机巧/2']={名称:'共享技'}
  h.灵兽.乘风.技能=['制造/机巧/1','制造/机巧/2']
  s.人物.韩映雪.持有.功法.push('制造/机巧/2')
  targets.push(held('beast','乘风'))
  s.未知资料={复合:{'关联/制造/1000/详情':true}}
  const {save,plan:p}=plan(s,...targets)
  assert.ok(p.ok)
  assert.deepEqual(Object.keys(save.物品库).filter(k=>k.startsWith('制造/')),['制造/1000','制造/1099'])
  assert.equal(save.功法库['制造/机巧/1'],undefined)
  assert.ok(save.功法库['制造/机巧/2'])
  assert.equal(h.物品['制造/1'],1)
})

test('生成路人删除后无动态名册和孤立行装，转给主角的物品仍留，原姓名允许新 ID 再登场',()=>{
  const s=seed()
  const make=(save,seed)=>{
    const r=createNpcRegistry({catalog:data.npcCatalog,save,seed,outfit:summarizeOutfitAndWeapon,dead:()=>false})
    const x=r.execute('prepare_character',{create:{姓名:'赵行川',L:3,生平:['散修出身']}},save)
    installNpc(save,r.drafts.get(x.id))
    return x.id
  }
  const id=make(s,'删除测试')
  const p=s.人物.赵行川,shirt=p.战斗配装.装备栏.上装
  const sword=p.持有.装备[shirt]
  hero(s).持有.装备.受赠={...sword}
  p.npc信息.关系='前缘关系标记'
  const a=plan(s,npc(id)).save
  assert.equal(a.人物.赵行川,undefined)
  assert.doesNotMatch(JSON.stringify(a),/前缘关系标记/)
  assert.deepEqual(Object.keys(a.物品库).filter(k=>k.startsWith(id+'/')),[sword.物品ID])
  assert.deepEqual(Object.keys(a.功法库).filter(k=>k.startsWith(id+'/')),[])
  assert.equal(a.物品库[sword.物品ID].名称,s.物品库[sword.物品ID].名称)
  const next=make(a,'下一轮')
  assert.notEqual(next,id)
  assert.equal(decodeStat(a,data,1).人物.赵行川.人物ID,next)
  assert.notEqual(a.人物.赵行川.npc信息.关系,'前缘关系标记')
})
