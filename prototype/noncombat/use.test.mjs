import test from 'node:test'
import assert from 'node:assert/strict'
import { 战外使用结算, 战外辅助功法 } from './use.mjs'
import { 非战斗结算 } from './tool.mjs'
import { 叙述约束 } from '../consumables/story.mjs'
import { 生成消耗品 } from '../consumables/generate.mjs'
import { 生成功法 } from '../arts/generate.mjs'
import { 战外读数, 推进时间, 同步推进时间, 记时 } from '../growth/clock.mjs'

const 随机=()=>.2
const 物=(词,形式='丹药')=>生成消耗品({L:2,Q:0,形式,关键词:[词]},{随机}).物品
const 术=词=>生成功法({L:2,Q:0,类型:'辅助',关键词:[词]},{随机}).功法
function 样例(){
  const 甲={
    人物ID:'A',寿元:{年龄:20,寿命:220},属性:{根骨:10,机敏:10,气感:10,神魂:10,悟性:10},
    技艺:{战斗类:{},生产类:{医术:0}},修炼进度:{大境界:'筑基',小境界:'前期',修炼进度:0,丹毒:25,天谴:0},
    资源池:{气血损失:150,灵气损失:170,常规状态:[],战斗状态:[]},
    持有:{装备:{},物品:{},功法:[]},战斗配装:{装备栏:{}}
  }
  return {时间:{年:1,月:1,日:1,时辰:'子时',秒:0},人物:{甲,乙:{...structuredClone(甲),人物ID:'B',npc信息:{}}},
    功法库:{},物品库:{}}
}
const 持有=(s,id,item,n=1)=>{s.物品库[id]=item;s.人物.甲.持有.物品[id]=n}
const 学会=(s,id,art)=>{s.功法库[id]=art;s.人物.甲.持有.功法.push(id)}
const 用=(s,args)=>战外使用结算(s,'甲',{step:1,...args},['B'])
const 等=(s,秒)=>推进时间(s,'甲',秒).save
const 池=s=>s.人物.甲.资源池
const 日=86400
const 施=(s,item)=>{持有(s,'试用',item);return 用(s,{itemId:'试用',targetName:'乙'})}
const 蛊=(a={})=>生成消耗品({L:2,Q:4,形式:'蛊虫',名称:'缄言蛊',叙述:'无法说出山门的方位。',持续:'永久',...a},{随机}).物品
const 医=(s,extra={})=>非战斗结算(s,'甲',{step:1,scene:'诊断伤势',targetName:'乙',...extra},['B'])
test('迟发与潜伏只改变发作时间，未发作可诊断、不可普通驱散，跨年整段与分段相同',()=>{
  for(const [key,t] of [['迟发',7200],['潜伏',日]]){
    const s=样例()
    s.时间={年:11,月:12,日:31,时辰:'亥时',秒:7150}
    持有(s,'清',物('解毒'))
    const x=生成消耗品({L:2,Q:0,形式:'毒物',关键词:['中毒',key]},{随机}).物品
    assert.equal(x.效果.施加状态.层数,物('中毒','毒物').效果.施加状态.层数)
    const hit=施(s,x).save, pool=a=>a.人物.乙.资源池
    assert.deepEqual(pool(hit).常规状态,[])
    assert.equal(pool(hit).潜伏[0].剩余秒数,t)
    assert.throws(()=>用(hit,{itemId:'清',targetName:'乙'}),/未扣费/)
    assert.match(医(hit).非战斗.摘要,/潜伏的中毒/)
    const b=等(hit,t-1)
    assert.equal(pool(b).气血损失,150)
    assert.deepEqual(pool(b).常规状态,[])
    const c=等(JSON.parse(JSON.stringify(b)),1)
    assert.equal(pool(c).潜伏,undefined)
    assert.equal(pool(c).常规状态[0].层数,7)
    assert.equal(pool(c).气血损失,150)
    assert.equal(pool(等(c,1)).气血损失,157)
    assert.deepEqual(等(hit,t+7),等(c,7))
    assert.equal(pool(等(hit,t+7)).气血损失,178)
    assert.equal(pool(等(用(c,{itemId:'清',targetName:'乙'}).save,60)).气血损失,150)
    assert.deepEqual(等(hit,t+7).人物.甲.技艺,hit.人物.甲.技艺)
  }
})
test('不同延时分开走，恰好发作时才和原有毒层合并',()=>{
  let s=样例()
  for(const key of ['迟发','潜伏']) s=施(s,生成消耗品({L:2,Q:0,形式:'蛊虫',关键词:[key]},{随机}).物品).save
  const x=等(s,7199)
  x.人物.乙.资源池.常规状态.push({名称:'中毒',层数:3})
  const pool=等(x,1).人物.乙.资源池
  assert.equal(pool.气血损失,153)
  assert.deepEqual(pool.常规状态.map(x=>x.层数),[9])
  assert.equal(pool.潜伏[0].剩余秒数,日-7200)
})
test('叙述蛊按品质加难，实际胜负决定唯一一次成长，永久门槛在扣物之前',()=>{
  for(const [Q,难度] of [0,1,2,3,5].entries()){
    const s=样例()
    const r=施(s,蛊({Q,持续:'一时辰'}))
    assert.equal(r.战外使用.判定.结果,难度===0?'成功':难度===5?'大失败':'失败')
    assert.equal(r.战外使用.剩余,0)
    assert.equal(r.save.人物.乙.资源池.常规状态.length,Number(!难度))
    assert.equal(r.save.人物.甲.技艺.生产类.医术,难度?0:10)
  }
  const s=样例()
  s.人物.甲.技艺.生产类.医术=4000
  assert.throws(()=>施(s,蛊({L:1})),/大境界/)
  assert.equal(s.人物.甲.持有.物品.试用,1)
  const r=施(s,蛊())
  assert.equal(r.战外使用.判定.结果,'成功')
  assert.equal(r.save.人物.乙.资源池.气血损失,150)
  const late=等(r.save,日*365*3)
  assert.deepEqual(叙述约束(late,['乙']),[{来源:'甲',目标:'乙',名称:'缄言蛊',叙述:'无法说出山门的方位。',持续:'永久',品质:'天'}])
  持有(late,'清',生成消耗品({L:2,Q:4,形式:'符箓',关键词:['强驱散']},{随机}).物品)
  assert.throws(()=>用(late,{itemId:'清',targetName:'乙'}),/未扣费/)
  const 解={scene:'救治',effectName:'缄言蛊'}
  const weak=structuredClone(late)
  weak.人物.甲.技艺.生产类.医术=0
  assert.equal(叙述约束(医(weak,解).save,['乙']).length,1)
  assert.deepEqual(叙述约束(医(late,解).save,['乙']),[])
  assert.throws(()=>医(late,{...解,difficulty:'简单'}),/定标/)
})
test('叙述效果可延时和自然到期，诊断失败不能提前得知内容，潜伏不进入规划',()=>{
  const s=样例()
  s.人物.甲.技艺.生产类.医术=4000
  const hit=施(s,蛊({关键词:['潜伏'],持续:'一时辰',L:4})).save
  assert.deepEqual(叙述约束(hit,['乙']),[])
  assert.doesNotMatch(JSON.stringify(医(hit).非战斗),/缄言|方位/)
  const a=等(hit,日+7199)
  assert.equal(叙述约束(a,['乙'])[0].持续,'1秒')
  assert.deepEqual(叙述约束(等(a,1),['乙']),[])
  assert.deepEqual(等(hit,日+7200),等(a,1))
  assert.deepEqual(等(hit,日+7200).人物.乙.资源池.常规状态,[])
})
test('叙述与延时拒绝自填强度、越权效果和无效组合',()=>{
  for(const a of [{Q:3},{持续:'任意'},{关键词:['中毒']},{叙述:'<panel id="1"/>'},{形式:'爆珠'},
    {关键词:['迟发','潜伏']},{关键词:['燃寿']},{关键词:['自身中毒']}]) assert.throws(()=>蛊(a))
  assert.throws(()=>生成消耗品({L:2,Q:2,关键词:['迟发','回血']}),/延时/)
  const x=蛊()
  x.效果.施加状态.层数=9
  assert.throws(()=>施(样例(),x),/叙述/)
  assert.throws(()=>医(样例(),{施用加难:-99}),/未知/)
})

test('自然恢复按实际时间结算，短段和长段一致，战斗记时不恢复，回满不累积',()=>{
  const s=样例(),before=structuredClone(s)
  assert.equal(战外读数(s,'甲')().气血上限,200)
  assert.deepEqual(推进时间(s,'甲',7200).变化,{气血:5,灵气:16})
  assert.deepEqual(推进时间(s,'甲',日).变化,{气血:66,灵气:170})
  const parts=[17,120,521,345,5088,11003,28091]
  const split=parts.reduce((x,n)=>JSON.parse(JSON.stringify(等(x,n))),s)
  assert.deepEqual(split,等(s,parts.reduce((a,b)=>a+b)))
  const full=等(s,3*日)
  assert.deepEqual(池(full),{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]})
  assert.deepEqual(池(等(full,12345)),池(full))
  assert.deepEqual(s,before)
  记时(s,'甲',7200)
  assert.deepEqual(池(s),池(before))
})
test('禁疗只阻止有效期间的回血，药效与自然恢复相加，同一秒先扣毒伤',()=>{
  const s=样例()
  池(s).常规状态=[{名称:'禁疗',层数:4320},{名称:'回春',层数:4324,效果:{每秒气血:'+2'}}]
  const a=等(s,4320)
  assert.equal(池(a).气血损失,150)
  assert.equal(池(a).灵气损失,160)
  const b=等(a,1296)
  assert.equal(池(b).气血损失,141)
  assert.deepEqual(b,等(s,5616))
  const x=等(样例(),1295)
  池(x).气血损失=199
  池(x).常规状态=[{名称:'中毒',层数:1},{名称:'回春',层数:3,效果:{每秒气血:'+20'}}]
  const r=推进时间(x,'甲',日)
  assert.equal(r.elapsedSeconds,1)
  assert.equal(r.reason,'气血耗尽')
  assert.equal(池(r.save).气血损失,200)
})
test('多人同步到最早寿尽，按个人上限计算，长时跳过不溢出',()=>{
  const s=样例(),p=s.人物.乙
  p.属性.根骨=20
  p.寿元={年龄:79,寿命:80,年内已过秒:365*日-7200}
  const r=同步推进时间(s,['甲','乙'],日)
  assert.equal(r.elapsedSeconds,7200)
  assert.equal(r.各人变化.乙.气血,8)
  assert.equal(r.各人变化.甲.气血,5)
  s.人物.甲.修炼进度.大境界='大乘'
  assert.equal(池(等(s,100*365*日)).气血损失,0)
})
test('禁疗前的零头保留，丹药回满后清零，同一秒毒伤优先于高境界自然回血',()=>{
  const s=等(样例(),1295)
  池(s).常规状态=[{名称:'禁疗',层数:日}]
  const x=等(s,日)
  assert.equal(池(x).气血损失,150)
  assert.equal(池(等(x,1)).气血损失,149)
  持有(x,'丹',物('回血'))
  池(x).气血损失=10
  const full=用(x,{itemId:'丹'}).save
  assert.equal(池(full).恢复余量,undefined)
  池(full).气血损失=10
  assert.equal(池(等(full,1)).气血损失,10)
  full.人物.甲.修炼进度.大境界='大乘'
  池(full).气血损失=战外读数(full,'甲')().气血上限-1
  池(full).常规状态=[{名称:'中毒',层数:1}]
  assert.equal(推进时间(full,'甲',日).reason,'气血耗尽')
})
test('实物扣一件，功法按实际费用，目标恢复修正生效，普通救治不额外练医术',()=>{
  const s=样例()
  持有(s,'丹',物('回血'),2)
  学会(s,'术',术('治疗'))
  assert.equal(战外辅助功法(s,'甲')[0].artId,'术')
  const a=用(s,{itemId:'丹'})
  assert.equal(a.elapsedSeconds,0)
  assert.equal(a.变化.气血,21)
  assert.equal(a.战外使用.剩余,1)
  assert.equal(s.人物.甲.持有.物品.丹,2)
  assert.equal(池(s).气血损失,150)
  const q=a.save.人物.乙
  q.资源池.常规状态.push({名称:'加持',类型:'强化',层数:9,效果:{本次恢复量:'+50%'}})
  const b=用(a.save,{artId:'术',targetName:'乙'})
  assert.equal(b.save.人物.乙.资源池.气血损失,105)
  assert.equal(b.变化.灵气,-b.战外使用.费用.灵气)
  assert.ok(b.变化.灵气<0)
  assert.equal(b.save.人物.甲.技艺.生产类.医术,0)
  assert.doesNotMatch(JSON.stringify(b.战外使用),/105|45|加持/)
  assert.deepEqual(池(b.save).常规状态,[])
})
test('驱散与解毒只动匹配的状态，不改丹毒；强化和回春在战外按秒结算',()=>{
  const s=样例()
  池(s).灵气损失=150
  持有(s,'药',物('解毒'))
  持有(s,'符',物('增伤','符箓'))
  学会(s,'诀',术('弱驱散'))
  池(s).常规状态=[{名称:'中毒',层数:35},{名称:'禁疗',层数:4},{名称:'被拘禁',层数:1}]
  const a=用(s,{itemId:'药'}).save
  assert.equal(池(a).常规状态[0].层数,35-s.物品库.药.效果.驱散.层数)
  assert.equal(池(a).常规状态[1].层数,4)
  assert.equal(a.人物.甲.修炼进度.丹毒,25)
  const b=用(a,{artId:'诀'}).save
  assert.equal(池(b).常规状态[1].层数,3)
  assert.equal(池(b).常规状态[2].层数,1)
  const c=用(b,{itemId:'符'}).save
  assert.equal(池(c).常规状态.at(-1).类型,'强化')
  assert.ok(!池(等(c,1)).常规状态.some(x=>x.类型==='强化'))
  const x=样例()
  x.状态库={回春:{类别:'常规状态',层数:3,效果:{每秒气血:'+4'}}}
  x.人物.甲.持有.物品.旧丹={类型:'丹药',数量:1,效果:{恢复气血:'10',附加状态:'回春'}}
  const y=用(x,{itemId:'旧丹'}).save
  assert.equal(池(等(y,3)).气血损失,128)
})
test('下毒自动结算一次医术对察觉，成败均耗物，失败不施毒',()=>{
  const s=样例()
  持有(s,'散',物('中毒','毒物'))
  const args={itemId:'散',targetName:'乙'}
  const a=用(s,args)
  assert.equal(a.战外使用.判定.结果,'成功')
  assert.equal(a.save.人物.乙.资源池.常规状态[0].层数,s.物品库.散.效果.施加状态.层数)
  assert.equal(a.save.人物.甲.技艺.生产类.医术,10)
  s.人物.乙.属性.神魂=20
  const b=用(s,args)
  assert.equal(b.战外使用.判定.结果,'失败')
  assert.deepEqual(b.save.人物.乙.资源池.常规状态,[])
  assert.deepEqual(b.save.人物.甲.持有.物品,{})
  assert.equal(b.save.人物.甲.技艺.生产类.医术,0)
})
test('NPC 中毒按世界时间耗层，分段读档、解毒和多人行动均不重扣',()=>{
  const s=样例()
  持有(s,'散',物('中毒','毒物'))
  持有(s,'丹',物('解毒'))
  const a=用(s,{itemId:'散',targetName:'乙'}).save
  const npc=x=>x.人物.乙.资源池
  assert.equal(npc(a).常规状态[0].层数,7)
  const b=等(a,2)
  assert.equal(npc(b).气血损失,150+7+6)
  assert.equal(npc(b).常规状态[0].层数,5)
  const joint=同步推进时间(a,['甲','乙'],2)
  assert.equal(joint.各人变化.乙.气血,-13)
  assert.deepEqual(npc(joint.save).常规状态,npc(b).常规状态)
  const full=等(a,60)
  assert.equal(npc(full).气血损失,178)
  assert.deepEqual(npc(full).常规状态,[])
  assert.deepEqual(full,等(JSON.parse(JSON.stringify(b)),58))
  assert.deepEqual(full.人物.乙.寿元,{...a.人物.乙.寿元,年内已过秒:60})
  const cured=用(b,{itemId:'丹',targetName:'乙'}).save
  assert.equal(npc(等(cured,58)).气血损失,163)
  assert.equal(npc(a).气血损失,150)
  // 已有个人离场记录时，不能再以旁观者身份重复结算毒伤。
  const away=structuredClone(a)
  away.人物.乙.npc信息.离场={状态:'离场',结算至:{...away.时间}}
  const gone=等(等(away,2),58)
  assert.equal(npc(gone).气血损失,178)
  assert.deepEqual(npc(gone).常规状态,[])
  assert.deepEqual(gone.人物.乙.npc信息.离场.结算至,gone.时间)
})
test('旁人仅走实际秒数，致死停止本人的恢复，不中断他人或泄露私有变化',()=>{
  const s=样例(),p=s.人物.乙.资源池
  p.常规状态=[{名称:'中毒',层数:7},{名称:'被拘禁',层数:1}]
  池(s).气血损失=199
  池(s).常规状态=[{名称:'中毒',层数:1}]
  const cut=推进时间(s,'甲',60)
  assert.equal(cut.elapsedSeconds,1)
  assert.equal(cut.save.人物.乙.资源池.气血损失,157)
  池(s).常规状态=[]
  p.气血损失=193
  p.常规状态.push({名称:'回春',层数:10,效果:{每秒气血:'+80'}})
  const out=同步推进时间(s,['甲'],60)
  assert.equal(out.elapsedSeconds,60)
  assert.equal(out.reason,undefined)
  assert.deepEqual(Object.keys(out.各人变化),['甲'])
  const dead=out.save.人物.乙
  assert.equal(dead.资源池.气血损失,200)
  assert.equal(dead.资源池.常规状态[1].层数,1)
  assert.deepEqual(等(out.save,日).人物.乙,dead)
})
test('战斗记时只补算未参战 NPC 的状态，终局清掉战况后仍按原参战名单排除',()=>{
  const s=样例()
  s.人物.乙.资源池.常规状态=[{名称:'中毒',层数:7}]
  s.人物.丙={...structuredClone(s.人物.乙),人物ID:'C'}
  const 参战={甲:{},乙:{}}
  s.战况={参战}
  记时(s,'甲',1)
  delete s.战况
  记时(s,'甲',0,参战)
  记时(s,'甲',1,参战)
  assert.equal(s.时间.秒,2)
  assert.equal(s.人物.乙.资源池.气血损失,150)
  assert.equal(s.人物.丙.资源池.气血损失,163)
  assert.equal(s.人物.丙.资源池.常规状态[0].层数,5)
  记时(s,'甲',1,{甲:{},乙:{离场:'逃离'}})
  assert.equal(s.人物.乙.资源池.气血损失,157)
})
test('带副作用的药、混合辅助、反噬和燃寿按现有定义结算，不能白拿战斗增益',()=>{
  const s=样例()
  持有(s,'毒丹',生成消耗品({L:2,Q:2,形式:'丹药',关键词:['回血','自身中毒']},{随机}).物品)
  const a=用(s,{itemId:'毒丹'})
  assert.equal(池(a.save).常规状态[0].层数,s.物品库.毒丹.副作用.层数)
  assert.equal(推进时间(a.save,'甲',1).变化.气血,-5)
  const 学=(id,k,Q=0)=>学会(s,id,生成功法({L:2,Q,类型:'辅助',关键词:['治疗',k]},{随机}).功法)
  学('混合','护盾',3)
  学('反噬','负面')
  学('换血','消耗气血')
  学('续命','燃寿')
  const b=用(s,{artId:'混合'})
  assert.equal(b.变化.气血,37)
  assert.deepEqual(池(b.save).战斗状态,[])
  assert.match(b.战外使用.明细.join(''),/已略过/)
  const c=用(s,{artId:'反噬'})
  assert.equal(池(c.save).常规状态[0].显示名,'反噬易伤')
  assert.deepEqual(池(等(c.save,1)).常规状态,[])
  assert.equal(用(s,{artId:'换血'}).变化.气血,10)
  assert.equal(用(s,{artId:'续命'}).save.人物.甲.寿元.寿命,218)
  s.人物.甲.寿元.寿命=22
  assert.throws(()=>用(s,{artId:'续命'}),/余寿不足/)
  学会(s,'回灵',术('恢复灵气'))
  池(s).灵气损失=0
  assert.throws(()=>用(s,{artId:'回灵'}),/无可恢复/)
})
test('拒绝伪造、越阶、战斗专用、无效治疗与不在场，失败不改变原档',()=>{
  const s=样例()
  持有(s,'药',物('回血'))
  持有(s,'攻击',物('伤害','符箓'))
  持有(s,'修为',物('修为丹'))
  学会(s,'法',术('治疗'))
  const before=structuredClone(s)
  for(const args of [{},{itemId:'攻击'},{itemId:'修为'},{itemId:'无'},{artId:'无'},
    {artId:'法',itemId:'药'},{itemId:'药',amount:5},{itemId:'药',targetName:'丙'}]) assert.throws(()=>用(s,args))
  assert.throws(()=>战外使用结算(s,'甲',{step:1,itemId:'药',targetName:'乙'}),/在场/)
  assert.throws(()=>用({...s,战况:{}},{itemId:'药'}),/战斗中/)
  assert.deepEqual(s,before)
  池(s).灵气损失=200
  assert.throws(()=>用(s,{artId:'法'}),/不足/)
  s.功法库.法.大境界='金丹'
  assert.throws(()=>用(s,{artId:'法'}),/越阶/)
  池(s).气血损失=0
  assert.throws(()=>用(s,{itemId:'药'}),/无可恢复/)
  池(s).气血损失=70
  池(s).常规状态=[{名称:'禁疗',层数:1}]
  assert.throws(()=>用(s,{itemId:'药'}),/禁疗/)
  池(s).气血损失=200
  assert.throws(()=>用(s,{itemId:'药'}),/死亡/)
  assert.equal(s.人物.甲.持有.物品.药,1)
})
