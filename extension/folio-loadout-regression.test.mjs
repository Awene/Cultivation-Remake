import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createPlanDController } from './cultivation-remake/src/host-tt.mjs'
import { createLocalRecoveryStore } from './cultivation-remake/src/slice-session.mjs'
import { stateHash } from './cultivation-remake/src/opening-state.mjs'
import { bindSnapshot } from './cultivation-remake/src/snapshot.mjs'
import { projectFolio } from './cultivation-remake/src/folio.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const han='npc_fj_04_002'

// 模拟 TT 的消息与模型回调。人物志写回、候选校验、规划、战斗和结算使用真实控制器。
function fixture(t){
  const file=join(tmpdir(),'remake-loadout-'+randomUUID()+'.json')
  writeFileSync(file,'[]',{flag:'wx'})
  t.after(()=>unlinkSync(file))
  const bus=new EventEmitter(),events=new Proxy({},{get:(_,key)=>String(key)})
  const input={value:''},queue=[],requests=[]
  let story=''
  const st={chat:[{mes:'初始剧情'}],event_types:events,eventSource:bus,
    async saveChatConditional(){writeFileSync(file,JSON.stringify(st.chat))},
    async Generate(){
      bus.emit(events.CHAT_COMPLETION_SETTINGS_READY,{chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input.value}]})
      const mes=story+'<story_end/>'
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
  const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore})
  const slot=()=>st.chat.at(-1).variables[st.chat.at(-1).swipe_id]
  const edit=operation=>controller.setFolio({chatId:'chat',slot:slot(),id:'player',expectedHash:slot().remake_meta.statHash,operation})
  const reload=()=>{st.chat=JSON.parse(readFileSync(file,'utf8'))}
  async function turn(mode='停步'){
    const fight=mode!=='停步'
    queue.push(['load_tool_groups',{groups:fight?['战斗搜刮']:[]}])
    if(mode==='停战'){
      queue.push(['advance_battle',{event:'停战'}])
    }else if(fight){
      const ids=['player',han]
      queue.push(['create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))}],
        ['advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))}])
    }
    const summary=mode==='停战'?'我与韩映雪停战。':fight?'我与韩映雪切磋，一合未分胜负。':'韩映雪在雪谷停下脚步。'
    story=summary+(fight?'<panel id="1"/>':'')
    queue.push(['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han}]},
      beats:[{order:1,summary,...(fight?{panelId:'1'}:{})}],stopAt:'等待下一步'}],['submit_settlement',{verdict:'OK'}])
    const result=await controller.runFullTurn(mode==='停战'?'停战。':fight?'我与韩映雪切磋一合。':'我停下脚步。')
    assert.ok(result.ok,JSON.stringify(result))
    assert.equal(queue.length,0)
    reload()
  }
  return {st,input,requests,turn,slot,edit,reload}
}

test('人物志战外换装备、运转心法、换灵兽不走输入框，重读后下一战按实际配置入场，交锋中拒绝直接换装',async t=>{
  const {st,input,requests,turn,slot,edit,reload}=fixture(t)
  await turn()
  // 仅为雪谷样本补齐第二套持有。所有实际配置变更都必须经过 setFolio。
  const save=slot().stat_data,p=save.人物.沈青舟,m=slot().remake_meta
  p.持有.装备.备用剑=structuredClone(p.持有.装备['沈青舟/武器一'])
  save.功法库.备用心法={...save.功法库['沈青舟/心法'],名称:'备用心法'}
  p.持有.功法.push('备用心法')
  p.持有.灵兽.逐月=structuredClone(p.持有.灵兽.乘风)
  m.statHash=stateHash(slot())
  bindSnapshot(m,m,m.operationId)
  const operations=[
    {type:'equipment',slot:'武器一',id:'备用剑'},
    {type:'move',id:'备用心法',enabled:true},
    {type:'partner',kind:'灵兽',beast:'逐月'}
  ]
  const count=requests.length,texts=st.chat.map(x=>x.mes)
  input.value='保留这段还未发出的草稿。'
  for(const op of operations){
    const before=slot().remake_meta.statHash
    await edit(op)
    reload()
    assert.equal(stateHash(slot()),slot().remake_meta.statHash)
    assert.notEqual(slot().remake_meta.statHash,before)
    assert.equal(slot().remake_meta.commitVersion,m.commitVersion)
    assert.equal(slot().remake_meta.candidateId,m.candidateId)
    assert.equal(input.value,'保留这段还未发出的草稿。')
    assert.deepEqual(st.chat.map(x=>x.mes),texts)
    assert.equal(requests.length,count)
  }
  const before=slot().stat_data,hero=projectFolio(before).people[0]
  assert.deepEqual(before.时间,save.时间)
  assert.equal(hero.gear[0][5].id,'备用剑')
  assert.equal(hero.运转功法.心法,'备用心法')
  assert.equal(hero.出战配置.名称,'逐月')
  await turn('切磋')
  const active=slot().stat_data,combat=active.战况.参战
  assert.equal(combat.沈青舟.装备栏.武器一,'备用剑')
  assert.equal(active.人物.沈青舟.运转功法.心法,'备用心法')
  assert.equal(combat.沈青舟.当前出战,'逐月')
  assert.equal(combat.逐月.阵营,combat.沈青舟.阵营)
  assert.equal(combat.乘风,undefined)
  const committed=structuredClone(st.chat),after=requests.length
  input.value='不要覆盖战内草稿。'
  for(const op of [{...operations[0],remove:true},{...operations[1],enabled:false},{type:'partner',kind:'收回'}])
    await assert.rejects(edit(op),/交锋中/)
  assert.equal(requests.length,after)
  assert.equal(input.value,'不要覆盖战内草稿。')
  assert.deepEqual(st.chat,committed)
  reload()
  assert.deepEqual(st.chat,committed)
})

test('停战后卸装、停运、收回不改变上一战的楼层，重读后再开战不继承旧配置',async t=>{
  const {st,requests,turn,slot,edit,reload}=fixture(t)
  await turn()
  await turn('切磋')
  const floor=st.chat.length-1,first=structuredClone(slot())
  assert.equal(first.stat_data.战况.参战.沈青舟.当前出战,'乘风')
  assert.equal(first.stat_data.战况.参战.沈青舟.装备栏.武器一,'沈青舟/武器一')
  assert.equal(first.stat_data.人物.沈青舟.运转功法.心法,'沈青舟/心法')
  await turn('停战')
  assert.ok(!slot().stat_data.战况)
  const count=requests.length
  await edit({type:'equipment',slot:'武器一',id:'沈青舟/武器一',remove:true})
  await edit({type:'move',id:'沈青舟/心法',enabled:false})
  await edit({type:'partner',kind:'收回'})
  assert.equal(requests.length,count)
  reload()
  assert.deepEqual(st.chat[floor].variables[0],first)
  await turn('切磋')
  const current=slot().stat_data,team=current.战况.参战
  assert.equal(team.沈青舟.装备栏.武器一,undefined)
  assert.equal(current.人物.沈青舟.运转功法.心法,null)
  assert.equal(team.沈青舟.当前出战,undefined)
  assert.equal(team.乘风,undefined)
  assert.ok(current.人物.沈青舟.持有.装备['沈青舟/武器一'])
  assert.ok(current.人物.沈青舟.持有.功法.includes('沈青舟/心法'))
  assert.ok(current.人物.沈青舟.持有.灵兽.乘风)
  assert.deepEqual(st.chat[floor].variables[0],first)
})
