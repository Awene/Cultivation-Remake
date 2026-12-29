// 离线合成 TT 消息。按生成器增加人物与随身定义，窗口内运行扩展实际压缩和预算逻辑。
// 同一人数档共用只读数值样本，避免为了测量先生成数 GB 的未压缩存档。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildOpening,openingMessage,stateHash} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {createNpcRegistry,installNpc} from './cultivation-remake/lib/npc/registry.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {chapterPosition} from './cultivation-remake/lib/memory/chapters.mjs'
import {prepareHistory,readStat,BUDGET} from './cultivation-remake/src/history.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),npcCatalog:read('characters')}
const open=buildOpening(data,{...presetChoices(1),name:'柳听雪'})
const first=openingMessage(open,'本格修仙')
const save=structuredClone(open.save)
const reg=createNpcRegistry({catalog:data.npcCatalog,save,seed:'offline-size-1',outfit:()=>'',dead:()=>false})
const snapshots=[]
const meta={
  panels:first.variables[0].remake_meta.panels,verdict:'OK',autoRepairs:[],softDriftNotes:[],
  chapterPosition:chapterPosition(save),
  memoryDelta:{newEvents:[{id:'钟声',summary:'在山路听见钟声，停下脚步等了片刻。',knownBy:['柳听雪'],type:'经历',quote:'远远传来了一阵钟声。'}],updatedEvents:[]}
}
for(let n=0;n<=100;n++){
  if(n){
    const {id}=data.npcCatalog[n-1]
    reg.execute('prepare_character',{id},save)
    installNpc(save,reg.drafts.get(id))
  }
  if(n>=93 || n>=13 && n<=20 || !n){
    const stat_data=structuredClone(save)
    snapshots[n]={stat_data,statHash:stateHash({stat_data,remake_meta:meta})}
  }
}
async function simulate(turns,chars,npcs,interval){
  const chat=[structuredClone(first)]
  const text='山道尽头，远远传来了一阵钟声。'.repeat(Math.ceil(chars/10)).slice(0,chars)
  const input='我在山道上稍等片刻，看看四下的动静。'
  const textHash=hashText(text),inputHash=hashText(input)
  for(let t=1;t<=turns;t++){
    const floor=t*2,n=t%interval===0?2:1
    const current=snapshots[Math.floor(npcs*t/turns)]
    const variables=Array.from({length:n},(_,swipe)=>{
      const remake_meta={...meta,floor,swipe,textHash,inputHash,commitVersion:hashText(t+'.'+swipe),memoryParent:'0'.repeat(16)}
      return t<=turns-301?{remake_meta,remake_expired:true}:
        {remake_meta:{...remake_meta,statHash:current.statHash},stat_data:current.stat_data}
    })
    chat.push({name:'柳听雪',is_user:true,is_system:false,mes:input,send_date:Date.now(),extra:{}},
      {name:'本格修仙',is_user:false,is_system:false,send_date:Date.now(),mes:text,extra:{},swipe_id:0,
        variables,swipes:Array(n).fill(text),swipe_info:Array(n).fill({send_date:Date.now(),extra:{}})})
  }
  const plan=await prepareHistory(chat)
  plan.apply()
  const bytes=chat.reduce((acc,m)=>acc+Buffer.byteLength(JSON.stringify(m))+1,3)
  assert.equal(bytes,plan.bytes)
  assert.ok(bytes<=BUDGET)
  assert.ok(await readStat(chat[(turns-plan.keep)*2].variables[0]))
  const start=performance.now()
  const again=await prepareHistory(chat)
  assert.equal(again.bytes,bytes)
  console.log({turns,chars,npcs,candidates:1+1/interval,MB:(bytes/1e6).toFixed(2),keep:plan.keep,
    rescanMs:Math.round(performance.now()-start)})
}
await simulate(1000,1500,20,5)
await simulate(5000,1500,100,5)
await simulate(5000,3000,100,1)
