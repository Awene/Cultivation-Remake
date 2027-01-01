import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import {createPlanDController,ensureExtensionSettings,isBoundSingleChat,SETTINGS_KEY} from './cultivation-remake/src/host-tt.mjs'
import {createLocalRecoveryStore} from './cultivation-remake/src/slice-session.mjs'
import {buildOpening,openingMessage} from './cultivation-remake/src/opening-state.mjs'
import {makeBinding,contentReference} from './cultivation-remake/src/snapshot.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {dataFiles,describeRelease} from './cultivation-remake/src/release-context.mjs'
import {readPreset,compatibility,approved,applyCompatibility} from './cultivation-remake/src/compatibility.mjs'
import {targetId,agentProfile,validateProfileRoute,bindStoryPayload,storyRoute} from './cultivation-remake/src/transport.mjs'
import {planningStatus,storyStatus,environment,entryReview} from './cultivation-remake/src/onboarding.mjs'
import {versionedEntry} from './cultivation-remake/src/entry-template.mjs'
import {meowSource,prepareMeow,presetName} from '../prototype/p0/meow.mjs'
import {hand,settle,select} from './qa-live/fixtures.mjs'

const data=Object.fromEntries(Object.entries(dataFiles).map(([key,file])=>[key,
  JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+file+'.json',import.meta.url),'utf8'))]))
const ref=await describeRelease(data)
const cli='TauriTavern 2.5.1'
const plug=(id,model)=>({id,mode:'cc',name:'同名',api:'custom',proxy:'None',model,preset:'预设'+id,
  'api-url':'https://'+id+'.invalid/v1','secret-id':'ref-'+id})
function sample(){
  const a=plug('agent','青云'),b=plug('writer','文心')
  const settings={show_thoughts:true,reasoning_effort:'high',temperature:0.32,top_p:0.83,
    frequency_penalty:0,presence_penalty:-0.1,messages:['禁止注入'],tools:'禁止注入',tool_choice:'禁止注入',
    custom_include_body:'禁止注入',prompts:[{content:'禁止注入'}],stream_openai:true}
  const m={profiles:[a,b],selectedProfile:b.id}
  const ctx={characterId:0,characters:[0,1].map(i=>({avatar:i+'.png',data:versionedEntry(ref)})),
    mainApi:'openai',getCurrentChatId:()=>'chat-'+ctx.characterId,onlineStatus:'online',
    extensionSettings:{connectionManager:m,disabledExtensions:['third-party/JS-Slash-Runner','third-party/ST-Prompt-Template']},
    chatCompletionSettings:{chat_completion_source:'custom',custom_url:b['api-url'],custom_model:b.model,
      show_thoughts:false,reasoning_effort:'low',prompts:[],prompt_order:[]},
    ConnectionManagerRequestService:{sendRequest(){assert.fail('意外调用')},validateProfile:p=>({selected:'openai',source:p.api})},
    getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>b.preset,
      getCompletionPresetByName:name=>name===a.preset?settings:undefined})}
  return {ctx,a,b,m,settings}
}
function fixture(t){
  const s=sample(),{ctx,a,b,m}=s
  const start=()=>openingMessage(buildOpening(data,{...presetChoices(0),name:'柳听雪'}),'本格修仙',
    makeBinding(contentReference(data,'plan-d-v0.1.0'),null,'opening'))
  const cfg=Object.assign(ensureExtensionSettings(ctx),{profileId:a.id,storyProfileId:b.id,disableThinking:true})
  const bus=new EventEmitter(),input={},calls=[],queue=[]
  const st={chat:[start()],event_types:new Proxy({},{get:(_,key)=>key}),eventSource:bus,async saveChatConditional(){}}
  const records=new Map()
  const recoveryStore=createLocalRecoveryStore({getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)})
  const orig=globalThis.SillyTavern,doc=globalThis.document
  globalThis.SillyTavern={getContext:()=>ctx}
  globalThis.document={querySelector:key=>key==='#send_textarea'?input:{}}
  t.after(()=>{globalThis.SillyTavern=orig;globalThis.document=doc})
  ctx.ConnectionManagerRequestService.sendRequest=async(id,messages,max,options,args)=>{
    const profile=m.profiles.find(p=>p.id===id)
    calls.push({id,endpoint:profile['api-url'],secret:profile['secret-id'],max,options,args,messages})
    await s.duringAgent?.(options.signal)
    return answer()
  }
  function answer(){
    const [name,data]=queue.shift()
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{
      id:'result-'+calls.length,type:'function',function:{name,arguments:JSON.stringify(data)}}]}}]}
  }
  ctx.ChatCompletionService={processRequest:async(payload,opts,extract,signal)=>{
    assert.deepEqual(opts,{})
    assert.equal(extract,false)
    calls.push(payload)
    await s.duringAgent?.(signal)
    return answer()
  }}
  st.Generate=async(_,options)=>{
    const payload={model:b.model,chat_completion_source:b.api,custom_url:b['api-url'],include_reasoning:false,reasoning_effort:'low',
      messages:[{role:'system',content:'正文专用文风'},{role:'user',content:input.value}]}
    s.beforeWriter?.(payload)
    bus.emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    if(options.signal.aborted)throw Error('取消')
    calls.push(payload)
    const mes='你停下脚步。<story_end/>'
    st.chat.push({is_user:true,mes:input.value},{mes,swipe_id:0,swipes:[mes]})
    bus.emit('MESSAGE_RECEIVED',st.chat.length-1,'normal')
    return mes
  }
  const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore})
  return Object.assign(s,{st,cfg,calls,controller,bus,start,async run(...steps){
    queue.push(select(),...steps,hand(),settle())
    await controller.syncOwner()
    return controller.runFullTurn('停一下。')
  }})
}

test('首次安装、旧版关闭和显式清空分开。仅旧版且可核实才接续当前正文插头',()=>{
  const {ctx,a,b}=sample(),e=ctx.extensionSettings
  const fresh=ensureExtensionSettings(ctx)
  assert.equal(fresh.allowNsfw,true)
  assert.equal(fresh.storyProfileId,'')
  assert.equal(planningStatus(ctx).code,'ROUTE_NOT_SELECTED')
  assert.equal(storyStatus(ctx).code,'ROUTE_NOT_SELECTED')
  e[SETTINGS_KEY]={profileId:a.id,allowNsfw:false,autoChapters:false}
  const migrated=ensureExtensionSettings(ctx)
  assert.deepEqual(migrated,{profileId:a.id,storyProfileId:b.id,allowNsfw:false,autoChapters:false})
  migrated.storyProfileId=''
  assert.equal(ensureExtensionSettings(ctx).storyProfileId,'')
  delete migrated.storyProfileId
  ctx.chatCompletionSettings.custom_url='https://different.invalid'
  assert.equal(ensureExtensionSettings(ctx).storyProfileId,'')
  assert.ok(isBoundSingleChat(ctx))
  migrated.boundCharacters={'0.png':false}
  assert.ok(!isBoundSingleChat(ctx))
  ctx.characterId=1
  assert.ok(isBoundSingleChat(ctx))
})

test('两张官方卡、两条聊天，两个不同 custom 插头。可选扩展停用，正文保持原生预设，Agent 仅携带生成标量与工具',async t=>{
  const f=fixture(t),{ctx,a,b,m,settings,calls,st,bus}=f
  const before=JSON.stringify([m,settings,ctx.chatCompletionSettings])
  const firstChat=st.chat
  for(const i of [0,1]){
    if(i){
      ctx.characterId=i
      st.chat=[f.start()]
      bus.emit('CHAT_CHANGED')
    }
    const r=await f.run()
    assert.ok(r.ok,r.result?.error)
    const batch=calls.slice(i*4)
    assert.equal(batch.length,4)
    const writer=batch[2]
    assert.equal(writer.custom_url,b['api-url'])
    assert.equal(writer.secret_id,b['secret-id'])
    assert.equal(writer.reasoning_effort,'low')
    assert.equal(writer.include_reasoning,false)
    assert.equal(writer.messages[0].content,'正文专用文风')
    assert.match(writer.messages[1].content,/<story_end\/>/)
    for(const c of [batch[0],batch[1],batch[3]]){
      assert.equal(c.id,a.id)
      assert.equal(c.endpoint,a['api-url'])
      assert.equal(c.secret,a['secret-id'])
      assert.equal(c.options.includePreset,false)
      assert.equal(c.options.includeInstruct,false)
      assert.equal(c.options.stream,false)
      assert.equal(c.args.include_reasoning,true)
      assert.equal(c.args.reasoning_effort,'high')
      assert.equal(c.args.temperature,.32)
      assert.equal(c.args.frequency_penalty,0)
      assert.equal(c.args.presence_penalty,-.1)
      assert.equal(c.args.top_p,.83)
      assert.ok(c.args.tools.length)
      assert.equal(c.args.tool_choice,'auto')
      assert.doesNotMatch(JSON.stringify([c.messages,c.args]),/正文专用文风|禁止注入|ref-agent|ref-writer|\.invalid/)
    }
    assert.equal(JSON.stringify([m,settings,ctx.chatCompletionSettings]),before)
  }
  assert.equal(firstChat.length,3)
  assert.equal(st.chat.length,3)
  assert.notEqual(firstChat[2].variables[0].remake_meta.operationId,st.chat[2].variables[0].remake_meta.operationId)
})

test('无插头、重复 ID、缺少独立凭据、当前连接不符均在规划前拒绝。错误提供配置位置',async t=>{
  const f=fixture(t),{ctx,m,a,b,cfg}=f
  const reject=code=>assert.rejects(f.run(),err=>err.code===code&&err.detail.page==='models')
  cfg.profileId=''
  await reject('ROUTE_NOT_SELECTED')
  cfg.profileId=a.id
  cfg.storyProfileId=''
  await reject('ROUTE_NOT_SELECTED')
  cfg.storyProfileId=b.id
  m.profiles.push({...a})
  await reject('ROUTE_PROFILE_MISSING')
  m.profiles.pop()
  for(const p of [a,b]){
    const saved=p['secret-id']
    delete p['secret-id']
    await reject('ROUTE_MISSING_SECRET_ID')
    p['secret-id']=saved
  }
  a.proxy='未知代理'
  await reject('ROUTE_PROXY')
  a.proxy='None'
  m.selectedProfile=a.id
  await reject('ROUTE_STORY_INACTIVE')
  m.selectedProfile=b.id
  ctx.chatCompletionSettings.secret_id=a['secret-id']
  await reject('ROUTE_STORY_MISMATCH')
  delete ctx.chatCompletionSettings.secret_id
  ctx.getPresetManager=()=>({getSelectedPresetName:()=>'其它预设',getCompletionPresetByName:()=>({})})
  assert.equal(storyRoute(ctx,b.id).model,b.model)
  ctx.extensionSettings.disabledExtensions.push('connection-manager')
  await reject('NO_HOST_TRANSPORT')
  assert.equal(f.calls.length,0)
})
test('切换插头时立即取消 Agent，丢弃迟到回包，不进入正文或下一条聊天',async t=>{
  const f=fixture(t)
  let signal
  f.duringAgent=sig=>{signal=sig;f.m.selectedProfile=f.a.id;f.bus.emit('CONNECTION_PROFILE_LOADED')}
  await assert.rejects(f.run(),{code:'ABORTED'})
  assert.equal(signal.aborted,true)
  assert.equal(f.calls.length,1)
  assert.equal(f.st.chat.length,1)
})
test('正文实际请求的模型、端点、认证和附加头均须匹配，拒绝错误回退',async t=>{
  const f=fixture(t),route=storyRoute(f.ctx,f.b.id)
  const base={chat_completion_source:'custom',model:f.b.model,custom_url:f.b['api-url']}
  for(const bad of [{model:'其他'},{custom_url:f.a['api-url']},{secret_id:f.a['secret-id']},{custom_include_headers:'x-fixture: test'}])
    assert.throws(()=>bindStoryPayload({...base,...bad},route),{code:'ROUTE_STORY_MISMATCH'})
  f.beforeWriter=p=>{p.secret_id=f.a['secret-id']}
  await assert.rejects(f.run(),{code:'ROUTE_STORY_MISMATCH'})
  const state=f.controller.turnStatus()
  assert.equal(state.phase,'write')
  assert.equal(state.connection,false)
  assert.match(state.text,/正文模型/)
  assert.doesNotMatch(state.text,/ref-agent|ref-writer/)
  assert.equal(f.calls.length,2)
})
test('正文的本轮输入被替换时不发送，避免遗漏所选插头的认证',async t=>{
  const f=fixture(t)
  f.beforeWriter=p=>{p.type='normal';p.messages.at(-1).content='预设替换后的输入'}
  await assert.rejects(f.run(),{code:'ROUTE_STORY_INPUT'})
  assert.equal(f.controller.turnStatus().connection,false)
  assert.match(f.controller.turnStatus().text,/本轮输入/)
  assert.equal(f.calls.length,2)
  assert.equal(f.st.chat.length,1)
})
test('明确关思考、自动强度、无预设、预设丢失与插头参数变化',()=>{
  const {ctx,a,settings}=sample()
  const route=()=>validateProfileRoute(agentProfile(ctx,a.id))
  const before=route()
  settings.show_thoughts=false
  settings.reasoning_effort='auto'
  const next=route()
  assert.notEqual(before.fingerprint,next.fingerprint)
  assert.equal(next.parameters.include_reasoning,false)
  assert.ok(!Object.hasOwn(next.parameters,'reasoning_effort'))
  delete a.preset
  assert.deepEqual(route().parameters,{})
  a.preset='已删除'
  ctx.getPresetManager=()=>null
  assert.deepEqual(route().parameters,{})
})

test('作者记录核对实际预设、旧特征码、TT 版本及正式规则。改动正文或占位顺序后拒绝，旧码相同仍不放行',async()=>{
  for(const adapted of [false,true]){
    const {ctx}=sample(),name=adapted?presetName:presetName.slice(0,-3)
    const o=ctx.chatCompletionSettings=adapted?prepareMeow():JSON.parse(readFileSync(meowSource,'utf8').replace(/^\uFEFF/,''))
    ctx.getPresetManager=()=>({apiId:'openai',getSelectedPresetName:()=>name,readPresetExtensionField:()=>o.extensions?.regex_scripts})
    const inspect=(r=ref,hostVersion=cli)=>compatibility(ctx,r,approved,{hostVersion})
    const {preset,rule,warnings}=inspect()
    assert.equal(preset.legacyVersion,adapted?'07a1a508e8a445d3':'005dc67bb6dd5f4b')
    assert.equal(preset.version,adapted?'dacf58b8ae3de846':'54c864a7547f8e0f')
    assert.ok(rule?.promptSwitches)
    assert.equal(warnings.length,adapted?0:3)
    await assert.rejects(applyCompatibility(inspect,{cardOnly:true}))
    assert.ok(inspect(await describeRelease(data,{implementation:'next'})).rule)
    assert.equal(inspect({...ref,rulesVersion:'other'}).rule,null)
    assert.equal(inspect(ref,'TauriTavern 2.5.2').rule,null)
    const order=o.prompt_order.find(g=>g.character_id===100001).order
    const item=order.find(x=>x.identifier==='enhanceDefinitions')
    item.enabled=!item.enabled
    assert.ok(inspect().rule)
    assert.equal(inspect().warnings.length,adapted?1:2)
    const target=o.prompts.find(p=>p.identifier===item.identifier)
    target.content+='!'
    assert.equal(readPreset(ctx).legacyVersion,preset.legacyVersion)
    assert.equal(inspect().rule,null)
    target.content=target.content.slice(0,-1)
    const marker=order.findIndex(x=>x.identifier==='chatHistory')
    assert.ok(marker>=0)
    order.unshift(order.splice(marker,1)[0])
    assert.equal(inspect().rule,null)
  }
})
test('TT 2.5.1 加入三个空占位后仍核对调整依据，位置、内容或角色不符则拒绝',()=>{
  for(const adapted of [false,true]){
    const {ctx}=sample(),name=adapted?presetName:presetName.slice(0,-3)
    const o=ctx.chatCompletionSettings=adapted?prepareMeow():JSON.parse(readFileSync(meowSource,'utf8').replace(/^\uFEFF/,''))
    ctx.getPresetManager=()=>({apiId:'openai',getSelectedPresetName:()=>name,readPresetExtensionField:()=>o.extensions?.regex_scripts})
    const order=o.prompt_order.find(g=>g.character_id===100001).order
    for(const [at,identifier,role] of [[1,'agentSystemPrompt','system'],[17,'agentTask','user'],[56,'agentResults','system']]){
      o.prompts.push({identifier,role,system_prompt:true,marker:true,content:''})
      order.splice(at,0,{identifier,enabled:true})
    }
    const check=()=>compatibility(ctx,ref,approved,{hostVersion:cli})
    const {preset,rule,warnings}=check()
    assert.equal(preset.structure,'b651a73a20e823c4')
    assert.equal(rule?.promptSwitches,true)
    assert.equal(warnings.length,adapted?0:3)
    const rows=Object.fromEntries(environment({ctx,hostVersion:cli,releases:{describe:()=>ref},snapshot:{bound:true,ref}}).rows)
    assert.doesNotMatch(rows.新局版本,/plan-d/i)
    const marker=o.prompts.at(-1)
    marker.role='assistant'
    assert.equal(check().rule,null)
    marker.role='system'
    marker.content='!'
    assert.equal(check().rule,null)
    marker.content=''
    order.unshift(order.pop())
    assert.equal(check().rule,null)
  }
})

test('停用可选插件和无冲突记录如实显示。导入前重核两条路由，报告不带密钥或端点',()=>{
  const {ctx,a,b}=sample()
  Object.assign(ensureExtensionSettings(ctx),{profileId:a.id,storyProfileId:b.id})
  const input={ctx,hostVersion:cli,releases:{describe:()=>ref},snapshot:{bound:true,ref}}
  const report=environment(input),rows=Object.fromEntries(report.rows)
  for(const name of ['提示词模板','酒馆助手'])assert.match(rows[name],/已停用.*可选/)
  assert.match(rows.插件冲突,/尚无已核实/)
  assert.equal(report.blocked,undefined)
  assert.doesNotMatch(JSON.stringify(report),/ref-agent|ref-writer|\.invalid|禁止注入/)
  const before=entryReview(input)
  b['secret-id']='replacement'
  assert.notEqual(entryReview(input).revision,before.revision)
  ctx.extensionSettings.disabledExtensions=[]
  ctx.getExtensionManifest=name=>name==='JS-Slash-Runner'?{version:'1.2.3'}:null
  const next=Object.fromEntries(environment(input).rows)
  assert.match(next.酒馆助手,/未被停用.*1\.2\.3/)
  assert.match(next.提示词模板,/未检测到/)
})

const modelTarget=p=>({id:p.id,kind:'tauritavern.modelTarget',schemaVersion:1,name:p.name,mode:'cc',
  api:p.api,model:p.model,'api-url':p['api-url'],secretRef:{key:'api_key_custom',id:p['secret-id']},adapterHints:{}})
test('两组同名同 ID，模型直走原生聊天补全。配置 A、当前预设 B，保留 B 与工具协议',async t=>{
  const f=fixture(t),{a,b,cfg,m,ctx,calls}=f
  m.modelTargets=[modelTarget(a),modelTarget(b)]
  a['api-url']='https://another.invalid'
  a['secret-id']='other'
  b.preset='A'
  ctx.getPresetManager=()=>({getSelectedPresetName:()=>'B'})
  m.selectedItem={kind:'modelTarget',id:b.id}
  m.selectedProfile=null
  cfg.profileId=targetId(a.id)
  cfg.storyProfileId=targetId(b.id)
  const before=JSON.stringify(m)
  assert.equal((await f.run()).ok,true)
  assert.equal(JSON.stringify(m),before)
  for(const i of [0,1,3]){
    const p=calls[i]
    assert.equal(p.secret_id,'ref-agent')
    assert.equal(p.custom_url,'https://agent.invalid/v1')
    assert.equal(p.custom_api_format,'openai_compat')
    assert.equal(p.tool_choice,'auto')
    assert.ok(p.tools.length)
    assert.equal(p.stream,false)
    assert.equal(p.include_reasoning,undefined)
    assert.doesNotMatch(JSON.stringify(p.messages),/正文专用文风|ref-writer|ref-agent/)
  }
  assert.equal(calls[2].secret_id,'ref-writer')
  assert.equal(calls[2].messages[0].content,'正文专用文风')
  assert.equal(calls.length,4)
  // 同路由的另一个原生资源，不要求选中编号相同。
  assert.equal(storyRoute(ctx,b.id).secretId,'ref-writer')
})
for(const group of ['模型','连接配置'])test('DeepSeek 原生模型与配置文件仅回送同一工具轮的思考字段 · '+group,async t=>{
  const f=fixture(t),{ctx,cfg,a,b,m,calls,controller,st}=f
  a.model='deepseek-flash'
  const target=group==='模型'
  if(target){
    m.modelTargets=[modelTarget(a)]
    cfg.profileId=targetId(a.id)
  }
  const service=target?ctx.ChatCompletionService:ctx.ConnectionManagerRequestService
  const method=target?'processRequest':'sendRequest',send=service[method]
  const marker='仅同轮工具调用需要的合成推理'
  service[method]=async(...args)=>{
    const result=await send(...args)
    result.choices[0].message.reasoning_content=marker
    return result
  }
  // 初选后正式规划从空历史起步。只有后续补选的工具回合需要带回思考字段。
  assert.ok((await f.run(select('物品交易'))).ok)
  assert.equal(calls.length,5)
  for(const i of [0,1,2,4]){
    const p=calls[i],args=target?p:p.args
    assert.equal(target?p.max_tokens:p.max,i===0?2400:8192)
    assert.equal(args.tool_choice,'auto')
    assert.equal(args.include_reasoning,target?undefined:true)
    assert.equal(p.messages.find(x=>x.role==='assistant'&&x.tool_calls)?.reasoning_content,i===2?marker:undefined)
    assert.doesNotMatch(JSON.stringify(p.messages),/正文专用文风|ref-writer/)
  }
  assert.equal(calls[3].model,b.model)
  assert.equal(JSON.stringify([calls[3],st.chat,controller.getDiagnostics()]).includes(marker),false)
})

test('Flash 思考耗尽输出时明确暂停，保留行动且不回显思考原文',async t=>{
  const f=fixture(t),{ctx,a,m,cfg,calls,controller,st}=f
  a.model='deepseek-flash'
  m.modelTargets=[modelTarget(a)]
  cfg.profileId=targetId(a.id)
  const send=ctx.ChatCompletionService.processRequest
  ctx.ChatCompletionService.processRequest=async(...params)=>{
    const raw=await send(...params)
    if(calls.length!==2)return raw
    const max=params[0].max_tokens
    return {choices:[{finish_reason:'length',message:{role:'assistant',content:'',reasoning_content:'不可展示'}}],
      usage:{completion_tokens:max,completion_tokens_details:{reasoning_tokens:max}}}
  }
  const result=await f.run()
  assert.equal(result.result.status,'PAUSED_NO_TERMINAL_TOOL')
  assert.deepEqual(calls.map(p=>p.max_tokens),[2400,8192])
  assert.match(controller.turnStatus().text,/思考用尽.*未生成正文/)
  assert.equal(st.chat.length,1)
  assert.doesNotMatch(JSON.stringify([controller.turnStatus(),controller.getDiagnostics(),result]),/不可展示/)
})

for(const [model,enabled] of [['deepseek-flash',false],['其他模型',true]])
test('保留非思考 Flash 及其他模型既有工具输出上限 · '+model,async t=>{
  const f=fixture(t)
  f.a.model=model
  f.settings.show_thoughts=enabled
  assert.ok((await f.run()).ok)
  assert.deepEqual(f.calls.filter(x=>x.args).map(x=>x.max),[enabled?2400:384,2400,1400])
})

test('实际相同路由允许手动选模型。相同地址和模型但密钥不同、手动换模型或服务地址均中止',()=>{
  const {ctx,a,b,m}=sample(),o=ctx.chatCompletionSettings
  const target=modelTarget(b)
  target['custom-api-format']='openai_compat'
  m.modelTargets=[target]
  m.selectedItem=null
  m.selectedProfile=null
  ctx.secretReferences={api_key_custom:[{id:b['secret-id'],active:true},{id:a['secret-id'],active:false}]}
  const inspect=()=>storyRoute(ctx,targetId(b.id))
  assert.equal(inspect().secretId,b['secret-id'])
  ctx.secretReferences.api_key_custom.forEach(x=>x.active=!x.active)
  assert.throws(inspect,{code:'ROUTE_STORY_MISMATCH'})
  ctx.secretReferences.api_key_custom.forEach(x=>x.active=!x.active)
  for(const key of ['custom_url','custom_model','custom_api_format']){
    const v=o[key]
    o[key]='其他'
    assert.throws(inspect,{code:'ROUTE_STORY_MISMATCH'})
    o[key]=v
  }
  target.secretRef.key='api_key_openai'
  assert.throws(inspect,{code:'ROUTE_MISSING_SECRET_ID'})
})
test('模型目标不当作同 ID 的完整配置，不支持的类型、重复 ID、格式及工具接口可读阻断',async t=>{
  const {ctx,a,m,cfg,run,calls}=fixture(t)
  cfg.profileId=targetId(a.id)
  const p=modelTarget(a)
  m.modelTargets=[p]
  for(const [key,value,code] of [['mode','tc','ROUTE_INVALID_MODE'],['schemaVersion',2,'ROUTE_INVALID_MODE'],
      ['kind','profile','ROUTE_INVALID_MODE'],['api-url','','ROUTE_MISSING_URL'],
      ['custom-api-format','claude_messages','ROUTE_TOOL_FORMAT'],['secretRef',null,'ROUTE_MISSING_SECRET_ID']]){
    const prev=p[key]
    p[key]=value
    await assert.rejects(run(),{code})
    p[key]=prev
  }
  m.modelTargets.push({...p})
  await assert.rejects(run(),{code:'ROUTE_PROFILE_MISSING'})
  m.modelTargets.pop()
  delete ctx.ChatCompletionService
  await assert.rejects(run(),{code:'NO_HOST_TRANSPORT'})
  m.modelTargets=[]
  await assert.rejects(run(),{code:'ROUTE_PROFILE_MISSING'})
  assert.equal(calls.length,0)
})
test('模型更新事件取消进行中的工具请求，不能进入正文或重复结算',async t=>{
  const f=fixture(t)
  f.cfg.profileId=targetId(f.a.id)
  f.m.modelTargets=[modelTarget(f.a)]
  f.duringAgent=signal=>{
    f.bus.emit('MODEL_TARGET_UPDATED')
    assert.ok(signal.aborted)
  }
  await assert.rejects(f.run(),{code:'ABORTED'})
  assert.equal(f.calls.length,1)
  assert.equal(f.st.chat.length,1)
})
