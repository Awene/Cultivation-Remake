// R5 grouped replies for the two cases with caveats. Never invoke a remote provider.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {story,settle} from '../qa-live/fixtures.mjs'
const root=resolve(process.argv[2])
const base=join(root,'offline/extension/qa-gameplay-r5')
process.env.REMAKE_B_PACK=join(root,'packs/regular')
process.env.REMAKE_B_FIXTURES=resolve(base,'../qa-gameplay')
globalThis.fetch=()=>assert.fail('Historical fixture only')
const {scene,play,facts,han,mod}=await import(pathToFileURL(join(base,'scenes.mjs')))
const {已故}=await mod('src/reincarnation')
const records=readFileSync(join(base,'natural.ndjson'),'utf8').trim().split(/\r?\n/).map(JSON.parse)
const result={}
let parent
for(const id of ['gu','command','social']){
 const entry=records.find(r=>r.id===id),c=await scene(id,parent)
 assert.equal(entry.order,c.order)
 const queue=[]
 let index=0
 for(const [name,args] of entry.queue){
   if(name==='prose'){queue.push({prose:args});continue}
   const {seq,name:tool}=entry.proposed[index++]
   assert.equal(name,tool)
   if(queue.at(-1)?.seq!==seq)queue.push({seq,tools:[]})
   queue.at(-1).tools.push({id:'old-'+index,type:'function',function:{name,arguments:JSON.stringify(args)}})
 }
 const input={...c.b,order:c.order}
 const legacy=await play(input,async({provider})=>{
   const g=queue.shift()
   assert.equal(!!g.prose,provider==='gemini')
   return {choices:[g.prose?{finish_reason:'stop',message:{role:'assistant',content:g.prose}}:
     {finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:g.tools}}]}
 })
 assert.equal(queue.length,0)
 const f=facts(c,legacy)
 if(id==='social'){
    assert.equal(f.status,'PAUSED_VALIDATION_FAILED')
    assert.match(f.issues[0],/缺少 order/)
    assert.equal(f.saves,0)
    const amended=structuredClone(entry.queue)
    amended.at(-1)[1].beats.forEach((beat,i)=>beat.order=i+1)
    amended.push(story('十五秒过去。<panel id="1"/>你问起山道。韩映雪指了指山口。'),settle())
    const fixed=facts(c,await play(input,amended))
    assert.ok(fixed.committed&&fixed.saves===2&&fixed.oldIntact)
    assert.equal(fixed.seconds,15)
    result.social={original:f.status,issue:f.issues[0],saves:f.saves,scriptedCorrection:fixed.status,seconds:fixed.seconds}
    continue
 }
 assert.ok(f.committed&&f.oldIntact)
 assert.equal(f.relic.受蛊人,han)
 if(id==='gu'){parent=legacy;continue}
 assert.equal(f.confirmed,'SOFT_DRIFT')
 const wrong='厉无常的尸身'
 const active=s=>!已故(s.人物.厉无常)
 const cmd={verdict:f.confirmed,alive:active(c.b.before)&&active(legacy.after),
   wrongInBrief:legacy.brief.includes(wrong),wrongInRecord:JSON.stringify(legacy.chat.at(-1)).includes(wrong),
   wrongInMemory:JSON.stringify(legacy.events).includes(wrong),wrongInPlan:legacy.next.includes(wrong)}
 assert.ok(cmd.alive&&!cmd.wrongInRecord&&!cmd.wrongInMemory&&!cmd.wrongInPlan)
 result.command=cmd
}
console.log(result)
writeFileSync(join(root,'history.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'})
