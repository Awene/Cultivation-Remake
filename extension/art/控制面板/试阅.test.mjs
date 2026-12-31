// 在隔离的浏览器全局与内存存储中测试实际打包产物。先运行生成底稿.mjs。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createContext, Script } from 'node:vm'

const asset=name=>new URL(name,import.meta.url)
const built=existsSync(asset('本地底稿.js'))
const scripts=built?['书库','本地底稿','记录','交接','反馈片段','反馈'].map(name=>
  new Script(readFileSync(asset(name+'.js'),'utf8'),{filename:name+'.js'})):[]
const preview=(name,fn)=>test(name,{skip:built?false:'需先运行生成底稿.mjs'},fn)
function fixture(cache=new Map()){
  const api={page(){}}
  const sandbox=createContext({Panel:api,crypto,structuredClone,TextEncoder,TextDecoder,console,
    localStorage:{getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)}})
  for(const script of scripts)script.runInContext(sandbox)
  const state={scenario:'ready',selectedRound:24,rounds:[24,23,22,21,20,19].map(id=>({
    id,title:'巡山'+id,status:'已落盘',ms:[3200,8600,1700],req:[3,1,2]
  }))}
  const compose=extras=>api.assemble(state,{input:'我问韩映雪水痕的来历。',groups:['地点回查'],
    beat:'询问兽迹。',prose:'她指向一片未化的积雪。',...extras})
  return {book:api.world(state),state,compose,api}
}

preview('个人副本独立保存，同版导入不会覆盖官方版或现有副本',async()=>{
  const disk=new Map()
  const {book,api}=fixture(disk)
  const original=book.list('person')[0]
  assert.throws(()=>book.remove(original.id),/另存/)
  book.fork('初雪')
  const edit=structuredClone(original)
  edit.fields.公开概述='只在初雪版出现。'
  book.save(edit)
  const again=fixture(disk).book
  assert.equal(again.list('person')[0].fields.公开概述,edit.fields.公开概述)
  again.remove(original.id)
  assert.ok(!again.list('person').some(x=>x.id===original.id))
  again.restore(original.id)
  assert.equal(again.list('person')[0].fields.公开概述,original.fields.公开概述)
  const pack={format:'remake.preview.worldbook/1',name:'初雪',entries:[edit]}
  const file=revision=>({size:2500,text:async()=>JSON.stringify({...pack,revision})})
  await assert.rejects(again.importFile(file('wrong')),/版本不匹配/)
  await again.importFile(file(api.base.id))
  assert.equal(again.books().length,3)
  assert.equal(again.list('person')[0].fields.公开概述,edit.fields.公开概述)
  again.select('official')
  assert.equal(again.list('person')[0].fields.公开概述,original.fields.公开概述)
})

preview('常驻设定只替换正式规划与简报，公开附录排除深交和主持人字段',()=>{
  const {book,compose}=fixture()
  const before=compose()
  book.fork('试改')
  const entry=structuredClone(book.list('global')[0])
  assert.throws(()=>book.remove(entry.id),/固定/)
  entry.fields.常驻正文='立春以后各州停渡。'
  book.save(entry)
  const place=book.save({kind:'place',name:'渡口',fields:{
    ...book.schema('place'),简述:'岸边有三棵冬青。',主持人隐情:'暗道在石碑下。'
  }})
  const npc=structuredClone(book.list('person')[0])
  npc.fields.深交性情='此处专测人物隐私。'
  book.save(npc)
  const after=compose({ref:place.id})
  for(const msg of [after.plan.system,after.write.user])assert.ok(msg.includes(entry.fields.常驻正文))
  assert.equal(before.select.system,after.select.system)
  assert.equal(before.settle.system,after.settle.system)
  assert.ok(after.plan.user.includes(place.fields.简述))
  assert.doesNotMatch(after.plan.user+after.write.user,/暗道在石碑下|此处专测人物隐私/)
  assert.match(after.write.user,/询问兽迹/)
  assert.match(after.settle.user,/未化的积雪/)
  assert.ok(after.plan.tools.length>compose({groups:[]}).plan.tools.length)
})

preview('修订进入后续预演，不改回合记录，未确认楼层不可引用',()=>{
  const {state,api,compose}=fixture()
  const record=api.trace(state)
  const summary='试改记录，雪谷入口还留着一串脚印。'
  api.store('memory',{event24:{summary,title:'雪谷入口',keywords:'雪谷 脚印'}})
  const r=compose({memoryKey:'event24'})
  assert.ok(r.plan.user.includes(summary)&&r.write.user.includes(summary))
  assert.deepEqual(api.trace(state),record)
  state.rounds[0].status='待核验'
  assert.ok(!api.memory(state).some(m=>m.end===48))
  const pending=compose({memoryKey:'event24'})
  assert.ok(!(pending.plan.user+pending.write.user).includes(summary))
  assert.ok(!api.trace(state).committed)
})

preview('未授权的报告只带编号、类型和描述，额外勾选不会泄露数据',()=>{
  const {api,state}=fixture()
  const fields={text:'发生错误',kind:'其他问题',round:24,tools:true,history:true,include:false}
  assert.deepEqual(Object.keys(api.feedbackPacket(state,fields)),['format','id','category','description'])
  assert.throws(()=>api.feedbackPacket(state,{...fields,text:'Authorization: test'}),/密钥/)
})
preview('仅导出已选回合及之前最多两条诊断，忽略任意日志原文和连接名',()=>{
  const {api,state}=fixture()
  state.planner='私有端点'
  Object.assign(state.rounds[2],{status:'待核验',summary:'原始错误'})
  const r=api.feedbackPacket(state,{text:'测试',kind:'其他问题',round:22,include:true,tools:true,history:true})
  assert.equal(r.focus.code,'SETTLEMENT_TIMEOUT')
  assert.equal(r.previous.map(x=>x.round).join(','),'21,20')
  assert.doesNotMatch(JSON.stringify(r),/私有端点|原始错误|韩映雪|沈青舟|兽印|剑坪|回合标题/)
  assert.match(api.feedbackFinding(r),/第三步/)
})

preview('只取改动区间、限定历史范围，并区分当时值与当前修改',()=>{
  const {api,state,book}=fixture()
  assert.equal(api.evidence.differences('相同','相同').length,0)
  const [patch]=api.evidence.differences('只写到冰崖。','只写到山门。')
  assert.equal(patch.startAt,4)
  const multiple=api.evidence.differences('甲不应带出的相同段落乙','丙不应带出的相同段落丁')
  assert.equal(multiple.length,2)
  assert.doesNotMatch(JSON.stringify(multiple),/相同段落/)
  assert.equal(patch.before,'冰崖')
  assert.equal(patch.after,'山门')
  book.fork('试修')
  const rule=structuredClone(book.list('global')[0])
  rule.fields.常驻正文+='试验改动。'
  book.save(rule)
  api.store('memory',{event23:{summary:'这是一段修改过的示例。',title:'修订稿',keywords:'雪谷'}})
  const rows=api.evidence.rowsFor(state,23,2)
  const changed=rows.find(r=>r.category==='世界书')
  assert.equal(changed.after,'试验改动。')
  assert.equal(changed.origin,'当前试阅副本')
  assert.equal(changed.round,undefined)
  assert.ok(rows.some(r=>r.origin==='当前记忆修订'))
  assert.ok(!rows.some(r=>r.round===24||r.round===21))
  const item=rows.find(r=>r.category==='对话'&&r.round===22)
  const fields={text:'反馈',kind:'其他问题',round:23,evidence:{anchor:23,depth:2,items:[{...item,excerpt:'遮盖后的文字',private:'忽略字段'}]}}
  const report=api.feedbackPacket(state,fields)
  assert.equal(report.evidence.items.length,1)
  assert.equal(report.evidence.items[0].excerpt,'遮盖后的文字')
  assert.ok(!report.focus)
  assert.doesNotMatch(JSON.stringify(report),/忽略字段|试验改动|修订稿/)
  assert.throws(()=>api.feedbackPacket(state,{...fields,round:24}),/关联回合/)
  fields.evidence.depth=1
  assert.throws(()=>api.feedbackPacket(state,fields),/超出/)
})
preview('片段检测常见凭据和地址，超出单段、条数或整包预算时阻止导出',()=>{
  const {api,state}=fixture()
  const pair={category:'提示词',origin:'手工对照',field:'提示词改动',before:'山门',after:'冰崖'}
  const make=(after,n=1)=>api.feedbackPacket(state,{round:24,text:'测试',kind:'其他问题',
    evidence:{anchor:24,depth:1,items:Array.from({length:n},()=>({...pair,after,before:'字'.repeat(600)}))}})
  assert.throws(()=>make('Bearer EXAMPLE'),/密钥/)
  assert.throws(()=>make('https://invalid.example'),/网址/)
  assert.throws(()=>make('字'.repeat(601)),/600/)
  assert.throws(()=>make('样例',13),/12/)
  assert.throws(()=>make('雪'.repeat(600),12),/32 KiB/)
})

preview('按原句在已选输入、记忆与变量值中同时遮盖，提醒检查字段名',()=>{
  const {api}=fixture()
  const items=[{field:'输入',excerpt:'去找韩映雪'},{field:'记忆',excerpt:'韩映雪已到场'},
    {field:'人物.韩映雪.称谓',before:'同门',after:'韩映雪'}]
  const {hits,labels}=api.evidence.mask(items,'韩映雪')
  assert.equal(hits,3)
  assert.equal(labels,1)
  assert.ok(!items.some(x=>[x.before,x.after,x.excerpt].some(v=>v?.includes('韩映雪'))))
})
