// Replay the exact six recorded planning responses in the B controller fixture. No live sender.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {check} from './overlay.mjs'
const read=file=>execFileSync('git',['show','e0dba1f23659f89e2401f9c7053624104ed6e02f:extension/qa-story-r8/'+file],{encoding:'utf8'})
const original=JSON.parse(read('gu.json'))
const prose=read('cases.mjs').match(/export const guBody='([^'\n]+)'/)[1]
const load=p=>import(pathToFileURL(resolve(process.env.REMAKE_B_PACK,'cultivation-remake',p+'.mjs')))
const {buildOpening,openingMessage}=await load('src/opening-state')
const {presetChoices}=await load('ui/opening/choices')
const {data,play}=await import(pathToFileURL(resolve(process.env.REMAKE_B_FIXTURES,'host.mjs')))
check()
assert.deepEqual(original.row.calls,{deepseek:6,gemini:0})
assert.equal(original.row.committed,false)
// A6 opening('gu') used by A8. Assert generated IDs against both real get_character calls.
const start=buildOpening(data,{...presetChoices(1),name:'谢云桥',relic:'gu',
  prose:'你和同门林弦、周砚在客店院中晾药。林弦正翻着竹匾里的药材，周砚在旁理顺草绳。',
  partners:[{name:'林弦',sex:'女',race:'人族',L:1,relation:'同门',appearance:'一身青衫',personality:'做事细致，担心受潮，急着晾好药材'},
    {name:'周砚',sex:'男',race:'人族',L:1,relation:'同门',appearance:'穿灰布衣',personality:'耐心寡言，专心理绳'}]})
assert.ok(Object.values(start.save.人物).every(p=>p.寿元.年龄>=18))
const people=start.save.人物
assert.deepEqual([people.林弦.人物ID,people.周砚.人物ID].sort(),original.requests[3].calls.map(c=>c.args.id).sort())
const chat=[openingMessage(start,'合成场景')]
let committedHash
for(const [word,expected] of [['未拒绝命令',true],['并未拒绝命令',true],['拒绝命令',false]]){
  const requests=structuredClone(original.requests)
  const beat=requests.at(-1).calls[0].args.beats[2]
  assert.ok(beat.summary.includes('未拒绝命令'))
  beat.summary=beat.summary.replace('未拒绝命令',word)
  let step=0
  const result=await play({chat,order:original.order},({provider})=>{
    const rec=requests[step++]
    if(step===7){
      assert.equal(provider,'gemini')
      return {choices:[{finish_reason:'stop',message:{role:'assistant',content:prose}}]}
    }
    assert.equal(provider,'deepseek')
    assert.ok(step<=8)
    const calls=rec?rec.calls:[{tool:'submit_settlement',args:{verdict:'OK'}}]
    const tool_calls=calls.map(({tool,args},i)=>({id:'r8_'+step+'_'+i,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  })
  const {committed,after,log}=result
  console.log(word,step,committed,result.meta?.statHash??result.result.result?.errors)
  assert.equal(committed,expected)
  assert.equal(step,expected?8:6)
  const receipts=log.flatMap(x=>x.messages).filter(m=>m.role==='tool').map(m=>JSON.parse(m.content))
  assert.ok(receipts.some(r=>r.error?.includes('不接受参数 mvu')))
  assert.equal(log.flatMap(x=>x.calls).filter(t=>t.name==='use_relic').length,1)
  if(committed){
    assert.equal(after.天地灵宝.受蛊人,people.周砚.人物ID)
    committedHash??=result.meta.statHash
    assert.equal(result.meta.statHash,committedHash)
    assert.ok(result.next.includes('周砚')&&result.next.includes('保留性格和自由意识'))
    assert.equal(result.events.length,0)
    assert.equal(result.prose,prose)
  }else{
    assert.ok(!result.step&&!result.prose)
    assert.match(JSON.stringify(result.result.result.errors),/周砚受问心蛊约束/)
  }
}
