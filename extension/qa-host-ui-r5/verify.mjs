// With no arguments this checks only the redacted evidence beside this file.
// --capture reads the isolated R5 scratch data, never a TT process or application profile.
import {readFileSync,realpathSync,readdirSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const read=f=>readFileSync(f,'utf8')
const data=new URL('./cases.json',import.meta.url)
function capture(){
  const root=realpathSync('F:/Cultivation-Remake-ReleaseQA/rc-c-r5-1e4dd6f')
  const portable=join(root,'native','remake-c-2xJ4yJ'),user=join(portable,'data/default-user')
  for(const f of ['portable.flag','.qa-c','data/default-user/extensions/zz-remake-c/manifest.json']){
    const path=join(portable,f)
    assert(existsSync(path)&&realpathSync(path)===path)
  }
  const bundle=join(user,'extensions/cultivation-remake/src/bundled.mjs')
  const expected=JSON.parse(read(new URL('../qa-rc-candidate-r4/packages.json',import.meta.url)))
  assert.equal(createHash('sha256').update(readFileSync(bundle)).digest('hex'),expected.packages.regular.bundled)
  const dir=join(user,'chats')
  const files=readdirSync(dir,{recursive:true}).filter(f=>f.endsWith('.jsonl'))
  assert.equal(files.length,1)
  const file=join(dir,files[0])
  assert.equal(file,realpathSync(file))
  const messages=read(file).trim().split(/\r?\n/).map(x=>JSON.parse(x)).filter(x=>'mes' in x)
  assert.equal(messages.length,5)
  assert.equal(messages[0].variables[0].stat_data.天地灵宝.标识,'furnace')
  assert.equal(messages[3].mes,'天快黑了，我先不赶路，就在这儿歇二十分钟。')
  const ids=[]
  for(const i of [2,4]){
    const m=messages[i]
    assert.equal(m.swipes.length,2)
    assert.equal(m.mes,m.swipes[m.swipe_id])
    assert.equal(m.swipe_id,i===2?1:0)
    assert.equal(m.variables.length,2)
    for(const [j,v] of m.variables.entries()){
      assert(!v.remake_pending&&v.remake_meta.verdict==='OK')
      assert.equal(v.remake_meta.swipe,j)
      assert.equal(v.remake_meta.floor,i)
      assert(m.swipes[j].includes(['你在雪谷中停下脚步','雪落在肩头','你留在雪谷原地','你在风雪里等了'][i-2+j]))
      const t=v.stat_data.时间
      assert.deepEqual([t.时辰,t.秒],i===2?['申时',6600]:['酉时',600])
      ids.push(v.remake_meta.candidateId)
    }
  }
  assert.equal(new Set(ids).size,4)
  const lines=name=>read(join(root,name+'.log')).split(/\r?\n/)
  const items=name=>lines(name).filter(l=>l.startsWith('{')).map(x=>JSON.parse(x))
  const boot=['start','paired','open','idle','listen','reboot','edge'].map(name=>{
    const log=lines(name)
    assert(log.includes('TT count=0'))
    const ms=key=>Number(log.find(x=>x.startsWith(key+' '))?.split(' ')[1])||null
    return {name,failed:log.some(l=>/FAIL boot|Error: 扩展未启动/.test(l)),launch:ms('launchedMs'),loaded:ms('loadedMs')}
  })
  const runs=[['continue2','scroll'],['reboot'],['edge']].map(names=>{
    const records=names.flatMap(items),summary=records.find(r=>r.kind==='summary')
    const clicks=summary.history.filter(e=>e[0]==='click')
    const selected=records.filter(r=>r.kind==='selection').map(r=>{
      const click=r.events.find(e=>e[0]==='click')
      const pos=clicks.findIndex(c=>c[1]===click[1])
      assert(pos>=0)
      const event=summary.history.find(e=>e[0]==='MESSAGE_SWIPED'&&e[1]>click[1]&&e[1]<(clicks[pos+1]?.[1]??Infinity))
      assert.deepEqual(r.before.ids,r.after.ids)
      assert(r.before.text&&r.after.text&&r.before.total===2&&r.after.total===2)
      assert(r.before.verdict==='OK'&&r.after.verdict==='OK')
      assert.equal(r.before.calls,r.after.calls)
      assert(r.before.hit&&r.before.enabled&&!r.before.anim&&!r.before.busy)
      assert(!click[5]&&!click[9]&&click[7]===!r.dom)
      assert.equal(click[6],r.d)
      if(!r.dom){
        const down=r.events.find(e=>e[0]==='pointerdown')
        assert(down[7]&&down[8]&&click[8]&&down[1]<=click[1])
      }
      return {label:r.label,mouse:click[7],direction:r.d,floor:click[2],start:click[3],state:click[4],at:click[1],
        event:event?[event[1],event[3],event[6]]:null,ok:r.ok,end:r.after.n,observed:r.after.at}
    })
    for(const m of records.filter(r=>r.kind==='disk')){
      assert(m.ok&&m.read.every(s=>s.text&&s.ok))
    }
    return {selected,checkpoints:records.filter(r=>r.kind==='disk').map(d=>[d.label,...d.read.map(s=>{
      assert.deepEqual(s.ids,ids.slice(s.i-2,s.i).map(x=>x.slice(0,10)))
      return s.n
    })]),calls:summary.calls.length,quick:records.find(r=>r.kind==='quick')?.inserted??null}
  })
  const during=items('scroll').find(r=>r.kind==='during')
  for(const side of [during.left,during.right])assert(side.sw==='swiping'&&side.busy&&!side.hit&&!side.enabled)
  assert(items('edge').some(r=>r.kind==='transition'&&r.s.sw==='swiping'&&r.s.hit&&r.s.enabled))
  return {ids:ids.map(x=>x.slice(0,10)),boot,runs}
}
const raw=process.argv[2]==='--capture'
const evidence=raw?capture():JSON.parse(read(data))
const {ids,boot,runs}=evidence
assert.equal(new Set(ids).size,4)
assert.deepEqual(boot.map(b=>b.failed),[true,true,true,true,true,false,false])
assert.deepEqual(runs.map(r=>r.calls),[18,0,0])
assert.deepEqual(runs.map(r=>r.quick),[true,true,null])
const rows=runs.flatMap(r=>r.selected)
assert.equal(rows.length,20)
assert.equal(rows.filter(r=>r.mouse).length,16)
assert.equal(rows.filter(r=>r.state==='none').length,19)
for(const c of rows){
  assert.equal(c.start,c.direction==='left'?1:0)
  if(c.state==='none'){
    assert(c.ok&&c.event&&c.event[0]>=c.at)
    assert.equal(c.end,1-c.start)
    assert.equal(c.event[1],c.end)
    assert.equal(c.event[2],ids[c.floor-2+c.end])
  }else{
    assert.equal(c.state,'swiping')
    assert(!c.ok&&c.mouse&&c.event===null&&c.end===c.start&&c.observed-c.at>=6500)
    assert.equal(c.label,'restart-fastb')
  }
}
for(const r of runs){
  assert.deepEqual(r.checkpoints.at(-1).slice(1),[1,0])
}
assert.deepEqual(runs[1].checkpoints[0].slice(1),[1,0])
assert.deepEqual(runs[1].checkpoints.find(([name])=>name==='timeout-restart-fastb').slice(1),[1,1])
assert.deepEqual(runs[2].checkpoints[0].slice(1),[1,0])
if(raw)console.log(JSON.stringify(evidence,null,2).replace(/\{\s+"label": "[^{}]+?\}/g,s=>JSON.stringify(JSON.parse(s))))
else console.log('19 idle switches matched 19 host events. One busy click stayed unselected. Reopen and disk checkpoints agree.')
