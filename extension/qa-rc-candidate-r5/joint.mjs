// Only synthetic floors. First pass creates inputs, subsequent passes re-run them from the three built packages.
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {select,story,hand,han,li,debit,settle} from '../qa-live/fixtures.mjs'
const [,,dir,key='regular']=process.argv
assert.ok(['tt','regular','full'].includes(key))
const root=resolve(dir),pack=join(root,'packs',key),fixtures=join(root,'offline/extension')
process.env.REMAKE_B_PACK=pack
process.env.REMAKE_B_FIXTURES=join(fixtures,'qa-gameplay')
globalThis.fetch=()=>assert.fail('No network')
const load=(p,s=fixtures)=>import(pathToFileURL(join(s,p+'.mjs')))
const {play,data,elapsed}=await load('qa-gameplay/host')
const {setup}=await load('qa-gameplay/r2-field')
const mod=f=>load(f,join(pack,'cultivation-remake'))
const {readMemoryBranch}=await mod('lib/memory/branch')
const {makeBinding,contentReference}=await mod('src/snapshot')
const {RULES_VERSION}=await mod('src/slice-session')
const {openingMessage}=await mod('src/opening-state')
const binding=makeBinding(contentReference(data,RULES_VERSION),null,'opening')
const ids=[han,li],all=['player',...ids],names=['沈青舟','韩映雪','厉无常']
const text=(p)=>readFileSync(join(root,p),'utf8')
const src='native-inputs/joint.json'
const tag='<panel id="1"/>'
const clue='月落孤舟',other='墨玉扳指',show='韩映雪结成守山阵。'
const tell='你对韩映雪低声说：“暗号是月落孤舟。”'
const seen='绿衫修士站在一旁观阵，听不清私语。'
const passage='你原地观察，没有出手。'+show+tag+tell+seen
const listener=['player',han]
const event=(summary,knownBy,quote=summary)=>({type:'见闻',summary,participants:knownBy,knownBy,quote,keywords:['雪谷'],importance:'中'})
const cases=[]
const add=(name,rows,order,queue,expected='OK')=>cases.push({name,rows,order,queue,expected})
const read=rows=>readMemoryBranch(rows).archive.events
const disk=r=>JSON.parse(JSON.stringify(r.chat))
const startup=before=>[openingMessage({save:before},'校验场景',binding)]
async function build(){
 const {scenario}=await load('qa-gameplay-r4/cases')
 const hold=await scenario('hold'),legal=await scenario('spar2')
 const seed=['暗号是月落孤舟。','墨玉扳指藏在竹亭下。'].map((x,i)=>({...event(x,['player']),type:'秘密',keywords:[i?other:'暗号']}))
 const prior=await play({chat:hold.b.chat,order:'我默想暗号和藏物地点，不出声。'},[select(),hand(ids),story('你默想两件事。'+seed.map(x=>x.quote).join('')),settle({memoryOps:{addEvents:seed}})])
 assert.ok(prior.committed,prior.result.status)
 const rows=disk(prior),[a,b]=seed.map(x=>read(rows).find(e=>e.summary===x.summary))
 assert.deepEqual([a.knownBy,b.knownBy],[['player'],['player']])
 const full=hold.order+'我只把暗号月落孤舟低声告诉韩映雪，不告诉韩映雪墨玉扳指的位置。'
 const action=[...hold.queue.slice(0,3),legal.queue[2],legal.queue[3]]
 const facts={addEvents:[event(show,all)],updateEvents:[{id:a.id,quote:tell,addKnownBy:[han]}]}
 const accepted=settle({memoryOps:facts})
 add('joint',rows,full,[...action,story(passage),accepted])
 const mixed=structuredClone(facts)
 mixed.addEvents=[event(show+'你告诉韩映雪暗号是月落孤舟。',all,tell)]
 add('mix-retry',rows,full,[...action,story(passage),settle({memoryOps:mixed}),accepted])
 const leak='你对韩映雪说：“墨玉扳指藏在竹亭下。”'
 const forged={...facts,updateEvents:[...facts.updateEvents,{id:b.id,quote:leak,addKnownBy:[han]}]}
 add('leak',rows,full,[...action,story(passage+leak),settle({memoryOps:forged}),accepted],'PAUSED_HARD_CONFLICT')
 const hit='你留手进攻韩映雪。'
 add('bad-story',rows,full,[...action,story(hit+passage),accepted,accepted],'PAUSED_HARD_CONFLICT')
 add('bad-memory',rows,full,[...action,story(passage),settle({memoryOps:{...facts,addEvents:[{...event(hit,all),quote:undefined}]}})],'PAUSED_HARD_CONFLICT')
 for(const id of ['holdYes','drop','revise']){
   const c=await scenario(id)
   add(id.toLowerCase(),c.b.chat,c.order,c.queue)
 }
 const start=setup('gu').before
 start.人物.厉无常.npc信息.姓名已公开=true
 const gu=targetName=>['use_relic',{step:1,op:'施蛊',targetName}]
 add('relic',startup(start),'我原打算对韩映雪使用问心蛊。等等，换成厉无常，只对厉无常施蛊。',[select(),gu('韩映雪'),gu('厉无常'),hand(ids,1),story('你向厉无常施用问心蛊，蛊契已成。'+tag),settle()])
 const pay=await scenario('split')
 const submit=hand(ids,2)
 submit[1].elapsedSeconds=30
 const wait=['advance_scene',{step:3,mode:'wait',duration:{value:30,unit:'秒'}}]
 const paid=[select('物品交易'),debit(1,-3,'韩映雪'),debit(2,-5,'韩映雪'),submit,wait]
 const last=hand(ids,3)
 const incomplete=structuredClone(last)
 for(const beat of incomplete[1].beats.slice(0,2))delete beat.panelId
 add('pay-time',pay.b.chat,pay.order,[...paid,last,story('韩映雪收下三枚灵石，又收下五枚灵石。'+tag+'<panel id="2"/>你稍候片刻。<panel id="3"/>'),settle()])
 add('pay-missing',pay.b.chat,pay.order,[...paid,incomplete],'PAUSED_VALIDATION_FAILED')
 const lab=join(root,'disclosure/tests-tt/extension')
 const E=await load('qa-story-r4/evidence',lab),H=await load('qa-story-r3/host',lab)
 const first=await E.initial('debut')
 add('debut',first.chat,H.beginOrder,H.debut())
 for(const name of ['reveal','cold']){
   const b=await E.initial(name)
   add(name,b.chat,name==='cold'?H.backOrder:H.askOrder,E.local(name))
 }
}
if(key==='regular')await build()
else cases.push(...JSON.parse(text(src)))
const records=[]
for(const item of cases){
 const {name,rows,order,queue,expected}=item
 assert.ok(queue.every(Array.isArray))
 const r=await play({chat:rows,order},queue)
 const calls=r.log.map(l=>l.calls[0]?.name)
 const receipts=r.log.flatMap((l,i)=>{
   const message=l.messages.findLast(m=>m.role==='tool')
   if(!i||!message||!['advance_battle','use_relic','submit_plan_handoff','advance_scene','submit_settlement'].includes(calls[i-1]))return []
   if(l.stage==='verify'&&calls[i-1]==='submit_plan_handoff')return []
   return [{tool:calls[i-1],...JSON.parse(message.content)}]
 })
 verifyCalls(item,receipts,calls)
 assert.equal(r.committed,expected==='OK',name+' '+r.result.status)
 const record={name,calls,expected}
 if(r.committed){
   assert.equal(r.step,2)
   record.disk=check(item,disk(r),{readMemoryBranch,elapsed,...await mod('src/snapshot')})
   if(combo(name)){
     const next=await play({chat:disk(r),order:'我等待一轮，看韩映雪和绿衫修士各自记得什么。'},[
       select('战斗搜刮'),(await load('qa-gameplay/r2-field')).turn(),hand(ids,1),story('双方等待一轮。'+tag),settle()])
     assert.ok(next.committed,next.result.status)
     assert.equal(next.after.战况.已过轮数,2)
     record.followup=perspective(next.log.flatMap(l=>l.messages.map(m=>m.content)).join('\n'))
     assert.deepEqual(read(disk(next)).map(e=>e.knownBy),record.disk.knowledge)
   }
 }else{
   assert.equal(r.result.status??r.result.result?.status,expected)
   const reasons=[...(r.result.settleOutcome?.conflicts??[]),...(r.result.result?.errors??[])]
   assert.match(reasons.join(' '),({leak:/旧秘密/,'bad-story':/正文与战斗回执/,'bad-memory':/记忆与战斗回执/,'pay-missing':/panelId/})[name])
   record.reason=reasons[0]
 }
 console.log(key,name,expected)
 records.push(record)
}
assert.equal(records.length,14)
if(key==='regular'){
 const data=JSON.stringify(cases),index=JSON.parse(text('native-inputs/index.json'))
 index.joint=createHash('sha256').update(data).digest('hex')
 writeFileSync(join(root,src),data)
 writeFileSync(join(root,'native-inputs/index.json'),JSON.stringify(index,null,2)+'\n')
}
writeFileSync(join(root,'joint-'+key+'.json'),JSON.stringify(records,null,2)+'\n')
import {check,combo,perspective,verifyCalls} from './checks.mjs'
