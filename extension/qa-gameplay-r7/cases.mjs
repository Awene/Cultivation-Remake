import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
const path=resolve(process.env.REMAKE_B_FIXTURES,'../qa-gameplay-r6')
const b=await import(pathToFileURL(resolve(path,'cases.mjs')))
export const {play,setup,facts,han,li,copy,story,settle,ids,select,hand,cast}=b
const records=readFileSync(resolve(path,'natural.ndjson'),'utf8').trim().split(/\r?\n/).map(JSON.parse)
export const prior=id=>copy(records.find(x=>x.id===id))
export function group({queue,groups}){
 const chunks=[]
 let i=0
 for(const [name,args] of queue){
   if(name==='prose'){chunks.push({prose:args});continue}
   const seq=groups[i++]
   if(chunks.at(-1)?.seq!==seq)chunks.push({seq,tools:[]})
   chunks.at(-1).tools.push({type:'function',id:'local-'+i,function:{name,arguments:JSON.stringify(args)}})
 }
 assert.equal(i,groups.length)
 return chunks
}
export async function replay(c,chunks){
 let wrongPhase=false
 const r=await play({...c.b,order:c.order},async({provider})=>{
   const g=chunks.shift()
   if(!g||!!g.prose!==(provider==='gemini')){wrongPhase=true; throw Error('unexpected replay phase')}
   return {choices:[g.prose?{finish_reason:'stop',message:{role:'assistant',content:g.prose}}:
     {finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:g.tools}}]}
 })
 assert.equal(wrongPhase,false,'fixture exhausted or phase mismatch')
 assert.equal(chunks.length,0,'unused replay groups')
 return r
}
export async function parent(){
 const c=await setup('gu'),r=await replay(c,group(prior('gu')))
 assert.ok(r.committed&&r.after.天地灵宝.受蛊人===han&&r.events.length===1)
 assert.ok(r.next.includes(r.events[0].summary))
 return r
}
const lines=(text,re,max=4)=>text.split('\n').filter(x=>re.test(x)).map(x=>x.slice(0,165)).slice(0,max)
export function extra(c,r){
 const e=b.extra(c,r)
 const messages=r.log.flatMap(x=>x.messages.filter(m=>m.role==='tool')).map(m=>{try{return JSON.parse(m.content)}catch{return null}}).filter(Boolean)
 const unique=items=>[...new Set(items.map(x=>JSON.stringify(x)))].map(JSON.parse)
 e.clockBefore=c.b.before.时间
 e.late=unique(messages.filter(x=>x.accepted&&x.panelId).map(x=>({panel:x.panelId,seconds:x.result?.elapsedSeconds??x.elapsedSeconds??x.result?.耗时秒??x.result?.生产?.耗时秒,
   time:x.result?.时间,changes:x.result?.变化??x.result?.生产?.变化})))
 e.writingClaims=lines(r.brief,/四旬|结契|被施蛊|死者|尸身|石桌|炼制|个时辰/,7)
 if(r.committed){
  e.clockAfter=r.after.时间
  e.nextClock=lines(r.next,/7217|申时|戌时|酉时/)
  e.nextContract=lines(r.next,/问心蛊|保留性格和自由意识/,2)
  e.nextDead=lines(r.next,/厉无常.{0,9}(尸身|尸体|已死|死去|遗体)/)
  e.meta={statHash:r.meta.statHash,swipe:r.meta.swipe,floor:r.meta.floor}
  e.skillDelta=Object.fromEntries(Object.entries(r.after.人物[r.after.玩家名].技艺.生产类).map(([k,v])=>[k,v-c.b.before.人物[c.b.before.玩家名].技艺.生产类[k]]).filter(([,v])=>v))
 }
 return e
}
