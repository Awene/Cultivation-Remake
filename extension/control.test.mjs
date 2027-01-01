import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fields,levels,officialRows,personalBook,validateBook,applyBook,listBook,editMemory,memoryRows,reviseArchive} from './cultivation-remake/src/control-data.mjs'
import {contentReference} from './cultivation-remake/src/snapshot.mjs'
import {createPlanDTurnSession,RULES_VERSION,createValleyState} from './cultivation-remake/src/slice-session.mjs'
const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const ref=contentReference(data,RULES_VERSION),rows=officialRows(data)
const node=rows.find(x=>x.node),person=rows.find(x=>x.kind==='person'&&x.id!==data.hanLore.id)
function added(kind,name){
  return {kind,name,id:'local-'+crypto.randomUUID(),parent:node.id,...kind==='person'&&{level:levels[0]},
    fields:Object.fromEntries(fields[kind].map(k=>[k,k==='身份'?'游医':'']))}
}
test('世界书按发行绑定，增删和改写只影响未登场目录与节点说明，原版不变',()=>{
  const before=JSON.stringify(data),book=personalBook(ref,'个人版')
  const npc=added('person','云栖小道'),place=added('place','流云居')
  const hide={kind:person.kind,id:person.id,name:person.name,deleted:true}
  book.entries=[npc,place,hide]
  const next=applyBook(data,book,ref).data
  assert.ok(next.npcCatalog.find(p=>p.name===npc.name))
  const roster=next.loreDomains.flatMap(d=>d.nodes).flatMap(x=>x.roster??[])
  assert.ok(roster.some(x=>x.npcId===npc.id))
  assert.ok(!roster.some(x=>x.npcId===person.id||x.name===person.name))
  assert.ok(!next.npcCatalog.some(p=>p.id===person.id))
  assert.ok(officialRows(next).find(p=>p.id===node.id).fields.公开概述.includes(place.name))
  assert.ok(listBook(rows,book).find(x=>x.id===npc.id).changed)
  const current=applyBook(data,book,ref,{人物:{甲:{人物ID:person.id}}}).data
  assert.ok(current.npcCatalog.some(p=>p.id===person.id))
  assert.equal(applyBook(data,book,{...ref,releaseId:'换代'}).data,data)
  const previousStat=createValleyState(data)
  previousStat.人物.沈青舟.本局管理={book}
  const session=createPlanDTurnSession(data,{previousStat,playerInput:'上山'})
  const result=session.execPlannerTool('prepare_character',{id:npc.id})
  assert.ok(result.accepted,result.error)
  assert.equal(JSON.stringify(data),before)
})
test('个人副本拒绝错版、重名、伪造官方、脚本或管理字段，记忆改写校验原值',()=>{
  const book=personalBook(ref,'山海'),p=added('person','云雀')
  for(const row of [{...p,name:person.name},{...p,name:'__proto__'},{...p,level:'仙人'},{...p,parent:'missing'},
     {...p,fields:{...p.fields,寿元:0}},{...p,id:person.id},{...p,fields:{...p.fields,相貌:'<script>'}}])
    assert.throws(()=>validateBook({...book,entries:[row]},data,ref))
  assert.throws(()=>validateBook({...book,version:'x'},data,ref))
  const raw={events:[{floor:2,id:'x',knownBy:['a'],summary:'旧文'}]},[r]=memoryRows(raw)
  const op={...r,value:{...r.original,summary:'新文'}},newer=editMemory(raw,{},op)
  assert.throws(()=>editMemory(raw,newer,op))
  assert.throws(()=>editMemory(raw,{}, {...op,value:{...op.value,knownBy:[]}}))
  assert.deepEqual(reviseArchive(raw,newer).events[0].knownBy,['a'])
  assert.equal(reviseArchive(raw,newer).events[0].summary,'新文')
  assert.deepEqual(editMemory(raw,newer,{...op,before:newer[r.id],reset:true}),{})
  assert.equal(raw.events[0].summary,'旧文')
})

import {readPreset,compatibility,targetHash,applyCompatibility,prepareAnalysis,analyzeOnce} from './cultivation-remake/src/compatibility.mjs'
import {packet,supplements} from './cultivation-remake/ui/control/feedback.mjs'
import {simulate,differences} from './cultivation-remake/ui/control/records.mjs'
function host(){
  const chatCompletionSettings={prompts:[{identifier:'x',name:'样例',content:'请保持简短'}],
    prompt_order:[{character_id:100000,order:[{identifier:'x',enabled:true}]}]}
  const profiles=[{id:'ds','secret-id':'ref-ds',api:'deepseek',model:'deepseek-chat'},{id:'gg','secret-id':'ref-gg',api:'makersuite',model:'gemini'},
    {id:'c',api:'custom',model:'sample','api-url':'https://invalid.local','secret-id':'private-id'}]
  const calls=[]
  return {calls,chat:[{mes:'不能发送的正文'}],mainApi:'openai',chatCompletionSettings,
    remakeCompatibility:{host:'fixture',plugins:[{id:'x',version:1,enabled:true}]},
    extensionSettings:{connectionManager:{profiles},regex:[],preset_allowed_regex:{openai:['示例']}},
    getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>'示例',readPresetExtensionField:()=>[{id:'r',findRegex:'模式',disabled:true}]}),
    ConnectionManagerRequestService:{async sendRequest(...args){
      calls.push(args)
      return {choices:[{message:{content:JSON.stringify([{id:'prompt/x',建议:'建议保留',理由:'仅调整行文',影响:'保留简洁风格'}])}}]}
    }}
  }
}
test('作者精确记录与插件启停独立判断，只在授权单卡适配器内读回，可恢复、重开提醒、换版失效',async()=>{
  const ctx=host(),p=readPreset(ctx),t=p.rows[0]
  const rule={name:p.name,version:p.version,release:ref.releaseId,host:'fixture',revision:1,targets:[{id:t.id,hash:targetHash(t),required:true}]}
  const catalog={presets:[rule],plugins:[{id:'x',version:1,release:ref.releaseId}]}
  const state=()=>compatibility(ctx,ref,catalog)
  assert.equal(compatibility(ctx,ref).warnings.length,0)
  assert.equal(state().warnings.length,2)
  await assert.rejects(applyCompatibility(state,{}))
  const target=ctx.chatCompletionSettings.prompt_order[0].order[0]
  const adapter={cardOnly:true,cardId:'x',replaceIfUnchanged:(key,changes)=>{
    assert.equal(key,readPreset(ctx).revision)
    target.enabled=changes[0].to
    return true
  }}
  const revision=await applyCompatibility(state,adapter)
  assert.equal(state().warnings.length,1)
  assert.equal(target.enabled,false)
  await applyCompatibility(state,adapter,revision)
  assert.equal(state().warnings.length,2)
  catalog.presets.push(rule)
  assert.equal(state().warnings.length,1)
  catalog.presets.pop()
  ctx.chatCompletionSettings.prompts[0].content='同名不同内容'
  assert.equal(state().warnings.length,1)
  ctx.remakeCompatibility.plugins[0].enabled=false
  assert.equal(state().warnings.length,0)
})
test('单轮独立分析仅发送所选片段，不发凭据和聊天，拒绝重发、换路、危险内容与虚构目标',async()=>{
  const ctx=host(),items=[{id:'prompt/x',body:'保持简短'}]
  for(const id of ['ds','gg']){
    const plan=prepareAnalysis(ctx,id,items)
    const result=await analyzeOnce(()=>ctx,plan)
    assert.equal(result.length,1)
    assert.equal(result[0].建议,'建议保留')
    await assert.rejects(analyzeOnce(()=>ctx,plan))
    const [which,msg,,options]=ctx.calls.at(-1)
    assert.equal(which,id)
    assert.equal(options.includeInstruct||options.includePreset,false)
    assert.doesNotMatch(JSON.stringify(msg),/private-id|不能发送的正文|invalid.local|secret-id/)
  }
  assert.equal(prepareAnalysis(ctx,'c',items).route.id,'c')
  delete ctx.extensionSettings.connectionManager.profiles[2]['secret-id']
  assert.throws(()=>prepareAnalysis(ctx,'c',items))
  const old=prepareAnalysis(ctx,'ds',items)
  ctx.extensionSettings.connectionManager.profiles[0].model='另一个模型'
  await assert.rejects(analyzeOnce(()=>ctx,old))
  ctx.chatCompletionSettings.prompts[0].content='api_key=private'
  assert.throws(()=>prepareAnalysis(ctx,'ds',[{id:'prompt/x',body:'api_key=private'}]))
  assert.equal(ctx.calls.length,2)
})
test('反馈按白名单摘取诊断，截取修改位置，拒绝超额和凭据，变量比较排除私密档案',()=>{
  const base={category:'界面显示',description:'布局错位'}
  const log={stage:'full_turn',floor:2,swipe:0,status:'OK',summary:'禁止泄漏',elapsed:{plan:1,raw:'禁止泄漏'}}
  const text=packet({...base,log,ref})
  assert.doesNotMatch(text,/禁止泄漏|evidence|api-key/)
  assert.equal(JSON.parse(text).diagnostic.version.releaseId,ref.releaseId)
  for(const s of ['https://localhost','api-key:abcdef','Bearer 777777777','sk-0000000000000000000'])
    assert.throws(()=>packet({...base,description:s}))
  const item={kind:'手填提示词',field:'规划',before:'原稿',after:'新稿',hidden:'不要公开'}
  for(const value of ['ghp_'+'X'.repeat(36),'github_pat_'+'X'.repeat(50),'refresh_token = fake',
    JSON.stringify({api_key:'synthetic'}),'令牌：测试专用']){
    assert.throws(()=>packet({...base,description:value}),/疑似网址或凭据/)
    assert.throws(()=>packet({...base,items:[{...item,after:value}]}),/疑似网址或凭据/)
  }
  const noisy=packet({...base,log:{...log,api_key:'synthetic',messages:['私人聊天'],secret:'fake',chatId:'私人标识'}})
  assert.equal(JSON.parse(noisy).diagnostic.floor,2)
  assert.doesNotMatch(noisy,/synthetic|私人|fake|chatId|secret|messages/)
  assert.throws(()=>packet({...base,items:Array(13).fill(item)}))
  assert.throws(()=>packet({...base,items:[{...item,after:'长'.repeat(601)}]}))
  assert.throws(()=>packet({...base,items:Array(12).fill({...item,before:'好'.repeat(600),after:'好'.repeat(600)})}))
  assert.doesNotMatch(packet({...base,items:[item]}),/不要公开/)
  assert.deepEqual(differences({甲:1},{甲:2,私密档案:{甲:1},本局管理:'无'}),[{field:'甲',before:1,after:2}])
  const book=personalBook(ref,'本局')
  book.entries=[{id:node.id,kind:'place',fields:{简述:node.fields.简述+'补充'}}]
  const [change]=supplements({ref,data,controls:{book}},[])
  assert.equal(change.after,'补充')
  assert.equal(change.startAt,Array.from(node.fields.简述).length+1)
})
test('四步预演使用实际组装器，不触碰存档或提交结算',()=>{
  const save=createValleyState(data),before=JSON.stringify(save)
  const s={save,preview:playerInput=>createPlanDTurnSession(data,{previousStat:save,playerInput})}
  const demo=simulate(s,{input:'停步。',beat:'看向山门。',prose:'你停在山门外。',groups:[]})
  assert.ok(demo.变量核验?.tools.length,JSON.stringify(Object.keys(demo)))
  assert.match(demo.正文简报,/看向山门/)
  assert.equal(JSON.stringify(save),before)
})
