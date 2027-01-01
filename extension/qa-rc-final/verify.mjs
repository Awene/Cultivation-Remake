// 汇总本轮离线证据。历史模型请求和本轮固定回放分开计数。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
const dir=resolve(process.argv[2])
const read=f=>readFileSync(join(dir,f),'utf8').replaceAll('\r','')
const json=f=>JSON.parse(read(f+'.json'))
const log=k=>read('logs/'+k+'.log').trim()
const lines=k=>log(k).split('\n')
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const pin=JSON.parse(readFileSync(new URL('./packages.json',import.meta.url)))
assert.deepEqual(pin,json('packages'))
const history=json('preflight/history'),cost=json('preflight/ledger'),prompt=json('prompt')
assert.equal(history.length,10)
assert.equal(prompt.combined,'21a144d6fd4740649f203f9cc7da1482e2640d329597befe848fd361a22b26ae')
assert.deepEqual(prompt,JSON.parse(readFileSync(new URL('../qa-rc-candidate-r9/verification.json',import.meta.url))).prompt)
for(const [idx,v] of history.entries()){
 assert.equal(v.index,idx)
 assert.equal(v.combined,prompt.combined)
 assert.equal(v.meow,prompt.meow)
}
const result={runtime:pin.runtime,release:pin.release,cost:{externalCalls:0,DeepSeekCNY:0,GeminiUSD:0,reserved:0},
 historicalCosts:cost,prompt,history,tests:{}}
for(const [key,p] of Object.entries(pin.packages)){
 assert.equal(digest(readFileSync(join(dir,key+'.sha256'))),p.sha256)
 assert.ok(log('frozen').includes(p.sha256))
 assert.equal(p.changed.length,pin.delta.length+1)
}
for(const [key,n] of Object.entries({all:2376,preview:8,'modules-tt':519,'modules-regular':519,'modules-full':519})){
 for(const [k,v] of Object.entries({tests:n,pass:n,fail:0,cancelled:0,skipped:0,todo:0}))assert.ok(lines(key).includes('ℹ '+k+' '+v),key+' '+k)
 result.tests[key]=n
}
assert.match(log('docs'),/问题 0 项/)
assert.match(log('mirrors'),/152 项，异常 0 项/)
const before=read('preflight/before.log')
for(const s of ['R9 original P0','蛊契之权','split control 674b4481d1e5e872 [ false, false, true ]',
 'gu original handoff denied','bind original first call denied'])assert.ok(before.includes(s))
const audience=JSON.parse(lines('audience').at(-1))
assert.deepEqual(audience,{qa:'d6d1294e30c04ac3558d880f17962c917716e5ff',wrongCommitted:false,corrected:true,split:true,
 parent:'60eee0e9bff027c1',final:'674b4481d1e5e872',probesPerRun:9,observer:[false,false,true],seconds:0,focus:[8]})
result.audience=audience
const gu=lines('gu')
assert.deepEqual(gu,['gu','bind'].map(id=>id+' committed b0f321f2b8405299 npc_new_39f72d72a3f4a0cf'))
result.gu=gu
assert.match(log('id-presence'),/四次错误离场提议均被拒绝/)
assert.match(log('id-replay'),/departure original left after introduction/)
assert.match(log('id-share'),/四楼、四条短句均符合 R9 正确归属/)
result.identity=JSON.parse(lines('names').at(-1))
assert.deepEqual(result.identity,{player:'沈青舟',listener:'蒙面女医',answer:'白秋禾',priorUnchanged:true,oneChanged:true})
const priv=JSON.parse(log('private'))
assert.equal(priv.release,pin.release)
assert.deepEqual(priv.turns.whisper,{committed:true,attempts:1})
assert.equal(priv.matrix.length,12)
assert.ok(priv.matrix.every(x=>x.commit===(x.scope!=='厉无常')))
assert.equal(priv.probes.length,6)
assert.deepEqual(priv.readback.knownBy,['player','npc_fj_04_002'])
result.private={turns:priv.turns,readback:priv.readback,checks:priv.matrix.length,probes:priv.probes}
const {base,waiting,firstAttack,later,truce,authorized,next}=json('battle')
assert.equal(base,pin.runtime)
assert.equal(waiting.receipts,0)
assert.equal(firstAttack.receipts,1)
assert.equal(firstAttack.calls,1)
assert.equal(firstAttack.seconds,1)
assert.equal(later.rounds,1)
assert.equal(truce.rounds,null)
assert.deepEqual(truce.time,authorized.time)
assert.equal(next.rounds,null)
result.battle={waitReceipts:waiting.receipts,calls:firstAttack.calls,receipts:firstAttack.receipts,seconds:firstAttack.seconds,
  opponentRounds:later.rounds,truce:truce.rounds,next:next.rounds}
const prior=log('dialogue-before'),now=log('dialogue'),who='npc_new_05b85b951e385dd3'
assert.ok(prior.includes('alias committed added 0\n'+who+' 许砚\nreveal PAUSED_HARD_CONFLICT'))
assert.ok(now.includes('nickname committed added 0\n'+who+' 许砚\nalias committed added 0\n'+who+' 小砚'))
assert.ok(now.includes('reveal committed added 1\nreveal 蒙面女医 白秋禾 return'))
assert.match(now,/说话人、插话、错指、改口权限、多人及提前泄名反例通过/)
result.dialogue={who,nickname:'许砚',alias:'小砚',reveal:'白秋禾',revealSettlement:'fixed OK'}
const checks=lines('command')
assert.deepEqual(checks.slice(0,2),['未拒绝命令','并未拒绝命令'].map(k=>k+' 8 true b554521fd89407e7'))
assert.match(checks[2],/^拒绝命令 6 false .*不能拒绝玩家命令/)
result.command=checks
const priorCases=log('controls')
assert.match(priorCases,/B8 prior controls OK 6 8/)
assert.match(priorCases,/B9 prior controls OK 4 2/)
assert.match(priorCases,/offline forge false COMMITTED\noffline forge true PAUSED_HARD_CONFLICT/)
result.knownControls=lines('controls').filter(line=>!line.startsWith('{'))
const b8=json('prior/details')
assert.equal(b8.fixed.length,8)
assert.ok(b8.fixed.every(c=>c.ok))
assert.equal(b8.recent.find(c=>c.id==='same').saves,0)
result.earlierB8=b8.recent
console.log(JSON.stringify(result,null,2))
