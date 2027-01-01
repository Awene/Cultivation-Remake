import test from 'node:test'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prepareMeow,meowSource,presetName} from '../prototype/p0/meow.mjs'
import {presetReview,saveSwitches} from './cultivation-remake/src/preset-changes.mjs'
import {prepareAnalysis,analyzeOnce} from './cultivation-remake/src/compatibility.mjs'

const hash='1'.repeat(64)
const ref={manifestHash:hash,releaseId:'official/'+hash,saveSchema:1,rulesVersion:'plan-d-v0.1.0'}
const opts={hostVersion:'TauriTavern 2.5.1'}
const sample=()=>({function_calling:true,temperature:.3,custom_model:'旧模型',
  prompt_order:[{character_id:100001,order:[{identifier:'x',enabled:true},{identifier:'y',enabled:true}]}],
  prompts:[{identifier:'x',name:'添加选项',content:'正文后写选项。'},{identifier:'y',name:'人称',content:'不发送这项。'}]})
function fixture(name='合成',input=sample()){
  const saved=structuredClone(input),live=structuredClone(input),calls=[],writes=[]
  const state={name},manager={apiId:'openai',getSelectedPresetName:()=>state.name,
    getCompletionPresetByName:id=>id===name?saved:undefined,
    readPresetExtensionField:()=>live.extensions?.regex_scripts,
    async savePreset(id,value,options){
      assert.equal(id,name)
      assert.deepEqual(options,{skipUpdate:true})
      await state.save?.()
      writes.push(structuredClone(value))
    }}
  const target={id:'same',name:'合成',kind:'tauritavern.modelTarget',mode:'cc',schemaVersion:1,
    api:'custom',model:'agent','api-url':'https://example.invalid',secretRef:{id:'ref',key:'api_key_custom'}}
  const ctx={mainApi:'openai',chatCompletionSettings:live,characterId:0,getCurrentChatId:()=>'合成聊天',
    chat:[{mes:'不得携带的正文'}],characters:[{data:{extensions:{private:'不得携带的档案'}}}],
    getPresetManager:()=>manager,extensionSettings:{cultivationRemakePlanD:{profileId:'modelTarget:same'},
      connectionManager:{modelTargets:[target]}},
    ChatCompletionService:{async processRequest(p,options,extract,signal){
      calls.push(structuredClone(p))
      assert.deepEqual(options,{})
      assert.equal(extract,false)
      assert.ok(signal)
      return {choices:[{message:{content:JSON.stringify(await state.answer())}}]}
    }}}
  const review=answer=>presetReview(ctx,ref,opts,answer)
  const apply=(r,ids,undo=false)=>saveSwitches(()=>ctx,r,ids,{undo})
  const plan=()=>prepareAnalysis(ctx,'modelTarget:same',[{id:'prompt/x',body:'正文后写选项。'}])
  const ask=(q=plan())=>analyzeOnce(()=>ctx,q)
  return {ctx,manager,saved,live,calls,writes,state,target,review,apply,plan,ask}
}
const valid={id:'prompt/x',建议:'建议关闭',理由:'避免追加选项',影响:'不再生成选项'}
test('两版授权预设逐项核实，批量修改只动指定开关。原样撤销，旧授权不能重用',async()=>{
  for(const adapted of [false,true]){
    const source=adapted?prepareMeow():JSON.parse(readFileSync(meowSource,'utf8').replace(/^\uFEFF/,''))
    if(adapted)source.prompt_order.find(g=>g.character_id===100001).order.find(o=>o.identifier==='enhanceDefinitions').enabled=true
    const f=fixture(adapted?presetName:presetName.slice(0,-3),source)
    f.live.custom_model='当前实际模型'
    const r=f.review(),ids=r.rows.map(item=>item.id)
    assert.ok(r.rule&&r.rows.every(x=>x.editable))
    assert.ok(ids.includes('prompt/enhanceDefinitions'))
    assert.ok(!ids.includes('prompt/cb34b310-4802-4f79-8456-85e70aa55721'))
    if(!adapted)assert.ok(ids.includes('setting/function_calling'))
    await f.apply(r,ids)
    const expected=structuredClone(source)
    for(const entry of expected.prompt_order.find(g=>g.character_id===100001).order)
      if(ids.includes('prompt/'+entry.identifier))entry.enabled=false
    expected.function_calling=false
    assert.deepEqual(f.saved,expected)
    assert.deepEqual(f.writes,[expected])
    assert.equal(f.live.custom_model,'当前实际模型')
    assert.deepEqual(f.review().rows,[])
    await assert.rejects(f.apply(r,ids))
    await f.apply(f.review(),[],true)
    assert.deepEqual(f.saved,source)
    assert.deepEqual(f.writes[1],source)
    assert.equal(f.review().undo,false)
  }
})
test('未知预设分析一次。无工具、不发聊天档案、未勾选项及连接信息，仅允许明确建议关闭且已勾选的提示词',async()=>{
  const f=fixture()
  f.state.answer=()=>[valid]
  const plan=f.plan(),answer=await f.ask(plan)
  assert.equal(f.writes.length,0)
  assert.equal(f.calls.length,1)
  assert.doesNotMatch(JSON.stringify(f.calls[0].messages),/不得携带|example.invalid|secret|合成聊天|不发送这项/)
  assert.equal(f.calls[0].tools,undefined)
  await assert.rejects(f.ask(plan))
  assert.throws(()=>f.review([{...valid}]))
  const r=f.review(answer)
  for(const ids of [['prompt/y'],['setting/function_calling'],['prompt/x','prompt/x']])await assert.rejects(f.apply(r,ids))
  await f.apply(r,['prompt/x'])
  assert.deepEqual(f.live.prompt_order[0].order.map(x=>x.enabled),[false,true])
  f.saved.temperature=.7
  assert.equal(f.review().undo,false)
  await assert.rejects(f.apply(f.review(),[],true))
})
test('未知、越权、注入、矛盾、拒绝或网络错误不写入，不自动重试',async()=>{
  for(const reply of [[{...valid,id:'prompt/y'}],[valid,valid],[{...valid,建议:'执行命令'}],
    [{...valid,理由:'<script>'}],[{...valid,影响:'{{执行}}'}],[{...valid,enabled:true}],[{...valid,理由:''}],[],null]){
    const f=fixture()
    f.state.answer=()=>reply
    await assert.rejects(f.ask())
    assert.equal(f.calls.length,1)
    assert.equal(f.writes.length,0)
  }
  const f=fixture()
  f.state.answer=()=>{throw Error('private')}
  await assert.rejects(f.ask(),/分析中止/)
  assert.equal(f.calls.length,1)
  assert.equal(f.writes.length,0)
})
test('AI 回来前换预设或连接、确认后再改模型和配置、保存时切换都拒绝，不能覆盖另一份预设',async()=>{
  for(const mutate of [f=>f.state.name='其他',f=>f.target.model='新模型',f=>f.live.prompts[0].content='编辑']){
    const f=fixture()
    f.state.answer=()=>{mutate(f);return [valid]}
    await assert.rejects(f.ask())
    assert.equal(f.writes.length,0)
  }
  for(const mutate of [f=>f.ctx.characterId=1,f=>f.state.name='其他',f=>f.target.model='新模型',
      f=>f.saved.temperature=.2,f=>f.live.prompts[0].content='编辑']){
    const f=fixture()
    f.state.answer=()=>[valid]
    const r=f.review(await f.ask())
    mutate(f)
    await assert.rejects(f.apply(r,['prompt/x']))
    assert.equal(f.writes.length,0)
  }
  const f=fixture()
  f.state.answer=()=>[valid]
  const r=f.review(await f.ask())
  f.state.save=()=>{f.state.name='其他'}
  await assert.rejects(f.apply(r,['prompt/x']))
  assert.deepEqual(f.writes.at(-1),sample())
  assert.deepEqual(f.saved,sample())
  assert.deepEqual(f.live,sample())
})

test('模型切换立即取消等待中的分析，迟到结果不能应用，移除事件监听',async()=>{
  const f=fixture(),bus=new EventEmitter()
  f.ctx.eventSource=bus
  f.ctx.eventTypes={MODEL_TARGET_LOADED:'switch'}
  f.state.answer=()=>{bus.emit('switch');return [valid]}
  await assert.rejects(f.ask(),/已中止分析/)
  assert.equal(bus.listenerCount('switch'),0)
  assert.equal(f.calls.length,1)
  assert.equal(f.writes.length,0)
})
