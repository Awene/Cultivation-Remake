// 固定回包专用。参数依次为准备好的独立测试目录、包名、D3 离线脚本目录和合成输入目录。
// 由调用方指定 R3 证据中的合成输入，不能接到真实酒馆或玩家档。
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {knownFixture} from './fixtures.mjs'
const common=pathToFileURL(resolve(process.argv[4],'common.mjs'))
const {qa,active,known,other,scene,gu,idle,cast,fullChain,roundtrip,event,memory,history}=await import(common)
const {host,f,han,enemy}=qa
const hashes={intent:'c8576e0c29a471302a680a9f32fa368360ca13a032e9c62d90667e3a34c907ac',claims:'13da7e8dfb390d5cac8a349efcc5a2afe1078d70ec8820ca8b975fcd7b84d7e2'}
const read=key=>knownFixture(qa,resolve(process.argv[5],key+'.json'),hashes[key])
const orders=read('intent'),facts=read('claims')
assert.equal(orders.length,11)
assert.equal(facts.length,12)
for(const {name,input,targets,expected,rows} of orders)test('R3 TT input '+name,async t=>{
 const raw=JSON.stringify(rows)
 const h=await host(t,f,'R3-tt-'+name,raw)
 const wrong=expected&&targets.at(-1)!==expected
 const used=()=>h.calls.find(x=>x.name==='submit_plan_handoff')?.messages.some(x=>x.role==='tool'&&/对象ID|蛊契已成/.test(x.content))
 const line=()=>used()?cast.replace(known,targets.at(-1)):idle
 const request=()=>h.turn(input,{before:targets.flatMap(n=>gu(n)),line:{toString:line},handoff:{toJSON:()=>scene(line(),used())}})
 if(wrong){
   await assert.rejects(request)
   assert.equal(used(),false);assert.equal(h.disk(),raw);assert.equal(h.writes(),0);assert.equal(h.briefs.length,0)
   return
 }
 const v=await request(),id=expected===known?han:expected===other?enemy:null
 assert.equal(v.stat_data.天地灵宝.受蛊人??null,id)
 const copy=await roundtrip(h)
 assert.equal(active(copy).stat_data.天地灵宝.受蛊人??null,id)
})
for(const {name,rows,order,summary,story,claim,quote} of facts)test('R3 TT fact '+name,async t=>{
 const h=await host(t,f,'R3-tt-'+name,JSON.stringify(rows))
 const options={line:story,handoff:scene(summary),settlement:claim?memory(claim,quote):{verdict:'OK'}}
 if(/-(denied|retained)$/.test(name)){
   await h.turn(order,options)
   const copy=await roundtrip(h)
   if(claim)assert.equal(event(copy,claim),true)
   else assert.ok(copy.at(-1).mes.includes(story))
 }else{
   await assert.rejects(h.turn(order,options))
   await h.st.reloadCurrentChat()
   assert.equal(h.controller.recoveryStatus().stage,'PAUSED_HARD_CONFLICT')
   assert.equal(active(h.st.chat)?.remake_meta,undefined)
   assert.deepEqual(active(h.st.chat,rows.length-1),active(rows))
   await fullChain(h.st.chat.slice(0,rows.length))
 }
})
for(const [first,correct,id] of [[known,other,enemy],[other,known,han]])for(const pivot of ['，哦不，换成','。不对，还是','，把目标改成','。且慢，改为'])test('改口后先拒旧人、正确补报、恢复续玩 '+correct+pivot,async t=>{
 const input='我对'+first+'使用问心蛊'+pivot+correct+'。'
 const h=await host(t,f,'corrected',JSON.stringify(history()))
 const story=cast.replace(known,correct)
 const v=await h.turn(input,{before:[...gu(first),...gu(correct)],line:story,handoff:scene(story,true)})
 assert.equal(v.stat_data.天地灵宝.受蛊人,id)
 const responses=h.calls.filter(x=>['use_relic','submit_plan_handoff'].includes(x.name))
   .slice(1).map(x=>x.messages.findLast(m=>m.role==='tool')?.content)
 assert.equal(responses.length,2)
 assert.doesNotMatch(responses[0],/对象ID|蛊契已成/)
 assert.match(responses[1],/对象ID|蛊契已成/)
 const copy=await roundtrip(h)
 assert.equal(active(copy).stat_data.天地灵宝.受蛊人,id)
 const next=await host(t,f,'restored',JSON.stringify(copy))
 const service=SillyTavern.getContext().ConnectionManagerRequestService,send=service.sendRequest.bind(service)
 let offered
 service.sendRequest=async(...args)=>{
   const tools=args[4].tools.map(x=>x.function.name)
   if(tools.includes('submit_plan_handoff'))offered=tools.includes('use_relic')
   return send(...args)
 }
 const saved=await next.turn('我收起折扇。')
 await next.st.reloadCurrentChat()
 await fullChain(next.st.chat)
 assert.equal(saved.stat_data.天地灵宝.受蛊人,id)
 assert.equal(active(next.st.chat).stat_data.天地灵宝.受蛊人,id)
 assert.equal(offered,false)
})
