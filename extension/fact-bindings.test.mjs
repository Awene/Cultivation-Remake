import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {bindingRule} from './cultivation-remake/src/fact-bindings.mjs'

// 模拟已经过各工具校验的证据，沿正式草稿导出、读回、正文、记忆检查路径。
function verify(evidence){
  const rules=[...Object.entries(evidence).map(([id,value])=>({id,plan:()=>value})),bindingRule]
  const source=createTurnConsistency(rules)
  source.plan({player:'柳夏'})
  const copy=JSON.parse(JSON.stringify(source.export()))
  const saved=createTurnConsistency(rules,copy)
  return {
    proof:copy.rows.find(x=>x.id===bindingRule.id)?.value,
    story:text=>saved.verify('story',{text}),
    memory:summary=>saved.verify('check',{memory:{newEvents:[{summary}]}})
  }
}

test('答复逐人匹配原秘密，姓名中有特殊符号、反向引语、同词和未署名对白',()=>{
  const recall=[{name:'甲.子',id:'a',phrase:'柳暗花明'},{name:'乙九',id:'b',phrase:'雪落无声'}]
  const v=verify({messages:{recall}})
  assert.deepEqual(v.proof,{player:'柳夏'})
  v.story('乙九轻声道：「雪落无声。」甲.子回答柳暗花明。')
  v.story('她记得柳暗花明。乙九说雪落无声。')
  v.story('“柳暗花明。”乙九说：“雪落无声。”')
  assert.throws(()=>v.story('甲.子回答雪落无声，乙九回答柳暗花明。'),/口令/)
  assert.throws(()=>v.story('“雪落无声。”甲.子低声道。'),/口令/)
  assert.throws(()=>v.memory('乙九的暗号为柳暗花明。'),/口令/)
  verify({messages:{recall:recall.map(x=>({...x,phrase:'同道'}))}}).story('甲.子道“同道”，乙九道“同道”。')
})

test('问答和战报复用随行关系，类型和主人分别验，名次互换或提问不算归属变化',()=>{
  const rows=[{name:'芦花',kind:'灵兽',owner:'主角'},{name:'风车',kind:'傀儡',owner:'空山'}]
  for(const v of [verify({companionAnswers:{rows}}),verify({combat:{allies:rows}})]){
    v.story('空山的傀儡风车在左，你的灵兽芦花在右。')
    v.story('风车是空山的傀儡，芦花才是柳夏的灵兽。')
    v.story('芦花是空山的傀儡吗？')
    v.story('风车是你亲眼见过的傀儡。')
    v.story('芦花并不是空山的灵兽，风车也不是你的傀儡。')
    assert.throws(()=>v.story('芦花是空山的灵兽。'),/主人/)
    assert.throws(()=>v.story('风车是空山的灵兽。'),/类别/)
    assert.throws(()=>v.memory('空山放出灵兽芦花。'),/主人/)
  }
})

test('委托拒绝、旧事和转述分开。未拿分支不能在正文或记忆中补拿',()=>{
  const job=verify({quests:{rows:[{title:'寻人',op:'接取'}]}})
  job.story('若你拒绝了委托，又该去哪里？你最后接下了委托。')
  job.story('你听说有人拒绝了这份任务。你明确拒绝了另一份委托。')
  job.story('你没拒绝这份差事。店主说：“我拒绝了委托。”')
  assert.throws(()=>job.memory('柳夏婉拒了这份差事。'),/接取/)
  const v=verify({claims:{readOnly:'余额摘要'}})
  v.story('你不收下折扇。你让书生捡起折扇。你把自己的香囊放进背包。')
  v.story('你收下了他的谢意，空手告辞。')
  v.story('你没有拾取折扇。摊主拿走了折扇。')
  assert.throws(()=>v.story('你捡起了折扇。'),/不取物/)
  assert.throws(()=>v.memory('柳夏把两柄折扇收入囊中。'),/不取物/)
  assert.equal(verify({claims:{readOnly:null}}).proof,undefined)
})
