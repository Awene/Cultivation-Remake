// B01 全部样本，或 --mixed 只跑逐楼新增人物、逐候选不同的对照组。
import assert from 'node:assert/strict'
import {volumeFixture} from './qa-backup-fixture.mjs'
const {service,sample,BACKUP_LIMITS,HOT_REPLIES,readStat,stateHash}=await volumeFixture()
const scenarios=[[300,2,false],[300,1,true],[283,2,true],[284,2,true],[300,2,true],[300,2,true,true]]
for(const [turns,count,large,dynamic=false] of process.argv.includes('--mixed')?scenarios.slice(-1):scenarios){
  const {chat,expanded}=sample(turns,count,large,dynamic)
  const source=service(chat,'source'),target=service([],'other')
  const {file,issues}=await source.api.exportChat()
  assert.deepEqual(issues,[])
  const text=JSON.stringify(file)
  const result=await target.api.inspectFile(text)
  assert.ok(result.canImport,JSON.stringify(result.issues))
  assert.equal(result.candidates,turns*count)
  assert.equal(target.writes(),0)
  await target.api.importCopy(result.token)
  assert.equal(target.writes(),1)
  assert.equal(source.writes(),0)
  await target.st.reloadCurrentChat()
  const copy=target.st.chat
  for(let i=1;i<=turns;i++){
    const row=copy[2*i]
    assert.equal(row.swipe_id,count-1)
    for(const [s,v] of row.variables.entries()){
      assert.deepEqual(v.remake_meta,chat[2*i].variables[s].remake_meta)
      if(v.remake_gzip)assert.equal(typeof v.remake_gzip,'string')
      if(i===1||i===turns||i===turns-HOT_REPLIES||i===Math.floor(turns/2)){
        const stat=await readStat(v)
        assert.equal(stateHash({...v,stat_data:stat}),v.remake_meta.statHash)
        if(dynamic){
          assert.equal(stat.人物.沈青舟.持有.灵石,i*10+s)
          assert.equal(Object.keys(stat.人物).length,3+Math.ceil(i/3))
        }
      }
    }
  }
  console.log(JSON.stringify({turns,count,large,dynamic,expanded,limit:BACKUP_LIMITS.expanded,
    bytes:Buffer.byteLength(text),format:file.version,blocks:file.files.find(f=>f.path==='blocks.json')?.data.length,
    verified:result.verified,restored:result.snapshots,peakMiB:Math.round(process.resourceUsage().maxRSS/1024)}))
}
