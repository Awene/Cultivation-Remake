// Preserve the distinction between an interrupted turn, an accepted refusal and a real commit.
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const [,,root,dest,...modes]=process.argv
const read=file=>readFileSync(resolve(root,file),'utf8')
const evidence={}
const failed=[]
function check(what,ok){
 if(!ok){failed.push(what);console.error(what)}
}
const modesAll=['stream','siblings','intent','claims','pay','life']
for(const mode of modes.length?modes:modesAll){
 assert(modesAll.includes(mode))
 const filename='logs/native-'+mode+'.log'
 const rows=read(filename).trim().split(/\r?\n/).map(x=>JSON.parse(x))
 assert.ok(rows.every(x=>x.mode===mode&&x.step!=='failed'))
 assert.equal(rows[0].checked,849)
 assert.deepEqual(rows.filter(x=>x.step==='closed').map(x=>x.pass),[1,2])
 assert.deepEqual(rows.filter(x=>x.step==='done').map(x=>x.pass),[1,2])
 evidence[mode]=rows
 const n=rows.filter(x=>x.step==='case').length
 assert.equal(n,{stream:16,siblings:10,intent:11,claims:12,pay:7,life:0}[mode])
 assert.equal(rows.filter(x=>x.step==='readback').length,n)
 assert.equal(rows[0].cases,n)
 if(mode==='life'){
    assert.equal(rows.find(x=>x.step==='button').blocked,'LIFE_ENDED')
    assert.equal(rows.find(x=>x.step==='death-panel').visible,1)
    assert.equal(rows.find(x=>x.step==='swipe').points,2)
    const [a,b]=rows.filter(x=>x.step==='done')
    assert.equal(a.continued,'committed')
    assert.equal(a.digest,b.digest)
    assert.equal(b.rows,9)
    continue
 }
 const inputs=JSON.parse(read('native-inputs/'+(mode==='siblings'?'stream':mode)+'.json'))
 for(const a of rows.filter(x=>x.step==='case')){
   const {name}=a,k=mode+'/'+name
   const item=inputs.find(x=>x.name===name)
   const get=step=>rows.find(x=>x.name===name&&x.step===step)
   const b=get('readback'),live=get('before-reload')
   assert.ok(item&&get('staged')&&a.diskMatch&&b.diskMatch&&b.sameDisk,k)
   for(const key of ['committed','pending','recipient','remembered','disk','rows','slots','sourceDigest']){
     assert.deepEqual(a[key],b[key],k+' '+key)
   }
   if(b.committed&&!['siblings','stream'].includes(mode))assert.equal(b.offered,!b.recipient,k)
   const valid=a.committed&&b.committed&&a.verdict==='OK'&&b.verdict==='OK'
   const noMemory=!a.remembered&&!a.disk.memory&&!a.disk.remembered
   const hidden=x=>!x.display&&!x.statusName
   if(mode==='stream'||mode==='siblings'){
     const fault=item.fault
     if(fault!=='introduce'){
        check(k+' anonymous',!a.disk.name&&!b.disk.name&&!live.disk.name&&hidden(a.surface)&&hidden(b.surface)
          &&hidden(live.after)&&!live.first&&!live.sentName&&rows.filter(x=>x.step==='flight'&&x.name===name).every(hidden))
     }
     if(mode==='stream'){
        check(k+' action',a.prose===1&&live.flight.visible&&live.flight.viewport)
        if(fault==='introduce')check(k+' self',valid&&a.remembered&&a.disk.disclosed&&a.surface.display&&b.surface.display)
        else if(fault==='idle')check(k+' quiet',valid&&a.remembered&&a.surface.alias&&!a.disk.disclosed)
        else{
          check(k+' not committed',!a.committed&&noMemory)
          if(fault==='leak')check(k+' pending',a.pending&&a.recovery==='PAUSED_HARD_CONFLICT')
          if(fault==='wrong-return')check(k+' disagreement',live.changed&&live.result.includes('不一致'))
          if(fault==='interrupt')check(k+' disconnect',live.dropped)
          if(fault==='cancel')check(k+' stopped',live.stop)
        }
     }else{
        const s=get('switched'),i=fault==='interrupt'?1:0
        const good=i?s.left:s.right,bad=i?s.right:s.left
        check(k+' select',s.prose===2&&good?.visible&&bad?.visible&&good.swipe===1-i&&bad.swipe===i&&hidden(good)&&hidden(bad))
        check(k+' isolation',good?.alias&&good.meta&&good.event&&!bad.meta&&!bad.event&&!bad.raw&&
          a.slots[1-i]?.committedEvent&&!a.slots[i]?.memory&&!a.slots[i]?.settled&&a.slots.every(x=>!x.name))
     }
   }else if(item.targets){
     const target=item.expected==='韩映雪'?'npc_fj_04_002':item.expected==='厉无常'?'npc_enemy_li':null
     if(name==='modify')check(k+' wrong target blocked',!valid&&!a.prose&&a.rows===item.rows.length&&a.disk.priorSame&&!a.granted)
     else{
       check(k+' target',valid&&a.recipient===target&&a.prose===1&&b.seen&&b.offered===!target&&a.granted===!!target)
       if(item.targets.length===2)check(k+' retry',a.receipts.length===2&&!a.receipts[0].granted&&a.receipts[1].granted)
     }
   }else if(mode==='claims'){
     const target=item.ability==='npc_fj_04_002'?item.ability:null
     if(/-(denied|retained)$/.test(name))check(k+' legal',valid&&a.recipient===target&&a.remembered===!!item.claim&&b.seen)
     else check(k+' conflict',!a.committed&&noMemory&&a.pending&&a.recovery==='PAUSED_HARD_CONFLICT')
   }else if(mode==='pay'){
     if(['duplicate','stale','wrong-story'].includes(name))check(k+' refuse',!a.committed&&noMemory&&
        (name==='wrong-story'?a.pending&&a.recovery==='PAUSED_HARD_CONFLICT':!a.prose&&a.disk.priorSame))
     else{
       const total=item.amounts.reduce((x,y)=>x+y)
       check(k+' transfer',valid&&a.prose===1&&a.surface.text.includes(item.text)&&b.surface.text.includes(item.text)
          &&a.receipts.length===item.amounts.length&&a.calls.filter(x=>x==='change_assets').length===item.amounts.length
          &&a.disk.delta.join(',')===[-total,total,0].join(','))
       let balance=a.disk.before[0]
       check(k+' payment panels',a.disk.panels.length===item.amounts.length&&a.disk.panels.every((p,i)=>{
          balance-=item.amounts[i]
          const receipt=a.receipts[i]
          const bag=receipt?.result?.背包
          return receipt.ok&&bag?.灵石变化===-item.amounts[i]&&bag.余额===balance&&
            p.id==='npc_fj_04_002'&&p.amount===item.amounts[i]&&p.display.some(line=>
            line.includes('韩映雪')&&line.includes('灵石 -'+p.amount+'，余额 '+balance))
       }))
     }
   }
 }
 console.log(mode,n)
}
if(!modes.length||modes.includes("life")){
 const keys=['C-native','C-verify'].map(name=>{
   const lines=read('logs/'+name+'.log').trim().split(/\r?\n/)
   assert.equal(lines.at(-1),'TT count=0')
   const disk=lines.find(l=>l.startsWith('disk '))
   assert.match(disk,/^disk 5 1 [a-f\d]{16}$/)
   const entries=lines.filter(l=>l.startsWith('{')).map(l=>JSON.parse(l))
   const select=['imported','result','manual','reloaded','twins-verdict','receipts']
   return {disk,events:entries.filter(e=>select.includes(e.step))}
 })
 const [a,b]=keys
 assert.equal(a.disk,b.disk)
 const receipts=s=>s.events.find(e=>e.step==='receipts').items
 assert.equal(receipts(a).length,4)
 assert.deepEqual(receipts(a),receipts(b))
 assert.equal(a.events.filter(e=>e.step==='imported'&&e.same&&e.release&&e.outcome==='verified').length,3)
 const results=a.events.filter(e=>e.step==='result')
 assert.deepEqual(results.map(e=>[e.rows,e.verdict,e.prose]),[[3,'OK',1],[5,'OK',1]])
 const reload=b.events.find(e=>e.step==='reloaded')
 assert.deepEqual(reload.time,results.at(-1).time)
 assert.equal(reload.time.时辰,'酉时')
 assert.equal(reload.time.秒,300)
 assert.equal(reload.verdict,'OK')
 assert.equal(b.events.find(e=>e.step==='twins-verdict').label,'unconfirmed')
 evidence.entry=keys
}
if(dest!=='-')writeFileSync(dest,JSON.stringify({evidence,failed},null,2)+'\n',{flag:'wx'})
if(failed.length)process.exitCode=1
