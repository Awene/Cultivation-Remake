// 只读 R2 隔离便携目录和脱敏的本机回包日志。不会启动进程或发送请求。
import {readFileSync,readdirSync,existsSync,realpathSync} from 'node:fs'
import {join,basename} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const [, ,dir,start,verify]=process.argv
assert(dir&&start&&verify,'需要指定本组隔离目录、启动日志和重启日志')
const root=realpathSync(dir)
assert.match(basename(root),/^remake-c-\w{6}$/)
for(const file of ['portable.flag','.qa-c','data/default-user/extensions/zz-remake-c/manifest.json']){
  assert(existsSync(join(root,file)))
}
const sum=x=>createHash('sha256').update(x).digest('hex').slice(0,16)
const cardDir=join(root,'data/default-user/characters')
assert.equal(realpathSync(cardDir),cardDir)
const names=readdirSync(cardDir).filter(f=>f.includes('3d38c594')&&f.endsWith('.png'))
assert.equal(names.length,4)
const actual=names.sort().map(f=>{
  const path=join(cardDir,f)
  assert.equal(realpathSync(path),path)
  const bytes=readFileSync(path),refs=new Set()
  for(let p=8;p+12<=bytes.length;){
    const n=bytes.readUInt32BE(p)
    if(bytes.toString('ascii',p+4,p+8)==='tEXt'){
      const pair=bytes.toString('latin1',p+8,p+8+n).split('\0')
      if(['chara','ccv3'].includes(pair[0])){
        const {data}=JSON.parse(Buffer.from(pair[1],'base64').toString('utf8'))
        const e=data.extensions
        assert.equal(data.name,'本格修仙-Remake · 3d38c594')
        assert.equal(e.cultivation_remake_release,'official/3d38c594472791fd64e154327b9abda941899db4bf6bf54b78189436aecdf6e6')
        assert.equal(e.cultivation_remake_opening,true)
        assert.equal(e.cultivation_remake_bound,true)
        assert(/^[0-9a-f]{32}$/.test(e.cultivation_remake_import_id))
        refs.add(sum(e.cultivation_remake_import_id))
      }
    }
    p+=n+12
  }
  assert.equal(refs.size,1)
  return [f,...refs]
})
const read=file=>readFileSync(file,'utf8').split(/\r?\n/)
const [a,b]=[start,verify].map(read)
assert.equal(a[0],'isolated '+basename(root)+' start')
assert.equal(b[0],'isolated '+basename(root)+' verify')
const steps=(log,step)=>log.filter(l=>l.startsWith('{')).map(l=>JSON.parse(l)).filter(r=>r.step===step)
for(const log of [a,b]){
  assert.deepEqual(steps(log,'receipts').map(r=>r.items),[actual])
  assert.deepEqual(steps(log,'failed'),[])
  assert.equal(steps(log,'done')[0].count,5)
}
assert.equal(steps(a,'start')[0].cards,0)
assert.equal(steps(b,'start')[0].cards,4)
assert.equal(steps(a,'cancel').length,3)
assert.deepEqual(steps(a,'recheck').map(r=>[r.kind,r.deliveries]),[['switch',0],['position',0],['restore',0]])
const successes=steps(a,'imported')
assert.deepEqual(successes.map(r=>r.mode),['start','duplicate','race'])
const byAvatar=new Map(actual)
for(const r of successes){
  assert(r.outcome==='verified'&&r.same&&r.release&&r.name&&r.dataName&&!r.shallow&&r.added===1)
  assert.equal(byAvatar.get(r.avatar),r.ref)
}
assert.equal(new Set(successes.map(r=>r.ref)).size,3)
const [foreign]=steps(a,'foreign')
assert.equal(foreign.state,'pending')
assert.equal(byAvatar.get(foreign.avatar),successes[0].ref)
assert(!successes.some(r=>r.avatar===foreign.avatar))
const disk=a.find(l=>l.startsWith('disk 5 1 '))
assert(disk&&b.includes(disk))
const chats=join(root,'data/default-user/chats')
assert.equal(realpathSync(chats),chats)
const sessions=readdirSync(chats,{recursive:true}).filter(f=>f.endsWith('.jsonl')).map(f=>{
  const path=join(chats,f)
  assert.equal(realpathSync(path),path)
  return read(path).filter(Boolean).map(x=>JSON.parse(x)).filter(row=>Object.hasOwn(row,'mes'))
})
const originals=sessions.filter(rows=>rows.length===5&&rows[0].variables?.[0]?.stat_data?.天地灵宝?.标识==='furnace')
assert.equal(originals.length,1)
const [original]=originals
assert.equal('disk 5 1 '+sum(JSON.stringify(original[0].variables)),disk)
assert.equal(original[2].swipe_id,1)
assert.equal(original[2].swipes.length,2)
const ids=original[2].variables.map(slot=>slot.remake_meta.candidateId.slice(0,8))
assert.equal(new Set(ids).size,2)
assert.deepEqual(ids,steps(a,'switched')[0].ids)
assert.equal(steps(a,'duplicate preserved')[0].rows,3)
const [backup]=steps(a,'backup')
assert.equal(backup.snapshots,3)
assert(backup.reasons.some(s=>s.includes('原件')))
const end=original[4].variables[original[4].swipe_id??0]
assert(end.remake_meta.candidateId&&!end.remake_pending)
assert.equal(end.remake_meta.panels['1'].data.经过时间,'15分')
assert.deepEqual(steps(a,'result').map(r=>[r.rows,r.story,r.verdict]),[[3,true,'OK'],[3,true,'OK'],[5,true,'OK']])
const [last]=steps(b,'reloaded')
assert.deepEqual(last.time,end.stat_data.时间)
assert.equal(last.time.时辰,'酉时')
assert.equal(last.time.秒,300)
assert.equal(last.verdict,'OK')
console.log('原生角色 4 张，操作 3 次，交错旧卡未确认。PNG、两次角色库、首楼摘要及 5 楼核验一致。')
