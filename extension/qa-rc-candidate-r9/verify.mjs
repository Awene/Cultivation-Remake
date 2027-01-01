import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
const lab=resolve(process.argv[2]),sha=x=>createHash('sha256').update(x).digest('hex')
const pin=JSON.parse(readFileSync(new URL('./packages.json',import.meta.url)))
const txt=p=>readFileSync(join(lab,p),'utf8').replaceAll('\r','')
const log=name=>txt('logs/'+name+'.log')
const list=name=>log(name).trim().split('\n')
const json=name=>JSON.parse(txt(name+'.json'))
const result={runtime:pin.runtime,release:pin.release,cost:{externalCalls:0,DeepSeekCNY:0,GeminiUSD:0,reserved:0},
  prompt:json('prompt'),tests:{}}
assert.deepEqual(pin,json('packages'))
assert.equal(result.prompt.combined,'21a144d6fd4740649f203f9cc7da1482e2640d329597befe848fd361a22b26ae')
for(const [key,p] of Object.entries(pin.packages)){
 assert.equal(sha(readFileSync(join(lab,key+'.sha256'))),p.sha256)
 assert.ok(log('frozen').includes(p.sha256))
 assert.equal(p.changed.length,17)
 assert.equal(p.eolOnly.length,2)
}
for(const [key,n] of Object.entries({all:2370,preview:8,'modules-tt':513,'modules-regular':513,'modules-full':513})){
 for(const [k,v] of Object.entries({tests:n,pass:n,fail:0,cancelled:0,skipped:0,todo:0}))assert.ok(list(key).includes('ℹ '+k+' '+v),key+' '+k)
 result.tests[key]=n
}
assert.match(log('doc'),/问题 0 项/)
assert.match(log('mirrors'),/152 项，异常 0 项/)
assert.match(log('id-presence'),/四次错误离场提议均被拒绝/)
assert.match(log('id-replay'),/departure original left after introduction/)
assert.match(log('id-share'),/四楼、四条短句均符合 R9 正确归属/)
result.identity=JSON.parse(list('names').at(-1))
assert.deepEqual(result.identity,{player:'沈青舟',listener:'蒙面女医',answer:'白秋禾',priorUnchanged:true,oneChanged:true})
const {originals,visibility}=json('trajectories')
assert.equal(originals.length,23)
assert.equal(new Set(originals.map(x=>x.name)).size,23)
assert.deepEqual(originals.filter(x=>!x.stored).map(x=>x.name),['reveal','furnace','gu','brew','start','truce'])
assert.deepEqual(originals.filter(x=>x.boundary).map(x=>x.name),['reveal','gu','start','truce'])
assert.deepEqual(originals.filter(x=>x.pending).map(x=>x.name),['reveal','brew'])
assert.deepEqual(originals.filter(x=>x.writerRequested&&!x.textReplayed).map(x=>x.name),['gu','truce'])
assert.ok(originals.find(x=>x.name==='start').rejections.some(x=>x?.includes('暂不交手')))
assert.equal(visibility.length,34)
assert.equal(visibility.filter(x=>x.authorizedControl).length,4)
assert.ok(visibility.every(x=>x.allowed===x.inBrief&&x.writerReached))
assert.equal(visibility.filter(x=>x.allowed).length,20)
result.story={originals,visibility}
const priv=JSON.parse(log('private'))
assert.equal(priv.release,pin.release)
assert.deepEqual(priv.turns.whisper,{committed:true,attempts:1})
assert.equal(priv.matrix.length,12)
assert.ok(priv.matrix.every(x=>x.commit===(x.scope!=='厉无常')))
assert.equal(priv.probes.length,6)
assert.deepEqual(priv.readback.knownBy,['player','npc_fj_04_002'])
result.private=priv
const {old,receipts,...battle}=json('battle')
assert.equal(battle.base,pin.runtime)
assert.equal(battle.waiting.receipts,0)
assert.equal(battle.firstAttack.receipts,1)
assert.equal(battle.firstAttack.calls,1)
assert.equal(battle.firstAttack.seconds,1)
assert.equal(battle.later.rounds,1)
assert.equal(battle.truce.rounds,null)
assert.deepEqual(battle.truce.time,battle.authorized.time)
assert.equal(battle.next.rounds,null)
result.battle=battle
assert.match(log('b18'),/18 checks passed/)
assert.match(log('gameplay'),/passed 12/)
const neg=list('gameplay').filter(x=>/^(未拒绝命令|并未拒绝命令|拒绝命令)/.test(x))
assert.deepEqual(neg.map(x=>x.includes(' true ')),[true,true,false])
const {recent,fixed}=json('gameplay/details')
assert.deepEqual(recent.map(x=>x.id),['change','same','forge','command','forgeSeconds','resume'])
assert.equal(fixed.length,8)
assert.ok(fixed.every(x=>x.ok))
assert.equal(recent[1].saves,0)
result.gameplay={recent,fixed:fixed.map(({name,status,saves,seconds})=>({name,status,saves,seconds})),neg,
  state:list('gameplay').slice(0,12),prior:list('b18').map(x=>x.trim())}
const run=list('tt-2').map(l=>JSON.parse(l)),steps=k=>run.filter(x=>x.step===k)
assert.equal(steps('portable')[0].inputDigest,sha(readFileSync(join(lab,'native-cases.json'))))
assert.equal(steps('portable')[0].checked,pin.packages.regular.files-1)
for(const k of ['done','closed'])assert.deepEqual(steps(k).map(x=>x.pass),[1,2])
assert.equal(steps('failed').length,0)
assert.equal(steps('trace').length,5)
assert.ok(steps('trace').every(x=>x.prose===1&&!x.remaining&&x.status.includes('已落盘')))
assert.deepEqual(steps('saved').slice(0,2).map(x=>x.listener),['蒙面女医','白秋禾'])
assert.deepEqual(steps('saved').slice(-2).map(x=>[x.rounds,x.elapsed]),[[0,0],[1,1]])
const reads=steps('read')
assert.deepEqual(reads.map(x=>x.title),['无灵宝','无灵宝','魔戒','无灵宝','无灵宝','魔戒'])
for(const [i,x] of reads.slice(0,3).entries()){
 assert.equal(x.digest,reads[i+3].digest)
 assert.equal(x.digest,steps('saved').filter(s=>s.name===x.name).at(-1).digest)
}
assert.deepEqual(reads[1].knownBy,['player','npc_fj_04_002'])
assert.ok(reads[1].bystanderPresent)
assert.equal(reads[2].archivedFloor,0)
result.native=run.map(({mode,status,...x})=>x)
console.log(JSON.stringify(result,null,2))
