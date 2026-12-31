import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {实际精华} from '../../../extension/cultivation-remake/lib/combat/equipment.mjs'
import {模板,附条件} from '../../../extension/cultivation-remake/lib/effects/catalog.mjs'
import {词条描述} from '../../../extension/cultivation-remake/lib/effects/wording.mjs'
import {战斗词池} from '../../../extension/cultivation-remake/lib/consumables/catalog.mjs'
import {摘录词条} from './摘录词条.mjs'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const examine=runInNewContext(read('遗留详目.js')+'\n遗留详目')
const cases=runInNewContext(read('样例.js')+'\nbattleCases')

test('逐项摘录装备与单效消耗品，文案和对应生成器一致',()=>{
  for(const t of 模板.flatMap(t=>t.可附条件?[t,附条件(t,'木灵根'),附条件(t,'低血')]:[t])){
    const x={类型:t.类型[0]}
    t.写入(x,3)
    assert.deepEqual(摘录词条(x).词条,[[t.名称,词条描述(t,3,x.类型)]])
  }
  for(const t of 战斗词池){
    const x={类型:'消耗品',效果:t.生成(3)}
    assert.deepEqual(摘录词条(x).词条,[[t.名称,t.描述(3)+'。']])
  }
})

test('公开摘录逐项匹配本次清单，损坏装备也能看到修复前后的精华',()=>{
  for(const c of cases.filter(c=>c.panel.loot)){
    const previous=JSON.stringify(c)
    for(const [index,row] of c.panel.loot.条目.entries()){
      const def=c.lootDetails[index]
      const detail=examine(row,def)
      assert.doesNotMatch(JSON.stringify(detail),/undefined|NaN|\[object Object\]/)
      if(row.类别==='灵石'){
        assert.equal(detail.price,null)
        assert.match(detail.summary,/分次/)
        continue
      }
      assert.equal(detail.price,def.参考价)
      assert.equal(detail.stats[0][0],row.数量>1?'单价':'参考价')
      assert.equal(detail.essence.length,5)
      assert.ok(detail.effects.length,row.名称)
      if(row.类别!=='装备')continue
      const current=实际精华({...def,完整度:row.完整度})
      for(const [key,n,full] of detail.essence){
        assert.equal(n,current[key])
        assert.equal(full,def.五行精华[key])
      }
      assert.equal(detail.stats[1][1],row.完整度+'%')
      if(row.完整度<100)assert.equal(detail.stats[2][1],def.维修费+' 灵石')
      if(row.完整度===0)assert.match(detail.notes.join(''),/修复后才能穿戴/)
      if(def.代价说明)assert.ok(detail.notes.includes(def.代价说明))
    }
    assert.equal(JSON.stringify(c),previous)
  }
})

test('以当时定义还原灵根条件、触发次数、精确强度与佩戴代价',()=>{
  const data=摘录词条({类型:'武器',代价:{参数:'命中',数值:2},触发效果:[
    {触发:'出招时',条件:{灵根:'金'},修正:'伤害',数值:'+17.52%'},
    {触发:'获得蓄力后',追加伤害:{名称:'落雷',五行:'木',伤害:3750}}
  ]})
  assert.match(data.词条[0][1],/金灵根.*每轮首次.*17\.52%/)
  assert.match(data.词条[1][1],/每轮首次获得蓄力.*3750 点木系伤害/)
  assert.match(data.代价说明,/佩戴期间.*命中判定降低 2 点/)
})

test('塔盾显示攻击动作和防御词条，丹符显示具体作用和施用成本',()=>{
  const c=cases.find(c=>c.id==='treasure')
  function named(name){
    const i=c.panel.loot.条目.findIndex(x=>x.名称===name)
    return examine(c.panel.loot.条目[i],c.lootDetails[i])
  }
  const shield=Object.fromEntries(named('丹曦塔盾').effects)
  assert.match(shield.灵防,/17\.33 个百分点/)
  assert.equal(shield.御物,'飞盾撞击')
  assert.match(named('沧浪活血丹').effects[0][1],/2625 点气血/)
  const charm=named('青藤蚀骨符')
  assert.equal(Object.fromEntries(charm.stats).消耗,'2,000 灵气')
  assert.match(charm.effects[0][1],/1000 层中毒/)
})

test('旧回执只有外观资料时不补价格、词条或受损读数，遗骸仍可读取当楼素材',()=>{
  const detail=examine({类别:'装备',完整度:40,说明:'一把短剑。'},
    {类型:'武器',五行精华:{金:5,木:0,水:0,火:1,土:1}})
  assert.equal(detail.summary,'一把短剑。')
  assert.equal(detail.price,null)
  assert.equal(detail.effects.length,0)
  assert.equal(detail.essence.length,0)
  const body=examine(cases.find(c=>c.id==='thunder').panel.loot.条目[0])
  assert.equal(body.essence.length,5)
  assert.equal(body.price,null)
  assert.match(body.notes[0],/凡品/)
})
