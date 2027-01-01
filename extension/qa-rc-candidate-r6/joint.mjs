// B5 的原始错误文本、A5 的原始核验提议与新补正。只运行在生成的三包内。
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {hand,story,select,settle,han,li} from '../qa-live/fixtures.mjs'
import {check,perspective} from './checks.mjs'
const [,,dir,key]=process.argv
assert.ok(['tt','regular','full'].includes(key))
const base=resolve(dir),root=join(base,'offline/extension'),out=join(base,'native-inputs')
const read=f=>JSON.parse(readFileSync(join(base,f),'utf8'))
process.env.REMAKE_B_PACK=join(base,'packs',key)
process.env.REMAKE_B_FIXTURES=join(root,'qa-gameplay')
globalThis.fetch=()=>assert.fail('No model access')
const load=f=>import(pathToFileURL(join(root,f+'.mjs')))
function mod(f){return import(pathToFileURL(join(process.env.REMAKE_B_PACK,'cultivation-remake',f+'.mjs')))}
const {play,elapsed}=await load('qa-gameplay/host')
const {readMemoryBranch}=await mod('lib/memory/branch')
const {stateHash,checkLineage}=await mod('src/snapshot')
const cases=[]
const file='native-inputs/joint.json'
const settled=addEvents=>settle({memoryOps:{addEvents}})
const origin=(text,knownBy)=>({summary:text,knownBy,participants:knownBy,importance:'低',type:'见闻',keywords:['雪谷']})
const tag='<panel id="1"/>'
if(key==='regular'){
 const {scene,reset,cast,turn,ids}=await load('qa-gameplay-r5/scenes')
 const open=['create_battle',{battleType:'切磋',participants:[{id:'player',team:1,will:'惜命'},{id:han,team:2,will:'惜命'}]}]
 const skip=['advance_battle',{rounds:1,orders:[{id:'player',主要:{类型:'跳过'}},{id:han,主要:{类型:'跳过'}}]}]
 const formed=turn(undefined,{类型:'结阵',功法:'守山阵'})
 for(const battle of [true,false]){
   const c=await scene(battle?'spar2':'change')
   const records=read(battle?'negative.json':'retarget.json')
   assert.equal(records.length,battle?13:12)
   assert.ok(records.every(x=>x.match))
   for(const r of records.filter(x=>x.key==='reverse'||x.key==='original'||x.key==='actual'||x.key==='positive'&&x.stage==='memory')){
     const events=r.stage==='memory'?[origin(r.text,battle?['player',...ids]:['player',li])]:[]
     const lead=battle?'两人切磋一轮。':r.stage==='memory'?'你对厉无常施用问心蛊。':''
     const tools=battle?[select('战斗搜刮'),open,r.withArt?formed:skip]:[select(),cast('厉无常')]
     const queue=[...tools,hand(ids,1),story(lead+(r.stage==='story'?r.text:'')+tag),events.length?settled(events):settle()]
     cases.push({name:(battle?'battle':'gu')+'-'+r.key+'-'+r.stage,rows:c.b.chat,order:c.order,queue,ok:r.committed,claim:r.text,kind:battle?'battle':'gu',formed:r.withArt})
   }
 }
 const command=await scene('command')
 const facts=['韩映雪遵命把手放在石桌上。韩映雪自行提议稍后去练剑。','厉无常自己走到树下查看剑鞘。']
 cases.push({name:'command',rows:command.b.chat,order:command.order,ok:true,kind:'command',claim:facts[0],
    queue:[select(),hand(ids),story(facts.join('')),settled(facts.map(s=>origin(s,['player',...ids])))]})
 const storyDir=join(base,'vis/run-tt/extension/qa-story-r5')
 const A=await import(pathToFileURL(join(storyDir,'stories.mjs')))
 const f=A.opening('ring'),other=A.idOf(f)
 const rec=JSON.parse(readFileSync(join(storyDir,'observed.json'))).cases.find(x=>x.qaId==='ds-ring')
 const queue=rec.requests.flatMap(x=>x.stage==='write'?[['prose',rec.raw]]:x.calls.map(c=>[c.tool,c.args]))
 assert.equal(queue.at(-1)[0],'submit_settlement')
 const mk=(text,knownBy)=>({...origin(text,knownBy),keywords:['竹匾']})
 const split=[mk('谢云桥借魔戒隐身，把空竹匾翻了面。',['player']),mk('林弦只看见空竹匾翻了面。谢云桥随后在檐下打招呼。',['player',other])]
 cases.push({name:'ring',kind:'ring',order:A.orders.ring,rows:reset(f.initial).chat,ok:true,other,claim:split[0].summary,
   queue:[...queue,settled(split)],sibling:[...queue.slice(0,-1),settled(split.slice(1))]})
 mkdirSync(out)
 const bytes=JSON.stringify(cases)
 writeFileSync(join(base,file),bytes,{flag:'wx'})
 writeFileSync(join(out,'index.json'),JSON.stringify({joint:createHash('sha256').update(bytes).digest('hex')}),{flag:'wx'})
}
const results=[]
for(const item of read(file)){
 const {name,ok,queue}=item
 const r=await play({chat:item.rows,order:item.order},queue)
 const status=r.result.status??r.result.result?.status
 assert.equal(status,ok?'COMMITTED':'PAUSED_HARD_CONFLICT',name+' '+JSON.stringify(r.result.settleOutcome?.conflicts))
 assert.equal(r.committed,ok)
 const row={name,status}
 if(ok){
   row.disk=check(item,r.chat,{elapsed,stateHash,checkLineage,readMemoryBranch})
   row.preview=perspective(r.next,item)
 }else{
   assert.ok(r.result.settleOutcome?.conflicts?.length)
   row.conflicts=r.result.settleOutcome.conflicts
 }
 results.push(row)
 console.log(name,status)
}
assert.equal(results.length,9)
writeFileSync(join(base,'joint-'+key+'.json'),JSON.stringify(results,null,2)+'\n')
