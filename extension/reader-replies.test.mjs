import test from 'node:test'
import assert from 'node:assert/strict'
import {appendReply,availablePhrases,mergeReplies,resolveReply} from './cultivation-remake/ui/reader/replies.mjs'
import {replyPaths} from './cultivation-remake/ui/reader/reply-icons.mjs'

const actor={user:'沈青舟',female:true}
test('旧卡分类、各分组、自定和指定人物均有独立的本地图标入口',()=>{
  const keys=availablePhrases(true).flatMap(c=>[c.id,...c.groups.map(g=>g.id)])
  assert.equal(keys.length,43)
  for(const id of [...keys,'custom','actors'])assert.match(replyPaths[id],/^M/,id)
})

test('快捷回复沿用旧卡四类预设，私密分组按许可读取，模板及前缀均能代入',()=>{
  const all=availablePhrases(true),normal=availablePhrases(false)
  assert.deepEqual(all.map(c=>[c.id,c.groups.flatMap(g=>g.replies).length]),
    [['daily',252],['exploration',94],['nsfw',236],['detail',62]])
  assert.deepEqual(normal.map(c=>c.id),['daily','exploration','detail'])
  assert.equal(normal.flatMap(c=>c.groups.flatMap(g=>g.replies)).length,405)
  for(const category of all)for(const group of category.groups)for(const r of group.replies){
    assert.ok(r.label.trim()&&r.text.trim())
    assert.doesNotMatch(resolveReply(r.text,actor),/\{\{|\}\}/)
    if(group.prefix)assert.ok(r.text.startsWith(group.prefix))
  }
  assert.equal(availablePhrases().some(c=>c.id==='nsfw'),false)
})

test('默认称呼、重复选角、主角分身与旧卡性别槽位只解析一次',()=>{
  const trio='{{yuri1|甲}}、{{yuri2|乙}}、{{yuri3|丙}}'
  const chosen=['云岚','云岚','沈青舟']
  assert.equal(resolveReply('{{npc1|师尊}}带主角入山。',actor),'师尊带沈青舟入山。')
  assert.equal(resolveReply('{{npcs|同伴}}',actor,chosen),'云岚、云岚分身1、沈青舟分身1')
  assert.equal(resolveReply(trio,actor,chosen),'沈青舟、云岚、云岚分身1')
  assert.equal(resolveReply(trio,{...actor,female:false},chosen),'云岚、云岚分身1、沈青舟分身1')
  assert.equal(resolveReply('{{npc1}} {{user}}',actor,['主角山人']),'主角山人 沈青舟')
})

test('兼容旧卡 JSON，合并不覆盖，不因越界或空文件写入部分列表',()=>{
  const original=[{id:'a',label:'问候',text:'有劳了。'}]
  const list=mergeReplies(original,{format:'rb-custom-quick-replies',version:1,replies:[
    ...original,{id:'a',name:'问候',content:'道友留步。'}]})
  assert.equal(list.length,2)
  assert.notEqual(list[0].id,list[1].id)
  assert.equal(mergeReplies(list,[...list]).length,2)
  const grouped=mergeReplies(list,{categories:[{label:'探访',prefix:'请',groups:[
    {label:'夜行',prefix:'独自',replies:[{label:'入林',text:'入林。'}]}]}]})
  assert.equal(grouped[2].label,'探访 · 夜行 · 入林')
  assert.equal(grouped[2].text,'请独自入林。')
  assert.throws(()=>mergeReplies(list,[null,{}]),/没有可用/)
  assert.throws(()=>mergeReplies(list,[{label:'长文',text:'一'.repeat(6001)}]),/6000/)
  assert.throws(()=>mergeReplies(list,Array.from({length:300},(_,i)=>({label:'行'+i,text:'句'}))),/300/)
  assert.equal(original.length,1)
  assert.equal(list.length,2)
})

test('预设只在草稿末尾追加，冒泡一次 input，无发送或越限写入',()=>{
  const events=[]
  const input={value:'保留草稿',dispatchEvent:e=>events.push([e.type,e.bubbles]),focus(){},
    setSelectionRange(a,b){assert.equal(a,b);assert.equal(a,this.value.length)}}
  const preset=availablePhrases()[0].groups[0].replies.find(r=>r.label==='师尊亲自传功')
  appendReply(input,resolveReply(preset.text,actor,['云岚']))
  assert.match(input.value,/^保留草稿\n让云岚根据/)
  assert.deepEqual(events,[['input',true]])
  input.value='已换行\n'
  appendReply(input,'继续')
  assert.equal(input.value,'已换行\n继续')
  input.maxLength=1
  assert.throws(()=>appendReply(input,'继续'),/上限/)
  input.readOnly=true
  assert.throws(()=>appendReply(input,'继续'),/暂不可用/)
  assert.throws(()=>appendReply(null,'继续'),/暂不可用/)
  assert.equal(input.value,'已换行\n继续')
  assert.equal(events.length,2)
})
