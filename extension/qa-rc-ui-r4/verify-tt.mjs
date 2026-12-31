// 只读本轮合成 TT 便携环境，核对文件、原生刷新、角色排序、导入回执和重启后的原档。
// node extension/qa-rc-ui-r4/verify-tt.mjs <专用测试目录> <便携目录名>
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,realpathSync,existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {createHash} from 'node:crypto'

const [folder,portable]=process.argv.slice(2)
assert.match(portable,/^remake-c-\w{6}$/)
const dir=join(folder,'native',portable)
const first=join(folder,'start.log'),second=join(folder,'restart.log')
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
          assert.equal(name,'本格修仙-Remake · dd72cea3')
          assert.equal(e.cultivation_remake_release,'official/dd72cea341d5a2b5dfd8e85c8495a36f5d3c6adc6f37b7ebee62039e942abf12')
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
assert.equal(chat.length,5)
const initial=hash(JSON.stringify(chat[0].variables))
for(const log of [a,b])assert(log.includes('disk 5 1 '+initial))
const modulePath='src/entry-import.mjs'
const installed=readFileSync(join(data,'extensions/cultivation-remake',modulePath))
assert(installed.equals(readFileSync(join(folder,'packs/regular/cultivation-remake',modulePath))))
const refresh=events(a,'refresh')
assert.deepEqual(refresh.map(e=>e.i),[1,2,3])
for(const {before,fresh,after,pending} of refresh){
  assert(before.same&&!before.shallow&&fresh.shallow&&!fresh.same&&after.same&&!after.shallow&&pending)
  assert.equal(before.count,after.count)
  assert.equal(before.idx,after.idx)
}
const sorting=JSON.parse(readFileSync(join(folder,'ordering.log'),'utf8'))
assert.deepEqual(sorting.map(([i])=>i),[1,2,3,4,1])
assert.deepEqual(sorting[0],sorting.at(-1))
assert.notDeepEqual(sorting[0][1],sorting[1][1])
assert.notDeepEqual(sorting[2][1],sorting[3][1])
for(const [,shown,underlying] of sorting){
  assert.deepEqual(underlying,[0,1,2,3,4,5])
  assert.deepEqual([...shown].sort(),underlying)
}
assert.deepEqual(events(b,'sorting').map(e=>e.shallow),[6,6,6,6,6])
console.log('PASS 三次原生刷新均重新补读且未误确认。界面排序变化，底层索引保持不变')
assert.equal(pair.added,2)
assert.deepEqual(events(b,'twins-verdict')[0].shallow,[false,false])
assert.deepEqual(events(b,'cancel').map(e=>e.mode),['twins'])
assert.deepEqual(events(a,'result').map(e=>[e.rows,e.story,e.verdict]),[[3,true,'OK'],[5,true,'OK']])
assert.deepEqual(events(a,'tool').filter(t=>t.name==='advance_scene').map(t=>t.duration),[{value:900,unit:'秒'}])
const slot=chat[4].variables[chat[4].swipe_id??0]
assert(slot.remake_meta.candidateId&&!slot.remake_pending&&chat[3].is_user)
assert(chat[3].mes.includes('一刻钟')&&chat[4].mes.includes('一刻钟'))
assert.equal(slot.remake_meta.panels['1'].data.经过时间,'15分')
assert.equal(slot.remake_meta.verdict,'OK')
assert.equal(slot.stat_data.时间.时辰,'酉时')
assert.equal(slot.stat_data.时间.秒,300)
assert.deepEqual(events(b,'reloaded')[0].time,slot.stat_data.时间)
assert.deepEqual(events(b,'atlas-result'),[{step:'atlas-result',result:'ok',chatUnchanged:true}])
const touch=lines(join(folder,'gesture.log')),sizes=lines(join(folder,'keyboard.log'))
const scroll=touch.find(l=>l.startsWith('drag '))?.match(/^drag 40 scroll ([.\d]+) \1$/)?.[1]
assert(scroll&&touch.includes('PASS map touch, focus, scroll '+scroll))
assert.equal(touch.filter(l=>l.includes('visible: [ true, true, true, true, true, true ]')).length,7)
assert.equal(sizes.filter(l=>l.startsWith('hit [ true, true,')).length,28)
assert(sizes.includes('same frame 74 0')&&sizes.includes('before '+scroll)&&sizes.includes('after '+scroll))
assert(sizes.includes('PASS search during viewport reduction, resize at 150%, restore'))
console.log('PASS 入口、时间推进、重启、窄屏地图、焦点与聊天未改写')
