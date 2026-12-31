import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const {sightings,encounterGroups,writeIntention}=runInNewContext(
  read('样例.js')+'\n'+read('名册.js')+'\n;({sightings,encounterGroups,writeIntention})'
)

test('群兽按种族清点，四种七只，依次取回各自的档案',()=>{
  const animals=sightings.mixed.animals
  const groups=encounterGroups(animals)
  assert.deepEqual(Array.from(groups,g=>g.label+g.count),['青丘狐2','白额虎1','火鸦3','月照貂1'])
  assert.equal(groups[0].members[1],animals[3])
  assert.notEqual(groups[0].members[0].unit.品质,groups[0].members[1].unit.品质)
  assert.equal(new Set(groups.flatMap(g=>g.members)).size,animals.length)
})

test('狼群保留十份独立招式、属性与回执，切换成员不改变任何一份',()=>{
  const animals=sightings.wolves.animals
  const before=JSON.stringify(animals)
  const [pack]=encounterGroups(animals)
  assert.equal(pack.count,10)
  assert.equal(new Set(pack.members.map(x=>x.basic.name)).size,10)
  for(const {unit,skills,basic,receipt} of pack.members){
    assert.ok(receipt.变化[0].includes('「'+basic.name+'」'))
    assert.equal(unit.技能.length,skills.length)
    assert.ok(unit.技能.every(id=>id.startsWith('伙伴/'+basic.name+'/')))
  }
  assert.equal(JSON.stringify(animals),before)
})

test('单只样例保留生成数据，旧档只读自己的摘要，无玩家试算数据',()=>{
  for(const key of ['fox','crow','tiger','marten']){
    const {animals}=sightings[key]
    assert.equal(animals.length,1)
    const [x]=animals
    assert.equal(x.unit.种族,sightings[key].label)
    assert.ok(x.hp[1]&&x.mp[1]&&x.unit.天然攻击&&x.unit.天然防御)
    assert.equal(Object.keys(x.unit.属性).length,5)
    assert.ok(x.skills.length)
    assert.ok(!x.player&&!x.对照)
  }
  assert.equal(sightings.legacy.animals[0].unit,undefined)
  assert.equal(sightings.legacy.animals[0].basic.name,'雪团')
})

test('改选目标和行动替换同一条意向，重选不叠加，手写内容可原样撤回',()=>{
  const d={value:'我握紧剑柄。',last:null}
  writeIntention(d,'驯服','松烟')
  assert.equal(d.value,'我握紧剑柄。\n我想尝试驯服「松烟」。')
  writeIntention(d,'战斗','灰脊')
  writeIntention(d,'战斗','灰脊')
  assert.equal(d.value,'我握紧剑柄。\n我要对「灰脊」发起攻击。')
  assert.equal(d.last,'我握紧剑柄。')
  const own=d.value+'先护住同伴。'
  Object.assign(d,{value:own,last:null})
  writeIntention(d,'战斗','白额狼王')
  assert.equal(d.last,own)
  assert.equal(d.value,own+'\n我要对「白额狼王」发起攻击。')
})
