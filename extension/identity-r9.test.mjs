import test from 'node:test'
import assert from 'node:assert/strict'
import {identityScope} from './cultivation-remake/src/identity.mjs'
import {publicIntroductions} from './cultivation-remake/lib/npc/evidence.mjs'

function scenario({gender='女',label='蒙面药师',name='程晚',input,ids=['a'],present=[],observers=['a','player'],summary,actors=['a'],fresh=false}={}){
 const pronoun=gender==='男'?'他':'她'
 const npc=(id,称呼)=>({人物ID:id,性别:gender,npc信息:{称呼,姓名已公开:false}})
 const save={玩家名:'沈舟',人物:{沈舟:{人物ID:'player'},叶心:npc('b','青衣剑客')},presentNpcIds:present}
 if(!fresh)save.人物[name]=npc('a',label)
 const request=input??('我在路口遇见'+label+'。我向'+pronoun+'问：“怎么称呼？”'+pronoun+'愿意当面告诉我自己的本名。')
 const beat={order:1,summary:summary??(label+'当面报出姓名'+name+'。'),observableBy:observers}
 const plan={refs:{characters:actors.map(id=>({id}))},beats:[beat],scene:{presentNpcIds:[]}}
 const drafts=fresh?[{id:'a',fixed:true,name,encounterAlias:label}]:[]
 const scope=identityScope(save,drafts,request,ids,plan)
 const actual=text=>{
   const after=structuredClone(save),calls=[]
   publicIntroductions(after,text,ids,{},(...x)=>calls.push(x),scope.answerTarget)
   return {after,calls}
 }
 return {scope,actual,save,name}
}
const anchor='正是先前在客栈见过的那位药师。'
const ask='走近了，你停下脚步，抬手向她拱了拱：“上次还没请教，你叫什么名字？”'
const speak='她闻言停住脚步，隔着面巾开口，声音温润清亮：'
const reply='“程晚。”'
const full=anchor+'\n'+ask+'\n\n'+speak+reply
function accept(options,story){
 const {scope,actual,name}=scenario(options)
 assert.equal(scope.preview(story),story)
 scope.check(story,[])
 const {after,calls}=actual(story)
 assert.deepEqual(calls,[['a',name,story.indexOf(name)]])
 assert.equal(after.人物[name].npc信息.姓名已公开,true)
 assert.equal(after.人物.叶心.npc信息.姓名已公开,false)
}
function deny(options,story){
 const {scope,actual,save}=scenario(options)
 assert.throws(()=>scope.check(story,[]),/未公开姓名/,story)
 assert.ok(!scope.preview(story).includes('程晚'),story)
 assert.deepEqual(actual(story),{after:save,calls:[]},story)
}

test('已有真名仅从答语位置开始公开，分段与否不改变身份',()=>{
 for(const text of [full,full.replaceAll('\n',''),full.replaceAll('“','「').replaceAll('”','」'),full.replace('药师。','蒙面药师。')]){
   accept({},text+'程晚点头。')
   const {scope}=scenario()
   const early='程晚走过来。'+text
   assert.throws(()=>scope.check(early,[]),/未公开姓名/)
   assert.ok(!scope.preview(early).includes('程晚'))
   assert.ok(!scope.preview(text.slice(0,-1)).includes('程晚'))
 }
})
test('另一位已有角色，第一人称问话、另一性别与称呼，话语主体不依赖人名',()=>{
 accept({name:'林仲秋',label:'灰衣船夫',gender:'男'},'灰衣船夫走近。我向他拱手问：「请问，你叫什么名字？」他闻言，低声答道：「林仲秋。」')
 accept({summary:'蒙面药师本名程晚，是她当面自报的。'},full)
 accept({name:'罗芸',label:'青衣掌柜'},'青衣掌柜停下脚步。你朝她抱拳：“怎么称呼？”她答道：“罗芸。”')
})
test('省略明确先行词、引用、错指、换人或跨越场景均不接续',()=>{
 for(const prefix of ['','正是那位剑客。','另一位药师。','蒙面药师的徒弟走近。','药师和她师姐走来。','旁人提起了那位药师。','画里是那位药师。','听说正是那位药师。',anchor+'数日后。',anchor+'旁人上前。',anchor+'“我是她师姐。”']){
   deny({},prefix+ask+speak+reply)
 }
})
test('问别人、问错问题、玩家自报、转述或抢答都不授权',()=>{
 for(const q of [ask.replace('你叫什么名字','你师姐叫什么名字'),ask.replace('你叫什么名字','伤好了吗'),ask.replace('向她','向他'),
   ask.replace('你停下脚步','师兄停下脚步'),ask.replace('向她','向她身旁的侍女'),ask.replace('你叫什么名字','你是不是想问我叫什么名字')])
   deny({},anchor+q+speak+reply)
 for(const line of ['他答道：','我答道：','她的同伴答道：','她看向掌柜，掌柜开口：','她摇头，旁人抢答：','她闻言，读出纸上的字：',
   '她闻言，开口转述：','她没开口，身后传来声音：','她闻言，隔着面巾开口，旁人答道：','她说了句“等一下”，接着答道：',
   '她闻言，开口，声音来自身后：','她闻言，打算开口：','她兀自沉默。另一位药师答道：'])deny({},anchor+ask+line+reply)
 for(const after of ['这是她替师姐报的名字。','说话的是旁人。','那声音却来自门外。','她只是照着书信念了一遍。'])deny({},full+after)
 for(const wrong of ['“叶心。”','“沈舟。”','“程晚？”','“听说她叫程晚。”','“我师姐叫程晚。”'])
   assert.deepEqual(scenario().actual(anchor+ask+speak+wrong).calls,[])
})
test('不能从唯一档案或答词反推许可，规划受众、请求和当前出场必须一致',()=>{
 for(const options of [
   {gender:'男'},{input:'我没有问名，她仍然匿名。'},{input:'我问她怎么称呼。'},{input:'我愿意报自己的本名。'},
   {input:'青衣剑客愿意告诉我自己的本名。'},{input:'我遇见蒙面药师。青衣剑客愿意告诉我自己的本名。'},
   {summary:'药师拒绝回答。'},{summary:'青衣剑客报出自己的本名程晚。'},{summary:'蒙面药师的本名程晚，是他当面自报的。'},
   {summary:'药师不能冒充旁人，自报本名程晚。'},{summary:'蒙面药师不肯报出本名程晚。'},
   {summary:'有人转述蒙面药师自报本名程晚。'},{summary:'蒙面药师本名程晚。'},{actors:[]},{actors:['b']},{observers:['a']},{observers:['player']},
   {ids:['b']},{ids:['a','b']},{actors:['a','b']},{present:['a','b']},{fresh:true}
 ])deny(options,full)
})
