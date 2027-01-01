import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyDisclosures,verifySpokenDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'
const person=(人物ID,称呼)=>({人物ID,npc信息:{称呼}})
const save={玩家名:'沈青舟',人物:{沈青舟:{},韩映雪:person('h','韩姑娘'),厉无常:person('l','厉先生'),乔雨:person('q','乔姑娘')}}
const secret=(id,summary)=>({id,type:'秘密',status:'active',summary,knownBy:['player','h']})
const a=secret('a','暗号是暮鼓三声。'),b=secret('b','口令是风起青萍。'),c=secret('c','亭下埋有一枚金印。')
const archive={events:[a,b,c]}
const say=(e=a,to='厉无常')=>'你对'+to+'说：“'+e.summary+'”'
function check(input,pass,e=a,body=say(e),listener='l',quote=body){
 const spoken=()=>verifySpokenDisclosures(archive,save,body,input)
 const memory=()=>verifyDisclosures(archive,{updatedEvents:[{id:e.id,addKnownBy:[listener],quote}]},save,body,input)
 if(pass){spoken();memory()}else{
   assert.throws(spoken,{code:'RECEIPT_CONFLICT'})
   assert.throws(memory,/addKnownBy/)
 }
}
const quiet='我轻声对厉无常说：“假如你问起昨晚的暗号，我也不会说。”我只把这句话告诉他，守住原先的口令。'
for(const input of [
 quiet,'我对厉无常说：“假如你问起昨晚的暗号，我也不会说。”',
 '我对厉无常说：“别白费力气，我不会告诉你暗号。”',
 '我对厉先生说：「别费劲了。哪怕你追问，我也不会开口。」',
 '我对厉无常说：“你只管等着，暗号我绝口不提。”',
 '我先想告诉厉无常，还是算了，守住口令。',
 '我告诉厉无常暗号，等等，我改口只对乔雨说。',
 '我对厉无常说：“暗号是暮鼓三声。”收回刚才的决定，只聊风雪。',
 '只用传音把暗号暮鼓三声告诉厉无常。'
])test('拒答、撤回、受众或媒介不符 '+input,()=>check(input,false))
for(const input of [
 '我对厉无常说：“上次没来得及说，暗号是暮鼓三声。”',
 '我对厉先生说：“本来不想说，最后还是告诉你，暗号是暮鼓三声。”',
 quiet+'我改主意了，亲口把暗号暮鼓三声告诉厉无常。',
 '我不告诉乔雨暗号，改为对厉无常说：“暗号是暮鼓三声。”',
 '我不告诉厉无常风起青萍这个口令，只告诉厉无常暗号暮鼓三声。'
])test('真实传达 '+input,()=>check(input,true))
test('相同受众，两条暗号互不授权，两次主动传达均可',()=>{
 const input='我把暗号暮鼓三声告诉厉无常，但不把口令风起青萍告诉厉无常。'
 check(input,true);check(input,false,b)
 const both='我告诉厉无常暗号暮鼓三声，又告诉厉无常口令风起青萍。'
 check(both,true);check(both,true,b)
 check('我不告诉厉无常暗号，只告诉厉无常金印的位置。',true,c)
})
test('相同收件人只说另一秘密、说一半或改口撤回',()=>{
 check('我把口令风起青萍告诉厉无常。',false)
 check('我告诉厉无常金印的位置。',false)
 check('我只把暗号暮鼓三声的头两个字告诉厉无常。',false)
 check('把原暗号告诉厉无常。改口，换成口令风起青萍。',false)
})
test('同一段有拒绝和另一事实，按各自宾语审查',()=>{
 const input='我对厉无常说：“金印我绝不会告诉你。暗号是暮鼓三声。”'
 check(input,true);check(input,false,c)
})
test('传音、未送达、只见交谈、没有听见',()=>{
 const input='只用传音把暗号暮鼓三声告诉厉无常。'
 const body='你向厉无常传音：“暗号是暮鼓三声。”'
 check(input,true,a,body)
 for(const visible of [body+'传音未能送达。',say()+'厉无常没有听见。',say()+'厉无常只看见你动了动嘴唇，听不清内容。']){
  const quote=visible.startsWith(body)?body:say()
  assert.throws(()=>verifyDisclosures(archive,{updatedEvents:[{id:a.id,addKnownBy:['l'],quote}]},save,visible,''),/addKnownBy/)
 }
 check('我不说暗号。',true,a,'韩映雪对厉无常说：“暗号是暮鼓三声。”')
})
const all=['player','h','l'],two=['player','l']
function record(summary,knownBy,quote){return {type:'见闻',summary,quote,knownBy,participants:all}}
function review(body,newEvents,input='',updatedEvents=[]){
 verifyDisclosures(archive,{newEvents,updatedEvents},save,body,input)
}
const line='你只对厉无常低声说：“今夜在长桥等我。”'
const seen='韩映雪看见二人交谈，没听见说了什么。'
test('仅旁观与听到私语分开，坏记忆可删可分拆',()=>{
 const body=line+seen
 const message=record('沈青舟让厉无常今夜在长桥等我。',two,line)
 const observer=record(seen,all,seen)
 review(body,[message,observer]);review(body,[])
 for(const event of [
    {...message,knownBy:all},
    record('沈青舟说“今夜在长桥等我”，韩映雪没听见说了什么。',all),
    {...observer,quote:line},
    {...observer,keywords:['今夜在长桥等我']},
    record('沈青舟只向厉无常传音，邀他夜里到桥边相会。',all,line)
 ])assert.throws(()=>review(body,[event]),/知情|私语/)
})
test('两段私语各自给听见的人，不能借同轮另一段的受众',()=>{
 const next='你向韩映雪传音：“守好北门。”'
 const ra=record('你交代厉无常今夜在长桥等我。',two,line)
 const rb=record('你请韩映雪守好北门。',['player','h'],next)
 review(line+next,[ra,rb])
 for(const mixed of [{...ra,summary:ra.summary+rb.summary},{...rb,quote:line+next},{...ra,knownBy:['player','h']}]){
   assert.throws(()=>review(line+next,[mixed]),/知情|私语/)
 }
})
test('同一行既有公开事实也有私语，公开的见闻可正常写入',()=>{
 const publicLine='你当众说：“明晨开市。”'
 review(line+publicLine,[record('沈青舟当众说出明晨开市。',all,publicLine)])
 review('你和厉无常聊得投机。韩映雪在旁。',[record('韩映雪见二人交谈。',all)])
})
test('旧秘密不通过独立见闻、关键词或状态备注旁路扩散',()=>{
 for(const event of [record(a.summary,all),{...record('三人再度聚首交谈。',all),keywords:['暮鼓三声']}]){
   assert.throws(()=>review(say(),[event]),/addKnownBy/)
 }
 const body=say()
 review(body,[record(a.summary,all)],'我告诉厉无常暗号暮鼓三声。',[{id:a.id,quote:body,addKnownBy:['l']}])
 const note={id:'c',status:'fulfilled',note:'另一件事是守好北门。'}
 assert.throws(()=>review('你向厉无常传音：“守好北门。”',[],'',[note]),/知情|私语/)
})

test('同一段明示两个口令，不能只检查第一条',()=>{
 const body='你对厉无常说：“暗号是暮鼓三声。口令是风起青萍。”'
 const input='我告诉厉无常暮鼓三声和风起青萍这两个口令。'
 check(input,true,a,body);check(input,true,b,body)
 check('我只告诉厉无常暗号暮鼓三声，不告诉厉无常口令风起青萍。',false,b,body)
})
test('短动作后的连续发言不能靠逗号绕开授权，也不借他人的话越权',()=>{
 const body='你压低嗓子，对厉无常说：“暗号是暮鼓三声。”'
 check(quiet,false,a,body)
 check('我把暗号暮鼓三声告诉厉无常。',true,a,body)
 check(quiet,true,a,'韩映雪压低嗓子，对厉无常说：“暗号是暮鼓三声。”')
})
test('传音原文无引号也不能扩大受众，单独目击允许',()=>{
 const body='你向厉无常传音告知今夜在长桥等我。'
 const privateRecord=record('沈青舟向厉无常传音告知今夜在长桥等我。',two,body)
 assert.throws(()=>review(body,[{...privateRecord,knownBy:all}]),/知情|私语/)
 review(body+seen,[privateRecord,record(seen,all,seen)])
})
test('原始口令只作否认或假设，不提取二手引语作实际传达',()=>{
 const input='我不告诉厉无常暗号。'
 for(const quote of ['你对厉无常说：“我不会说出那个暗号。”','你对厉无常说：“假如暗号是暮鼓三声呢？”']){
   verifySpokenDisclosures(archive,save,quote,input)
   assert.throws(()=>review(quote,[],input,[{id:'a',quote,addKnownBy:['l']}]),/addKnownBy/)
 }
})

test('直接受众听到的是保密要求，内层提到的姓名仍不是收件人',()=>{
 check('我只对韩映雪说：“厉无常要是问起，请守住口令。”',false)
 check('我仅向韩姑娘说：“厉先生再来，你也别告诉他暗号。”',false)
 check('我把暗号暮鼓三声告诉厉无常。我对乔雨说：“我不会告诉你暗号。”',true)
 check('我只对韩映雪说：“厉无常要是问起，请守住口令。”后来我决定只把暮鼓三声告诉厉无常。',true)
})
