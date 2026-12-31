// 只读本轮合成 TT 便携环境，验证文件、导入回执、重启和恢复后的继续游玩。
// node extension/qa-rc-ui-r3/verify-tt.mjs <便携根目录> <启动日志> <重启日志>
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,realpathSync,existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {createHash} from 'node:crypto'

const [dir,first,second]=process.argv.slice(2)
assert(dir&&first&&second)
const root=realpathSync(dir)
assert.match(basename(root),/^remake-c-\w{6}$/)
for(const f of ['.qa-c','portable.flag','data/default-user/extensions/zz-remake-c/manifest.json'])
  assert(existsSync(join(root,f)))
const lines=f=>readFileSync(f,'utf8').trim().split(/\r?\n/)
const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,16)
const events=(log,step)=>log.filter(t=>t.startsWith('{')).map(t=>JSON.parse(t)).filter(t=>t.step===step)
const [a,b]=[first,second].map(lines)
assert.equal(a[0],'isolated '+basename(root)+' start')
assert.equal(b[0],'isolated '+basename(root)+' verify')
for(const log of [a,b]){
  assert.deepEqual(events(log,'failed'),[])
  assert.deepEqual(events(log,'atlas-result'),[{step:'atlas-result',result:'ok',chatUnchanged:true}])
  assert(log.includes('TT count=0'))
}
assert.equal(events(a,'start')[0].cards,0)
assert.equal(events(b,'start')[0].cards,4)
assert.deepEqual(events(a,'recheck').map(r=>[r.kind,r.deliveries]),[['switch',0],['position',0],['restore',0]])
assert.equal(events(a,'cancel').length,3)
const data=join(root,'data/default-user')
function readCard(file){
  const path=join(data,'characters',file)
  assert.equal(realpathSync(path),path)
  const buf=readFileSync(path),refs=new Set()
  for(let pos=8;pos+12<=buf.length;){
    const n=buf.readUInt32BE(pos)
    if(buf.toString('ascii',pos+4,pos+8)==='tEXt'){
      const [tag,value]=buf.toString('latin1',pos+8,pos+8+n).split('\0')
      if(['chara','ccv3'].includes(tag)){
        const {name,extensions:e}=JSON.parse(Buffer.from(value,'base64').toString('utf8')).data
        assert.equal(e.cultivation_remake_bound,true)
        const id=e.cultivation_remake_import_id
        if(file==='本格修仙-Remake.png'){
          assert.equal(id,undefined)
          assert.equal(e.cultivation_remake_release,undefined)
          refs.add('manual')
        }else{
          assert.equal(name,'本格修仙-Remake · 3248ed75')
          assert.equal(e.cultivation_remake_release,'official/3248ed757e9af455e21b8ba543f98eaaf8b60abbc81abe789a039b251836383f')
          assert.equal(e.cultivation_remake_opening,true)
          assert.match(id,/^[0-9a-f]{32}$/)
          refs.add(hash(id))
        }
      }
    }
    pos+=n+12
  }
  assert.equal(refs.size,1)
  return [...refs][0]
}
const cards=events(a,'receipts')[0].items
assert.equal(cards.length,4)
assert.deepEqual(cards,events(b,'receipts')[0].items)
for(const [file,ref] of cards)assert.equal(readCard(file),ref)
const accepted=events(a,'imported')
assert.deepEqual(accepted.map(r=>r.mode),['start','duplicate','race'])
assert.equal(new Set(accepted.map(r=>r.ref)).size,3)
for(const r of accepted){
  assert(r.same&&r.release&&r.name&&r.dataName&&r.outcome==='verified'&&!r.shallow&&r.added===1)
  assert.equal(new Map(cards).get(r.avatar),r.ref)
}
const [foreign]=events(a,'foreign')
assert.equal(foreign.state,'pending')
assert.equal(new Map(cards).get(foreign.avatar),accepted[0].ref)
const changed=events(a,'list-change').map(r=>r.rows)
assert(changed.some(rows=>rows.length===1&&!rows[0][1]))
assert(changed.some(rows=>rows.length===2&&rows.every(c=>c[1])))
assert(changed.some(rows=>rows.length===2&&rows.every(c=>!c[1]&&c[2])))
assert.equal(readCard('本格修仙-Remake.png'),'manual')
assert.deepEqual([...events(a,'manual'),...events(b,'manual')].map(r=>[r.rows,r.empty,r.original]),[[3,true,true],[5,true,true]])
const [pair]=events(b,'twins-library')
assert.deepEqual(events(b,'twins-verdict').map(r=>[r.count,r.label,r.sent]),[[2,'unconfirmed',1]])
assert.equal(pair.same,2)
assert.equal(new Set([...cards.map(x=>x[0]),...pair.avatars]).size,6)
for(const file of pair.avatars)assert.equal(readCard(file),pair.ref)
console.log('PASS 三份独立确认、一次迟到未误认、手动卡、两份同号拒绝、重启前后回执与原生 PNG 一致')
const chats=join(data,'chats')
const saves=readdirSync(chats,{recursive:true}).filter(file=>file.endsWith('.jsonl')).map(file=>{
  const path=join(chats,file)
  assert.equal(realpathSync(path),path)
  return lines(path).map(row=>JSON.parse(row)).filter(row=>'mes' in row)
})
const found=saves.filter(rows=>rows[0].variables?.[0]?.stat_data?.天地灵宝?.标识==='furnace')
assert.equal(found.length,1)
const [chat]=found
assert.equal(chat.length,7)
const initial=hash(JSON.stringify(chat[0].variables))
assert(a.includes('disk 5 1 '+initial)&&b.includes('disk 7 1 '+initial))
assert.deepEqual([...events(a,'result'),...events(b,'result')].map(r=>[r.rows,r.story,r.verdict]),[[3,true,'OK'],[5,true,'OK'],[7,true,'OK']])
for(const [log,i,term,seconds,elapsed,time] of [[a,4,'一刻钟',900,'15分',300],[b,6,'两刻钟',1800,'30分',2100]]){
  const slot=chat[i].variables[chat[i].swipe_id??0]
  assert(chat[i-1].is_user&&chat[i-1].mes.includes(term)&&chat[i].mes.includes(term))
  assert.deepEqual(events(log,'tool').filter(t=>t.name==='advance_scene').map(t=>t.duration),[{value:seconds,unit:'秒'}])
  assert(slot.remake_meta.candidateId&&!slot.remake_pending)
  assert.equal(slot.remake_meta.panels['1'].data.经过时间,elapsed)
  assert.equal(slot.remake_meta.verdict,'OK')
  assert.equal(slot.stat_data.时间.时辰,'酉时')
  assert.equal(slot.stat_data.时间.秒,time)
  if(i===4)assert.deepEqual(events(b,'reloaded')[0].time,slot.stat_data.时间)
}
console.log('PASS 5 楼重载到 7 楼，规划工具、正文、1 号面板、时间、核验、磁盘写入一致')
