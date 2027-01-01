import test from 'node:test'
import {createHash} from 'node:crypto'
import {phrases} from './cultivation-remake/ui/reader/phrases.mjs'
import assert from 'node:assert/strict'
import {appendReply,availablePhrases,mergeReplies,resolveReply} from './cultivation-remake/ui/reader/replies.mjs'
import {replyPaths} from './cultivation-remake/ui/reader/reply-icons.mjs'

const actor={user:'沈青舟',female:true}
test('旧卡分类、各分组、自定和指定人物均有独立的本地图标入口',()=>{
  const keys=availablePhrases().flatMap(c=>[c.id,...c.groups.map(g=>g.id)])
  assert.equal(keys.length,43)
  for(const id of [...keys,'custom','actors'])assert.match(replyPaths[id],/^M/,id)
})

test('旧卡 644 条内置回复与档案开关无关，原序、标签、前缀和人物模板完整',()=>{
  // 旧卡 src/面板美化/行动快捷回复.json 的 categories，略去图标等展示字段。
  const source=phrases.map(c=>[c.id,c.label,c.groups.map(g=>[
    g.id,g.label,g.prefix||'',g.replies.map(r=>[r.label,r.text])
  ])])
  assert.equal(createHash('sha256').update(JSON.stringify(source)).digest('hex'),
    '0ff5d993697d3b654496bec9e5019927f08425ee2f6979d024dfd92014814cac')
  for(const enabled of [false,true]){
    const all=availablePhrases(enabled)
    assert.deepEqual(all.map(c=>[c.id,c.groups.flatMap(g=>g.replies).length]),
      [['daily',252],['exploration',94],['nsfw',236],['detail',62]])
    for(const [i,c] of phrases.entries()){
      assert.equal(all[i].groups.length,c.groups.length)
      for(const [j,g] of c.groups.entries()){
        const result=all[i].groups[j]
        assert.equal(result.id,g.id)
        assert.equal(result.replies.length,g.replies.length)
        for(const [k,r] of g.replies.entries()){
          const item=result.replies[k]
          assert.ok(item.label===r.label && item.text===(g.prefix||'')+r.text,g.id+' #'+k)
          for(const chosen of [[],['甲','乙','丙']]){
            const text=resolveReply(item.text,actor,chosen)
            assert.ok(text.trim()&&!/\{\{|\}\}/.test(text),g.id+' #'+k)
          }
        }
      }
    }
  }
})

test('手动导入的私密自定义回复仍带保护标记',()=>{
  const reply={label:'自定',text:'测试'}
  const rows=mergeReplies([],{categories:[
    {id:'nsfw',label:'甲',replies:[reply]},
    {id:'detail',groups:[{id:'declaration',label:'乙',replies:[reply]}]},
    {id:'daily',label:'丙',replies:[{...reply,private:true}]}
  ]})
  assert.deepEqual(rows.map(r=>r.private),[true,true,true])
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
