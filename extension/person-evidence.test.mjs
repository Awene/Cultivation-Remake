import test from 'node:test'
import assert from 'node:assert/strict'
import {validateAndStageSettlement} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {verifyDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'
import {ageConflict,appearanceProof,publicIntroductions} from './cultivation-remake/lib/npc/evidence.mjs'
import {createNpcRegistry} from './cultivation-remake/lib/npc/registry.mjs'

const someone=(id,label)=>({人物ID:id,npc信息:{称呼:label},修炼进度:{大境界:'凡人'},持有:{装备:{刀:{数量:1}}}})
const save={玩家名:'赵言',人物:{赵言:{},樊清:someone('a','樊掌柜'),段川:someone('b','段师兄'),老船夫:someone('c','老船夫')}}
const secret={id:'e',summary:'口令是云外青松。',type:'秘密',knownBy:['player','a'],status:'active'}
function settle(quote,{visibleProse=quote,playerInput='',events=[secret],addKnownBy=['b']}={}){
  const memEngine={archive:{events},eventById:new Map(events.map(e=>[e.id,e]))}
  return validateAndStageSettlement({verdict:'OK',memoryOps:{updateEvents:[{id:'e',addKnownBy,quote}]}},
    {stagedSave:save,memEngine,visibleProse,playerInput})
}

test('传达核验同时核对原知情人、接收人、原事、意愿和引文语境，纠错后不重复追加',()=>{
  const sent='你把原来的口令告诉了段川。'
  for(const [text,opts] of [
    ['你没有告诉段川任何口令。'],['你把口令告诉老船夫。'],['段川路过，听闻口令之事。'],
    ['老船夫把口令告诉了段川。'],['段川告诉了你原来的口令。'],['你只把口令的一半告诉段川。'],
    ['你向段川转述了口令是松下山茶。'],['你告诉了段川另一个口令。'],['你只告诉段川口令有四个字。'],
    [sent,{visibleProse:'假如'+sent}],[sent.slice(0,-1),{visibleProse:sent.slice(0,-1)+'？'}],
    [sent,{playerInput:'我保持沉默。'}],[sent,{playerInput:'我告诉段川口令，算了，还是不说。'}],
    [sent,{addKnownBy:['b','c']}],[sent,{events:[secret,{...secret,id:'f',summary:'暗号是长桥落月。'}]}]
  ]){
    const result=settle(text,opts)
    assert.equal(result.ok,false,text)
    assert.match(result.errors[0].path,/addKnownBy/)
  }
  const valid=settle(sent,{addKnownBy:['a','b','b'],playerInput:'我起初不想说，最后我把口令告诉段川。'})
  assert.equal(valid.ok,true,JSON.stringify(valid.errors))
  assert.deepEqual(valid.memoryDelta.updatedEvents,[{id:'e',addKnownBy:['b'],quote:sent}])
  assert.deepEqual(secret.knownBy,['player','a'])
  assert.throws(()=>verifyDisclosures({events:[secret]},valid.memoryDelta,save,'段川沉默不语。'),/addKnownBy/)
  assert.ok(settle(sent,{visibleProse:sent+'老船夫并未听见。'}).ok)
  assert.ok(settle('樊掌柜向段师兄转述了原来的口令。',{playerInput:'我保持沉默。'}).ok)
  assert.ok(settle('你告诉了段川：“口令是云外青松。”',{events:[secret,{...secret,id:'f',summary:'暗号是长桥落月。'}]}).ok)
})

test('初见引文不能移交另一个人物，保留代词和蒙面称呼的路径',()=>{
  const person={id:'new',name:'唐枝',aliases:['唐姑娘']}
  const proof=(text,quote=text,label)=>appearanceProof(save,[person],text)(person,quote,label)
  assert.equal(proof('段川提灯走来。'),false)
  assert.equal(proof('段川提灯走来。','段川提灯','段川'),false)
  assert.equal(proof('段川说他明日要请唐枝过来。'),false)
  assert.equal(proof('听说唐枝走来了。','唐枝走来了'),false)
  assert.equal(proof('唐姑娘从桥头走来。'),true)
  assert.equal(proof('唐枝回头，她朝你招了招手。','她朝你招了招手'),true)
  assert.equal(proof('蒙面人走到桥头。','蒙面人走到桥头','蒙面人'),true)
})

test('明确自报只改变本楼称呼，检索复用原 ID，同名异人和传闻均不能抢占身份',()=>{
  const state=structuredClone(save)
  for(const text of ['据说老船夫自称程元。','老船夫自称段川。','老船夫请段川自称程元。'])
    publicIntroductions(state,text,['c'],{})
  assert.deepEqual(state,save)
  publicIntroductions(state,'老船夫摘下草帽，自称程元。',['c'],{})
  const registry=createNpcRegistry({save:state,dead:()=>false})
  const find=query=>registry.execute('search_character',{query},state).items.map(e=>e.id)
  assert.deepEqual(find('程元'),['c'])
  assert.deepEqual(find('老船夫'),['c'])
  assert.throws(()=>registry.execute('prepare_character',{create:{姓名:'程元'}},state),/同名|别名/)
  assert.equal(state.人物.老船夫.持有.装备.刀.数量,1)
  assert.equal(save.人物.老船夫.npc信息.称呼,'老船夫')
})

test('年貌识别带前缀和数字的明显跨段矛盾，不从寿龄猜测修士、化形者或旧日回忆',()=>{
  const p={种族:'人族',寿元:{年龄:72,外观年龄:72},修炼进度:{大境界:'凡人'}}
  for(const label of ['少年模样','一位年仅十八岁的少年','看起来只有18岁','约二十余岁'])
    assert.equal(ageConflict(p,label),true,label)
  for(const label of ['当年十八岁时的旧伤未愈','左颊有痣','身旁的少女','七十二岁','鹤发童颜','今年72岁','不像少年'])
    assert.equal(ageConflict(p,label),false,label)
  assert.equal(ageConflict({...p,修炼进度:{大境界:'元婴'}},'面如少年'),false)
  assert.equal(ageConflict({...p,种族:'妖族'},'面如少女'),false)
})
