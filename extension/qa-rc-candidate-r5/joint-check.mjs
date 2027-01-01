import {readFileSync,writeFileSync,readdirSync,realpathSync} from 'node:fs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {verifyCalls,combo} from './checks.mjs'
const [,,root,target]=process.argv
const read=p=>readFileSync(resolve(root,p),'utf8')
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {sep} from 'node:path'
// Reopen only this run's synthetic chat files after the second TT process has left.
const [profile,...others]=readdirSync(root).filter(k=>/^r5-joint-\w{6}$/.test(k))
assert.ok(profile&&!others.length,'fresh isolated joint profile required')
const folder=realpathSync(resolve(root,profile,'data/default-user/chats'))
assert.ok(folder.startsWith(realpathSync(root)+sep+profile+sep))
const paths=readdirSync(folder,{recursive:true})
const fixture=JSON.parse(read('native-inputs/joint.json'))
function normalize(v){
  if(!v?.remake_gzip)return v
  const {remake_gzip,...meta}=v
  return {...meta,stat_data:JSON.parse(gunzipSync(Buffer.from(remake_gzip,'base64')))}
}
function originalFloors(name,digest){
  const [relative,...more]=paths.filter(p=>p.endsWith(sep+'D4-joint-'+name+'.jsonl'))
  assert.ok(relative&&!more.length)
  const path=realpathSync(resolve(folder,relative))
  assert.ok(path.startsWith(folder+sep))
  const bytes=readFileSync(path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest)
  const actual=bytes.toString().trim().split(/\r?\n/).map(s=>JSON.parse(s)).filter(r=>'mes' in r)
  const original=fixture.find(t=>t.name===name).rows
  for(const [i,r] of original.entries()){
    assert.equal(actual[i].mes,r.mes)
    assert.equal(actual[i].swipe_id??0,r.swipe_id??0)
    assert.deepEqual(actual[i].variables?.map(normalize),r.variables?.map(normalize))
  }
  return original.length
}
const expected=JSON.parse(read('joint-tt.json'))
const lines=read('logs/native-joint.log').trim().split(/\r?\n/).map(x=>JSON.parse(x))
assert.ok(lines.every(x=>x.mode==='joint'&&x.step!=='failed'))
assert.equal(lines[0].checked,849)
assert.equal(lines[0].inputDigest,JSON.parse(read('native-inputs/index.json')).joint)
assert.equal(lines[0].cases,14)
for(const step of ['closed','done'])assert.deepEqual(lines.filter(x=>x.step===step).map(x=>x.pass),[1,2])
const results=[]
for(const item of expected){
  const {name}=item
  const get=step=>{
    const found=lines.filter(x=>x.name===name&&x.step===step)
    assert.equal(found.length,1,name+' '+step)
    return found[0]
  }
  const trace=get('trace'),a=get('case'),b=get('readback')
  assert.equal(get('staged').rows+a.disk.extra,b.rows)
  assert.equal(a.digest,b.digest)
  const priorRows=originalFloors(name,b.digest)
  assert.deepEqual(a.disk,b.disk)
  assert.deepEqual(a.knowledge,b.knowledge)
  assert.deepEqual(trace.calls,item.calls,name)
  verifyCalls(item,trace.receipts,trace.calls)
  if(item.expected==='OK'){
    assert.deepEqual(b.disk,item.disk)
    if(combo(name))assert.deepEqual(b.next,item.followup)
    if(['debut','cold','reveal'].includes(name)){
      for(const outcome of [a,b]){
        assert.equal(outcome.surface.shown,true)
        assert.equal(outcome.surface.name,name==='reveal')
      }
    }
  }else{
    assert.equal(b.disk.committed,false)
    if(item.expected==='PAUSED_HARD_CONFLICT'){
      assert.equal(a.pending,true)
      assert.equal(b.pending,true)
      assert.equal(b.recovery,'PAUSED_HARD_CONFLICT')
    }else assert.equal(b.disk.extra,0)
  }
  results.push({name,expected:item.expected,prose:trace.prose,calls:trace.calls,receipts:trace.receipts,
    disk:b.disk,knowledge:b.knowledge,next:b.next,recovery:b.recovery,rows:b.rows,view:b.surface,priorRows,sameAfterRestart:true})
}
console.log('TT joint checked',results.length)
if(target)writeFileSync(target,JSON.stringify(results,null,2)+'\n')
