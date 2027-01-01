import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {verifyDisclosures,verifySpokenDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'

const names=['陆行','柳青','方柏','张远']
const save={玩家名:names[0],人物:Object.fromEntries(names.map((name,i)=>[name,{人物ID:i?'n'+i:'player',...(i&&{npc信息:{}})}]))}
const [hero,listener,bystander,friend]=['player','n1','n2','n3']
const pair=[hero,listener],all=[...pair,bystander]
const words='“过了山门，请挂起三盏红灯。”'
const intent='我等方柏走到前头，只靠近柳青耳边说：'+words
const beat={summary:'陆行低声对柳青说：'+words,observableBy:pair}
const event=(knownBy,quote=words)=>({type:'约定',participants:pair,summary:'山门红灯的约定',knownBy,quote})
const check=(text,ids,order=intent,beats=[beat],s=save)=>verifyDisclosures({events:[]},{newEvents:[event(ids)]},s,text,order,beats)
const blocked=(...args)=>assert.throws(()=>check(...args),/私语/)
test('记忆核验原型与浏览器副本完全一致',()=>{
  const text=path=>readFileSync(new URL(path,import.meta.url),'utf8').replaceAll('\r','')
  assert.equal(text('../prototype/memory/disclosure.mjs'),text('./cultivation-remake/lib/memory/disclosure.mjs'))
})
test('时间状语不能成为私语主体或听者，换序和转用代词也不能换受众',()=>{
  for(const lead of ['他趁着方柏走远，','陆行趁方柏走远，','等方柏绕到前面后，陆行','方柏去探路时，陆行','待方柏走过，陆行','陆行等方柏上了桥，']){
    for(const action of ['放慢脚步，凑到柳青耳边，压低声音说道：','只向柳青低声说：']){
      const line=lead+action+words
      check(line,pair)
      blocked(line,[hero,bystander])
      blocked(line,[listener,bystander])
      blocked(line,all)
    }
  }
})
test('调换说话人与接收者，不能把主角或之前发话者永久放进所有私语',()=>{
  const line='柳青趁陆行走远，靠近方柏耳边，低声说道：'+words
  check(line,[listener,bystander])
  blocked(line,[hero,bystander])
  const other='“回营后就收起白旗。”'
  const both=line+'陆行趁柳青走远，凑到张远耳边说：'+other
  const accept=(...newEvents)=>verifyDisclosures({}, {newEvents},save,both,intent,[beat])
  const separate={...event([hero,friend],other),summary:'收旗的约定'}
  accept(event([listener,bystander]),separate)
  assert.throws(()=>accept(event([listener,bystander]),event([hero,friend],other)),/私语/)
  assert.throws(()=>accept(event([listener,bystander],other)),/私语/)
  assert.throws(()=>accept(event([hero,friend])),/私语/)
})
test('代词不借旁观者，含混受众、宽泛在场名单、引语内姓名不能扩权',()=>{
  const line='他趁方柏赶路，凑近柳青耳边说：'+words
  check(line,pair,'',[beat])
  blocked(line,[listener,bystander],'',[{...beat,observableBy:[bystander,listener]}])
  blocked(line,all,'',[{...beat,observableBy:all}])
  const s=structuredClone(save)
  s.人物.柳青.npc信息.称呼=s.人物.方柏.npc信息.称呼='师兄'
  blocked('陆行凑到师兄耳边，低声说：'+words,pair,intent,[beat],s)
  const quoted='“记得提醒方柏带好斗笠。”'
  assert.throws(()=>verifyDisclosures({}, {newEvents:[event(all,quoted)]},save,
    '陆行趁方柏走远，凑到柳青耳边，低声说：'+quoted,intent),/私语/)
})
test('实际未听清、猜测或只看到动作均不能授权；后来明确转告同一内容才能授权',()=>{
  const line='陆行趁方柏走远，凑到柳青耳边，低声说道：'+words
  blocked(line+'柳青没听清。',pair)
  blocked(line+'方柏猜到了他们的约定。',all)
  blocked(line+'方柏只见两人说话。',all)
  blocked(line+'柳青对方柏说：“改日另约。”',all)
  blocked(line+'柳青对方柏说：'+words+'方柏没有听清。',all)
  check(line+'柳青对方柏说：'+words,all)
  const publicScene={summary:'方柏看见二人交谈。',knownBy:all}
  verifyDisclosures({}, {newEvents:[event(pair),publicScene]},save,line+publicScene.summary,intent)
})
test('私语内容不能夹在公开备注或里程碑，既有秘密仍要求真实转达',()=>{
  const line='陆行趁方柏走远，凑到柳青耳边，低声说：'+words
  const prior={id:'old',summary:'暗号是月白风清。',knownBy:pair,type:'秘密',status:'active'}
  const archive={events:[prior,{id:'shared',knownBy:all,summary:'同行。'}]}
  for(const delta of [{updatedEvents:[{id:'shared',note:words}]},{milestones:[{npcId:bystander,text:words}]}])
    assert.throws(()=>verifyDisclosures(archive,delta,save,line,intent),/私语/)
  const send='陆行对方柏说：“暗号是月白风清。”'
  const update=quote=>({updatedEvents:[{id:'old',quote,addKnownBy:[bystander]}]})
  assert.throws(()=>verifySpokenDisclosures(archive,save,send,'我拒绝告诉方柏暗号。'),/未获授权/)
  assert.throws(()=>verifyDisclosures(archive,update(line),save,line,intent),/addKnownBy/)
  verifyDisclosures(archive,update(send),save,send,'我告诉方柏暗号是月白风清。')
})
