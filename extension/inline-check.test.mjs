import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {createPlanDController,renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'

const mes='灵气没入浅槽。\n\n<panel id="1"/>\n\n石门退后半尺。'
const panels={1:{type:'noncombat',data:{标题:'非战斗判定',变化:[
  '沈青舟进行破解阵法，成功。','沈青舟 · 破解阵法 · 阵法分 20，悟性修正 1.2，合计 21.2',
  '元婴前期 · 寻常 20，差值 1.2','阵法 +1000（0 → 1000）'
]}}}

test('判定只放在行动段落之间，反复渲染不重复或改写快照',()=>{
  const snapshot=structuredClone(panels),el={}
  for(let n=0;n<2;n++)renderProseWithBattlePanels(el,mes,'',2,snapshot)
  assert.match(el.innerHTML,/浅槽。.*<details data-cr-check="normal">.*成功.*破解阵法.*21\.2.*门槛.*阵法 \+1000.*<\/details>.*石门/)
  assert.equal(el.innerHTML.match(/<details/g).length,1)
  assert.doesNotMatch(el.innerHTML,/REMAKEPANEL|<panel/)
  assert.deepEqual(snapshot,panels)
})

test('批量打开历史、候选切换与侧滑删选后恢复各自战报、物品和修行回执，不依赖整份数值档',t=>{
  const swap=(key,value)=>{
    const saved=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>saved?Object.defineProperty(globalThis,key,saved):delete globalThis[key])
  }
  const ctx={getCurrentChatId:()=>'面板',characterId:0,characters:[{name:'甲',data:{extensions:{cultivation_remake_bound:true}}}]}
  const msg={mes,swipes:[mes,mes],swipe_id:0,variables:[
    {remake_meta:{floor:2,swipe:0,textHash:hashText(mes),panels:{
      1:{type:'battle',title:'山门斗法',summary:'取胜',rounds:['剑气散去。']},
      2:{type:'items',data:{标题:'山门集市',条目:[]}}}}},
    {remake_meta:{floor:2,swipe:1,textHash:hashText(mes),panels:{
      1:{type:'cultivation',data:{标题:'闭关修行',时间:'三月',地点:'洞府',变化:['修为增进']}}}}}
  ]}
  const bus=new EventEmitter(),events=new Proxy({},{get:(_,k)=>k})
  const row={getAttribute:()=>2},el={firstChild:{},querySelector:()=>null}
  swap('SillyTavern',{getContext:()=>ctx})
  swap('requestAnimationFrame',f=>f())
  swap('document',{querySelectorAll:()=>[row],querySelector:q=>q.includes('mes_text')?el:null})
  createPlanDController({st:{chat:[{mes:'开场'},{is_user:true,mes:'驻足'},msg],eventSource:bus,event_types:events},recoveryStore:{}})
  assert.match(el.innerHTML,/山门斗法.*剑气散去.*山门集市/)
  el.innerHTML+='用户展开的详情'
  bus.emit('MORE_MESSAGES_LOADED')
  assert.match(el.innerHTML,/用户展开的详情/)
  msg.swipe_id=1
  bus.emit('MESSAGE_SWIPED',2)
  assert.match(el.innerHTML,/闭关修行.*修为增进/)
  assert.doesNotMatch(el.innerHTML,/山门斗法/)
  msg.swipe_id=0
  msg.swipes.splice(1,1)
  bus.emit('MESSAGE_SWIPE_DELETED',{messageId:2,swipeId:1,newSwipeId:0})
  assert.match(el.innerHTML,/山门斗法.*山门集市/)
  assert.equal(msg.variables.length,1)
  assert.equal(msg.mes,mes)
})
test('对抗不推算未公开的门槛，判定说明按文字显示',()=>{
  const el={}
  renderProseWithBattlePanels(el,mes,'',2,{1:{type:'noncombat',data:{变化:['甲进行隐匿，大失败。','<img src=x>']}}})
  assert.match(el.innerHTML,/data-cr-check="miss".*大失败.*&lt;img src=x&gt;/)
  assert.doesNotMatch(el.innerHTML,/门槛|<img/)
})
test('TT 批量格式化在清理标签前插入判定，虚拟滚动可反复调用，和手动渲染互不重复',t=>{
  let hook
  const messageFormatter={stage:{AFTER_MARKDOWN:'afterMarkdown'},addHook(fn,opt){
    assert.equal(opt.stage,'afterMarkdown')
    hook=fn
  }}
  const ctx={messageFormatter,characterId:0,characters:[{name:'甲',data:{extensions:{cultivation_remake_bound:true}}}]}
  const prev=globalThis.SillyTavern
  globalThis.SillyTavern={getContext:()=>ctx}
  t.after(()=>{if(prev)globalThis.SillyTavern=prev;else delete globalThis.SillyTavern})
  const meta={floor:2,swipe:0,textHash:hashText(mes),panels}
  const msg={mes,swipe_id:0,variables:[{remake_meta:meta}]}
  createPlanDController({st:{chat:[{}, {}, msg],eventSource:new EventEmitter(),event_types:{}}})
  const html='<p>浅槽。</p><p><panel id="1"/></p><p>石门。</p>'
  const context={messageId:2}
  const out=hook(html,context)
  assert.match(out,/浅槽。.*<details data-cr-check="normal">.*破解阵法.*<\/details>.*石门/)
  assert.equal(hook(out,context),out)
  assert.equal(hook(html,context),out)
  assert.equal(hook(html+html,context).match(/<details/g).length,1)
  assert.equal(hook('REMAKEPANEL1SLOT',context),'REMAKEPANEL1SLOT')
  for(const skip of [{isSystem:true},{isUser:true},{isReasoning:true},{messageId:-1}])
    assert.equal(hook(html,{...context,...skip}),html)
  msg.swipe_id=1
  assert.equal(hook(html,context),html)
  msg.swipe_id=0
  msg.mes='修改正文'
  assert.equal(hook(html,context),html)
  msg.mes=mes
  ctx.groupId='group'
  assert.equal(hook(html,context),html)
})
test('TT 打开聊天时即使没有逐条渲染事件也能还原；普通楼层与未绑定角色不接管',t=>{
  const stub=(name,value)=>{
    const prev=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>prev?Object.defineProperty(globalThis,name,prev):delete globalThis[name])
  }
  const ctx={characterId:0,extensionSettings:{},characters:[{avatar:'试读.png',data:{extensions:{cultivation_remake_bound:true}}}]}
  const slot={remake_meta:{textHash:hashText(mes),panels}}
  const chat=[{mes:'开场'},{is_user:true,mes:'破阵'},{mes,variables:[slot]}]
  const bus=new EventEmitter(),events=Object.fromEntries(['CHAT_CHANGED','MESSAGE_SWIPED','GENERATION_STOPPED','CHARACTER_MESSAGE_RENDERED','MORE_MESSAGES_LOADED'].map(k=>[k,k]))
  const el={innerHTML:'',querySelector:()=>null}
  const row={getAttribute:()=>2,querySelector:()=>el.innerHTML.includes('cr-check')}
  stub('SillyTavern',{getContext:()=>ctx})
  stub('requestAnimationFrame',f=>f())
  stub('document',{querySelectorAll:()=>[row],querySelector:()=>el})
  createPlanDController({st:{chat,eventSource:bus,event_types:events},recoveryStore:{}})
  assert.match(el.innerHTML,/cr-check/)
  el.innerHTML=''
  bus.emit(events.CHAT_CHANGED)
  assert.match(el.innerHTML,/cr-check/)
  el.innerHTML='原楼'
  chat[2].mes='已改写'
  bus.emit(events.MORE_MESSAGES_LOADED)
  assert.equal(el.innerHTML,'原楼')
  chat[2].mes=mes
  ctx.characters[0].data.extensions.cultivation_remake_bound=false
  bus.emit(events.CHAT_CHANGED)
  assert.equal(el.innerHTML,'原楼')
  assert.deepEqual(Object.keys(slot),['remake_meta'])
})
