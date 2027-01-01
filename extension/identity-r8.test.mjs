import test from 'node:test'
import assert from 'node:assert/strict'
import {identityScope} from './cultivation-remake/src/identity.mjs'

function scope(input,appeared=['medic']){
  const person=(人物ID,称呼)=>({人物ID,npc信息:{称呼,姓名已公开:false}})
  const save={人物:{白秋禾:person('medic','蒙面女医'),程晚:person('porter','青衣船夫')}}
  return identityScope(save,[],input,appeared)
}
const original='路上又碰见上回在药铺遇到的蒙面女医。我向她拱手问：“上次还没请教，你叫什么名字？”她愿意当面告诉我自己的本名，只简短答了姓名。我向她道谢。'
const fact='蒙面女医的本名是白秋禾。'
test('R7 真实问名紧接自报意愿，问号、换行、缩进不改变规划事实，正文未自报仍不能公开',()=>{
  for(const gap of ['',' ','\n','\r\n  ']){
    const s=scope(original.replace('？”她','？”'+gap+'她'))
    assert.equal(s.brief(fact),fact)
    assert.throws(()=>s.check('白秋禾站在山道上。',[]),/未公开姓名/)
    assert.doesNotThrow(()=>s.check('你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”',[]))
  }
})
test('异名人物、不同引号和嵌套引语，简报只开放实际指明的在场对象',()=>{
  for(const input of [
    '我请教青衣船夫：「如何称呼？」他同意亲口报出真名。',
    '我问：“听人叫你『老张』，你叫什么？”青衣船夫决定向我透露自己的姓名。',
    '我问青衣船夫："敢问尊姓"他主动说出本名。',
    '我问青衣船夫如何称呼。他愿意告诉我自己的名字。'
  ])assert.equal(scope(input,['porter','medic']).brief('程晚与白秋禾'),'程晚与蒙面女医',input)
})
test('不从问句、戏言、代报、昵称、他人意愿或规划本身推断本人公开',()=>{
  const q='我问：“怎么称呼？”'
  for(const input of [
    '我问她是否愿意当面告诉我自己的本名。','我问：“她愿意告诉我自己的本名吗？”',
    '他转述：「她主动说出了自己的姓名。」','她报了个昵称。',q,
    q+'她不愿意告诉我自己的本名。',q+'她愿意告诉我自己的假名字。',
    q+'她愿意告诉我自己的昵称。',q+'她愿意透露自己的化名。',q+'她主动说出师姐的本名。',
    q+'我主动报出自己的名字。',q+'她主动说出我的名字。',q+'我愿意告诉她自己的本名。',q+'她愿意透露本名，但仍保持匿名。',
    q+'如果她愿意公开自己的姓名，我再开口。',q+'她只是问我愿不愿意透露本名。'
  ])assert.equal(scope(input).brief('白秋禾'),'蒙面女医',input)
  assert.equal(scope(original,[]).brief(fact),'蒙面女医的本名是蒙面女医。')
  assert.equal(scope(q+'她愿意说出姓名。',['medic','porter']).brief('程晚与白秋禾'),'青衣船夫与蒙面女医')
})
