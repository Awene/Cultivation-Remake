import test from 'node:test'
import assert from 'node:assert/strict'
import {bindComposer} from './cultivation-remake/src/native-turn.mjs'
import {appendReply} from './cultivation-remake/ui/reader/replies.mjs'

test('TT 发送按钮、回车与表单只接手本格行动，快速回复仅填入，保留酒馆输入习惯',()=>{
  const box=Object.assign(new EventTarget(),{value:'等一等。',focus(){},setSelectionRange(){}})
  const button={closest:s=>s==='#send_but'}
  let bound=true,enter=true,modal=false,inputs=0
  const handlers={},sent=[]
  const doc={querySelector:s=>s==='#send_textarea'?box:modal,
    addEventListener(event,fn,capture){assert.equal(capture,true);handlers[event]=fn}}
  bindComposer({doc,enabled:()=>bound,send:()=>sent.push(box.value),enter:()=>enter})
  box.addEventListener('input',()=>inputs++)
  appendReply(box,'请问往哪里走？')
  assert.equal(inputs,1)
  assert.equal(sent.length,0)
  const trigger=(type,target,options={})=>{
    let stopped=false,prevented=false
    handlers[type]({target,type,key:'Enter',preventDefault(){prevented=true},stopImmediatePropagation(){stopped=true},...options})
    assert.equal(stopped,prevented)
    return stopped
  }
  assert.equal(trigger('click',button),true)
  assert.equal(trigger('keydown',box),true)
  assert.equal(trigger('submit',{id:'send_form'}),true)
  assert.equal(trigger('keydown',box,{repeat:true}),true)
  assert.deepEqual(sent,Array(3).fill('等一等。\n请问往哪里走？'))
  for(const opts of [{key:'Space'},{isComposing:true},{keyCode:229},{shiftKey:true},{altKey:true},{defaultPrevented:true}])
    assert.equal(trigger('keydown',box,opts),false)
  modal=true
  assert.equal(trigger('keydown',box),false)
  modal=false
  enter=false
  assert.equal(trigger('keydown',box),false)
  enter=true
  box.value=''
  assert.equal(trigger('keydown',box,{ctrlKey:true}),false)
  box.value=' /help'
  assert.equal(trigger('click',button),false)
  box.value='停下'
  bound=false
  assert.equal(trigger('click',button),false)
  assert.equal(trigger('keydown',box),false)
  assert.equal(sent.length,3)
})
