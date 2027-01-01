import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {turnFacts} from './cultivation-remake/src/turn-facts.mjs'
import {declaredTarget} from './cultivation-remake/src/gu-intent.mjs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'
import {加时} from './cultivation-remake/lib/growth/clock.mjs'

const player='云岫'
const person=id=>({人物ID:id,寿元:{年龄:30,寿命:100},资源池:{气血损失:0},属性:{根骨:5},修炼进度:{大境界:'炼气',小境界:'前期'},npc信息:{}})
const initial={玩家名:player,时间:{年:101,月:1,日:31,时辰:'申时',秒:0},
  人物:{云岫:person('player'),桑青:person('a'),柳白:person('b')}}
const start=seconds=>({...structuredClone(initial),时间:加时(initial.时间,seconds)})
const context=(save,beats,extra={})=>({initial,save,player,plan:{beats},...extra})
const row=(panel,seconds,product,tool='craft_batch')=>({panel,seconds,product,tool})
const steps=[row('1',7200,'星纹刀'),row('2',3600,'碧玉丸')]
const panel=(skill,...batches)=>({production:{skill,trace:{batches:batches.map(seconds=>({seconds}))}}})
const forge={panels:{1:panel('炼器',3600,3600),2:panel('炼丹',3600)}}
const beat=(summary,panelId)=>({summary,panelId})
const save=start(10800)
const plan=(s='',t='')=>context(save,[beat(s,'1'),beat(t,'2')],forge)
const proof=turnFacts.plan(plan(),steps)
const bad=(run,m)=>assert.throws(run,{code:'RECEIPT_CONFLICT'},m)
const story=(text,p=proof,s=save)=>turnFacts.story(p,{save:s,text})
test('逐工序换算小时、刻、半时辰与组合单位，合计正确仍不得对调',()=>{
  for(const first of ['7200秒','120分钟','八刻钟','2小时','一时辰','一个小时六十分'])
    for(const second of ['三千六百秒','一小时','半个时辰','四刻','三刻钟又十五分钟']){
      assert.doesNotThrow(()=>turnFacts.plan(plan('开炉耗时'+first,'炼丹用时'+second),steps))
      bad(()=>turnFacts.plan(plan('开炉耗时'+second,'炼丹用时'+first),steps))
    }
  bad(()=>turnFacts.plan(plan('碧玉丸用时一小时','星纹刀用时两小时'),steps))
  bad(()=>story('第一道工序碧玉丸用时两小时。'))
  bad(()=>story('两道工序各耗时一个时辰。'))
  for(const n of ['三个小时','一时辰半','一个半时辰','1.5时辰','十二刻','一万零八百秒'])
    story('两道工序前后共'+n+'。')
  for(const text of ['两道工序总耗时六小时','全程历时两个时辰','整轮共用四旬'])bad(()=>story(text),text)
  story('先炼器，后炼丹，随后收起成品。')
})
test('逐炉和整批相互独立，同句分段及逆序记忆按对象核对，歧义不猜',()=>{
  for(const s of ['星纹刀每炉用时一小时，整批星纹刀用时两小时。','第一道工序耗时八刻，第二道工序耗时四刻。','碧玉丸用时1小时而星纹刀用时2小时。','第三炉用时一小时。'])
    assert.doesNotThrow(()=>story(s),s)
  for(const s of ['星纹刀每炉用时两小时','第一炉用时半小时','第二批用时两个时辰','碧玉丸用时2小时而星纹刀用时1小时','整批星纹刀用时一小时'])
    bad(()=>story(s),s)
  const same=turnFacts.plan(plan(),steps.map(r=>({...r,product:'星纹刀'})))
  story('星纹刀用时一小时',same)
  bad(()=>turnFacts.story(same,{save,prose:'用时一小时。<panel id="1"/>耗时两小时。<panel id="2"/>'}))
  turnFacts.story(same,{save,prose:'用时两小时。<panel id="1"/>耗时一小时。<panel id="2"/>'})
  bad(()=>turnFacts.plan({...plan(),panels:{1:panel('炼器',3550)}},steps))
})
test('普通时钟、跨月、停点、战斗按实际经过计时，时刻、旧事、旁人和计划不占工序',()=>{
  const check=(seconds,rows,extra,yes,no)=>{
    const s=start(seconds)
    const p=turnFacts.plan(context(s,[beat('','1')],extra),rows)
    for(const x of yes)assert.doesNotThrow(()=>story(x,p,s),x)
    for(const x of no)bad(()=>story(x,p,s),x)
  }
  check(40,[row('1',40,null,'advance_scene')],{},['四十秒过去。','上次等了三天。','若等三旬再走。','三旬前。','他问道：“四旬过去了？”',
    '再过一小时就走。','还要等待一小时。','修仙历101年1月31日申时。','桑青独自在别处打坐了一小时。'],['四旬过去。','过了四刻钟。'])
  check(28*86400,[],{},['一个月过去。','经过二十八天。'],['一个月又一日过去。'])
  check(1,[],{battle:{panelId:'1',elapsedSeconds:1}},['交锋耗时一秒。'],['交锋耗时两秒。'])
  check(0,[],{},['原地停手。'],['过了十秒。'])
})
test('交接拒绝后只修正描述，草稿恢复后新增和更新的事件独立对账',()=>{
  const c=createTurnConsistency([turnFacts])
  for(const {panel,seconds,product} of steps)c.record({name:'craft_batch',receipt:{panelId:panel,result:{elapsedSeconds:seconds,生产:{产物:{名称:product}}}}})
  bad(()=>c.plan(plan('两个时辰火毕。')))
  c.plan(plan('一时辰火毕。','半个时辰后出炉。'))
  const reloaded=createTurnConsistency([turnFacts],JSON.parse(JSON.stringify(c.export())))
  for(const key of ['newEvents','updatedEvents'])for(const field of ['summary','quote']){
    const verify=claim=>reloaded.verify('check',{save,memory:{[key]:[{[field]:'碧玉丸耗时一小时。'},{[field]:claim}]}})
    verify('星纹刀耗时两小时。')
    bad(()=>verify('星纹刀耗时四小时。'))
  }
})
test('在世人物只核对明示当前事实，传闻、伪装、否定、过往、假设和重名保留',()=>{
  const s=structuredClone(save)
  s.人物.桑青.npc信息={称呼:'药师',曾用称呼:['青衣']}
  s.人物.柳白.npc信息={称呼:'药师'}
  for(const text of ['药师已死。','同名的桑青已经死了。','你听说桑青已死。','传闻桑青的尸身已运走。','桑青并未身亡。','地上并不是桑青的尸身。','桑青装死。','若桑青身亡，便不再回来。','桑青假装身亡。','回忆中，柳白的尸身已然冰冷。','他谎称桑青死了。','桑青死里逃生。','桑青死不了。','桑青已死只是谣言。','“柳白已经身亡。”他说。'])
    assert.doesNotThrow(()=>story(text,proof,s),text)
  for(const text of ['青衣已死。','桑青并未身亡，柳白却已死。','桑青已经身亡。','柳白的遗体躺在地上。','这具尸身就是桑青。','据说桑青死了，但柳白已经身亡。','桑青仍活着而柳白已经死亡。'])
    bad(()=>story(text,proof,s),text)
})
test('寿终、气血归零和离场身亡都依实际 ID 判定，重名或改称不改变生死',()=>{
  for(const change of [p=>p.寿元.年龄=100,p=>p.资源池.气血损失=999999,p=>p.npc信息.离场={状态:'身亡'}]){
    const s=structuredClone(save)
    change(s.人物.桑青)
    s.人物.桑青.npc信息.称呼='阿青'
    const p=turnFacts.plan(context(s,[beat('阿青身亡，柳白仍然活着。')]),[])
    assert.deepEqual(p.life.fallen,['a'])
    story('桑青的遗体已安放。',p,s)
    bad(()=>story('阿青还活着。',p,s))
    bad(()=>story('桑青并未身亡。',p,s))
    bad(()=>story('柳白的尸身被抬走。',p,s))
    const old=turnFacts.plan({...context(s,[]),initial:s},[])
    story('桑青已死。',old,s)
    bad(()=>story('桑青当场身亡。',old,s))
  }
})
test('本人取消后完整改选才授权；转述、假设、他人、待议、只换人名不能扣除',()=>{
  const pre='我原本想对桑青使用问心蛊，算了，'
  const last='改为只对柳白使用问心蛊。'
  const target=t=>declaredTarget(t,save,player)
  assert.equal(target(pre+last),'柳白')
  for(const text of [pre+'改为柳白。',pre+'改为请桑青对柳白使用问心蛊。',pre+'改为只对柳白使用问心蛊吗？',pre+'改为只对柳白使用问心蛊，取消。','如果'+pre+last,'听说'+pre+last,'桑青原本想对我使用问心蛊，算了，'+last,pre+'改为只对柳白和桑青使用问心蛊。'])
    assert.equal(target(text),undefined,text)
})
test('先前意向、询问所指旧事、同句再次动作和实际结契分开核验',()=>{
  const initial=structuredClone(save)
  grantRelic(initial,player,'gu')
  const s=structuredClone(initial)
  useGu(s,player,'b')
  const p=guClaims.plan({initial,save:s,player,summary:''},[{id:'b',by:player}])
  for(const text of ['云岫原欲对桑青动用问心蛊，改对柳白施蛊。','未对桑青动用问心蛊。','你不复对桑青施蛊。','你问柳白对被施蛊一事的看法。'])
    assert.doesNotThrow(()=>guClaims.story(p,{save:s,text}),text)
  for(const intent of ['原欲','原打算','原本想','本想','原先想']){
    assert.doesNotThrow(()=>guClaims.story(p,{save:s,text:'云岫'+intent+'对桑青施蛊，改对柳白施蛊。'}))
    bad(()=>guClaims.story(p,{save:s,text:'云岫'+intent+'对柳白施蛊，改对桑青施蛊。'}))
  }
  for(const text of ['云岫原欲对柳白施蛊，改对桑青施蛊。','未对柳白动用问心蛊。','你问柳白对被施蛊一事的看法，却又对桑青施蛊。'])
    bad(()=>guClaims.story(p,{save:s,text}),text)
})

test('相邻成品句绑定本次工序，计时证据贯穿交接、正文和记忆，不能只对总时钟',()=>{
  const s=structuredClone(save)
  const batch='炉火翻涌，锤声与炉火在谷间响过两个时辰，申时入酉时。得星纹刀两柄。'
  const good=batch.replace('两个时辰','一个时辰')
  const second='丹炉运转半个时辰。得碧玉丸六枚。'
  const check=(...texts)=>turnFacts.check(proof,{save:s,memory:{newEvents:texts.map(summary=>({summary}))}})
  bad(()=>turnFacts.plan(plan(batch,second),steps))
  bad(()=>turnFacts.story(proof,{save:s,prose:batch+'<panel id="1"/>'+second+'<panel id="2"/>'}))
  for(const text of [batch,batch.replace('响过','持续'),batch.replace('，申时入酉时','')]){
    bad(()=>check(second,text))
    bad(()=>turnFacts.check(proof,{save:s,memory:{updatedEvents:[{note:text}]}}))
  }
  check(second,good,'两道工序合计三个小时。')
  check('星纹刀入库。桑青的丹炉运转半个时辰。','星纹刀入库。上次炉火持续三天。')
  check('星纹刀入库。炉火未曾响过两个时辰。','“炉火响过三时辰。”他答道。')
  check('假如炉火持续一旬。得星纹刀。','星纹刀。炉火不超过三个时辰。')
  check('炉火持续两个时辰。','星纹刀入库。') // 不跨记忆借用产物
  check('星纹刀入库。炉火持续两个时辰。碧玉丸入库。') // 两边各有成品，缺唯一依据
  check('星纹刀入库。炉火持续半个时辰，酉时入酉时。碧玉丸入库。')
  bad(()=>check('星纹刀入库。炉火持续一个时辰，酉时入酉时。碧玉丸入库。'))
  bad(()=>check('星纹刀入库。炉火持续两个时辰，申时入戌时。'))
})
