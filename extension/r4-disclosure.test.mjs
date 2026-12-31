import {test} from 'node:test'
import assert from 'node:assert/strict'
import {verifyDisclosures,verifySpokenDisclosures} from '../prototype/memory/disclosure.mjs'

const person=(人物ID,称呼)=>({人物ID,npc信息:{称呼}})
const save={玩家名:'叶青',人物:{叶青:{},林川:person('a','掌柜'),林川平:person('b','林二'),乔雨:person('c','乔姑娘')}}
const record=(id,summary)=>({id,summary,knownBy:['player','a'],type:'秘密',status:'active'})
const key=record('first','暗号是秋水浮灯。')
const alt=record('other','暗号是山河入梦。')
const place=record('place','旧桥底藏有白玉令牌。')
const archive={events:[key,alt,place]}
const quote='你对林二说：“暗号是秋水浮灯。”'
const give='我把暗号“秋水浮灯”告诉林二。'
const update=(input,body=quote,recipient='b',event=key)=>{
  verifyDisclosures(archive,{updatedEvents:[{id:event.id,quote:body,addKnownBy:[recipient]}]},save,body,input)
}
const story=(input,body=quote)=>verifySpokenDisclosures(archive,save,body,input)
for(const input of [
  give+'原本还想告诉乔雨，后来算了。',give+'我不告诉乔雨。',give+'我告诉乔雨。收回给乔雨的消息。',
  '我不对乔雨说，只向林川平说暗号是秋水浮灯。','我对林二说：“我不会告诉你暗号。”后来我决定把暗号告诉林二。',
  '我告诉林二暗号，之后取消出行。'
])test('只约束目标对象 '+input,()=>{
  story(input)
  update(input)
})
for(const input of [
  '我对林二说：“我不会告诉你暗号。”','我对林川平说：「我绝不透露口令。」',
  '我只对林川说暗号。','我只告诉乔雨，不告诉林二。',give+'我收回刚才的决定。',
  '我向林二解释为什么不能透露暗号，但不告诉他内容。',give+'改口，不说暗号了，只说天气。',
  '我把暗号“山河入梦”告诉林二。'
])test('口令、受众或本人决定不相符 '+input,()=>{
  assert.throws(()=>update(input),/addKnownBy/)
  assert.throws(()=>story(input),{code:'RECEIPT_CONFLICT'})
  verifyDisclosures(archive,{updatedEvents:[]},save,quote,input)
  assert.throws(()=>story(input),{code:'RECEIPT_CONFLICT'})
  story(input,'你与林二闲谈天气。')
})
test('其他原知情人自主传达，玩家的沉默不干涉他人',()=>{
  const input='我不告诉林二。',body='掌柜向林二说：“暗号是秋水浮灯。”'
  story(input,body)
  update(input,body)
})
test('并列收件人分别核对，不能用其中一人的许可覆盖两人',()=>{
  const body='你向林二和乔雨说：“暗号是秋水浮灯。”'
  const input='我向林二和乔雨说暗号是秋水浮灯。'
  for(const id of ['b','c'])update(input,body,id)
  story(input,body)
  assert.throws(()=>story('我只把口令告诉林二。',body),{code:'RECEIPT_CONFLICT'})
})
test('对白里的拒绝、转述和假设不能作为授权传达',()=>{
  const input='我不会透露暗号。'
  for(const body of ['你对林二说：“我不会告诉你暗号。”','若你向林二说：“暗号是秋水浮灯。”','乔雨说：“你对林二说：『暗号是秋水浮灯。』”']){
    story(input,body)
    assert.throws(()=>update(input,body),/addKnownBy/)
  }
})
test('明确否定整件旧事不能证明肯定传达',()=>{
  const positive='掌柜对林二说：“旧桥底藏有白玉令牌。”'
  update('',positive,'b',place)
  assert.throws(()=>update('',positive.replace('令牌','令牌的传言是假的'),'b',place),/addKnownBy/)
})
test('同一收件人分别授权两条旧事，之后的闲谈不能解除拒绝',()=>{
  const body='你对林二说：“旧桥底藏有白玉令牌。”'
  for(const [input,allowed,yes,denied,no] of [
    ['我不告诉林二暗号，我告诉林二白玉令牌的位置。',body,place,quote,key],
    ['我把暗号告诉林二，但不告诉林二白玉令牌的位置。',quote,key,body,place]
  ]){
    story(input,allowed)
    update(input,allowed,'b',yes)
    assert.throws(()=>story(input,denied),{code:'RECEIPT_CONFLICT'})
    assert.throws(()=>update(input,denied,'b',no),/addKnownBy/)
  }
  const refuse='我不告诉林二暗号，只对林二说天气。'
  assert.throws(()=>story(refuse),{code:'RECEIPT_CONFLICT'})
  assert.throws(()=>update(refuse),/addKnownBy/)
  update(refuse+'我改主意了，还是把暗号告诉林二。')
})
