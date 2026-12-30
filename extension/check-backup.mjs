// 隔离压力样本，不读真实聊天。默认 5000 轮，每楼两个候选，5 楼热、295 楼压缩。
import { gzipSync } from 'node:zlib'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {describeRelease,dataFiles,createReleases,planD} from './cultivation-remake/src/release-context.mjs'
import {stateHash,bindSnapshot,makeBinding,contentReference} from './cultivation-remake/src/snapshot.mjs'
import {createValleyState} from './cultivation-remake/src/save-codec.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {projectChat} from './cultivation-remake/src/backup.mjs'
import {openBackup,sealBackup} from './cultivation-remake/src/backup-file.mjs'
import {validateBackupChat} from './cultivation-remake/src/backup-graph.mjs'
const total=Number(process.argv[2]??5000)
assert.ok(Number.isInteger(total)&&total>0&&total<=5000)
const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data=Object.fromEntries(Object.entries(dataFiles).map(([k,n])=>[k,read(n)]))
const manifest=await describeRelease(data)
const releases=createReleases({initial:manifest.releaseId,currentGeneration:1,entries:[{manifest,engine:planD,load:async()=>data}]})
const ref=contentReference(await releases.load()),state=createValleyState(data)
const zipped=gzipSync(JSON.stringify(state)).toString('base64')
const chat=[{mes:'雪谷'}]
let parent=null,memoryParent=null
const delta={newEvents:[],updatedEvents:[]},panels={}
const statHash=stateHash({stat_data:state,remake_meta:{memoryDelta:delta,panels}})
for(let i=1;i<=total;i++){
  const input='第 '+i+' 轮，原地等待。',floor=i*2
  const swipes=[0,1].map(s=>'雪谷 '+i+' · '+s+'。'+'风雪暂歇，山路仍在。'.repeat(50))
  const variables=swipes.map((text,swipe)=>{
    const meta={floor,swipe,commitVersion:hashText(i+'_'+swipe),textHash:hashText(text),inputHash:hashText(input),
      statHash,memoryParent,memoryDelta:delta,panels,verdict:'OK'}
    bindSnapshot(meta,makeBinding(ref,parent),'op-'+i+'-'+swipe)
    return {remake_meta:meta,...total-i<5?{stat_data:state}:total-i<300?{remake_gzip:zipped}:{remake_expired:true}}
  })
  parent=variables[1].remake_meta
  memoryParent=hashText(JSON.stringify([memoryParent,floor,1,parent.commitVersion,parent.textHash]))
  chat.push({is_user:true,mes:input},{swipe_id:1,mes:swipes[1],swipes,variables})
}
const start=performance.now()
const projection=projectChat(chat)
assert.deepEqual(projection.issues,[])
const body=JSON.stringify(await sealBackup({kind:'chat',source:'a17cc2d9',chat:projection.chat,manifests:[manifest]}))
const after=performance.now()
const restored=await openBackup(body)
const checked=await validateBackupChat(restored.chat,{load:releases.load})
const end=performance.now()
assert.equal(checked.candidates,total*2)
assert.equal(checked.snapshots,Math.min(300,total)*2)
console.log(JSON.stringify({...checked,bytes:Buffer.byteLength(body),exportMs:Math.round(after-start),
  readAndVerifyMs:Math.round(end-after),peakRssMiB:Math.round(process.resourceUsage().maxRSS/1024)}))
