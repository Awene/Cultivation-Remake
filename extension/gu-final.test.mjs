import test from 'node:test'
import assert from 'node:assert/strict'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'
import {declaredTarget} from './cultivation-remake/src/gu-intent.mjs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'

const player='谢云桥'
const actor=人物ID=>({人物ID,npc信息:{}})
const initial={玩家名:player,人物:{谢云桥:actor('player'),周砚:actor('z'),林弦:actor('l')}}
grantRelic(initial,player,'gu')
const save=structuredClone(initial)
useGu(save,player,'z')
const proof=guClaims.plan({initial,save,player,summary:''},[{id:'z',by:player}])
const intent=text=>declaredTarget(text,initial,player)
const bad=fn=>assert.throws(fn,{code:'RECEIPT_CONFLICT'})

test('一次仅修饰动词，名单、主体、语气和撤回仍须核对',()=>{
  for(const s of ['我只对周砚用一次问心蛊，林弦仍在一旁晾药。','我对周砚使用1次问心蛊。','我用一次问心蛊控制周砚。','我对周砚用问心蛊。'])
    assert.equal(intent(s),'周砚',s)
  for(const s of ['我对周砚和林弦用一次问心蛊。','我用一次问心蛊控制周砚与林弦。','我对周砚用两次问心蛊。','我只对周砚用11次问心蛊。','我对周砚不用一次问心蛊。','我想知道对周砚用一次问心蛊的后果。','我对周砚用一次问心蛊吗？','我对周砚用一次问心蛊。撤回。','林弦对周砚用一次问心蛊。'])
    assert.equal(intent(s),undefined,s)
})
test('解作契约的消除谓语才冲突，普通名词、理解、否定保持可用',()=>{
  for(const text of ['周砚依本心作答，不因蛊契而矫饰见解。','他对问心蛊有了自己的理解。','周砚谈起蛊契时产生了误解。','蛊契并未解。','周砚的问心蛊仍未解除。']){
    guClaims.story(proof,{save,text})
    guClaims.check(proof,{save,memory:{newEvents:[{summary:text}]}})
  }
  for(const text of ['蛊契已解。','问心蛊解了。','周砚身上的问心蛊已经解了。','蛊契已被解除。','蛊契被他解了。','问心蛊终于得解。','周砚的蛊契被解开了。','问心蛊已解，次数也已恢复。']){
    bad(()=>guClaims.story(proof,{save,text}))
    bad(()=>guClaims.check(proof,{save,memory:{newEvents:[{summary:text}]}}))
  }
})
test('叙述的一次仍须与实际回执对象和本轮是否新施用一致',()=>{
  const text='谢云桥对周砚用一次问心蛊。'
  guClaims.story(proof,{save,text})
  bad(()=>guClaims.story(proof,{save,text:text.replace('周砚','林弦')}))
  const old=guClaims.plan({initial:save,save,player,summary:''},[])
  bad(()=>guClaims.story(old,{save,text}))
})
