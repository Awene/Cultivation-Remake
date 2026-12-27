import test from 'node:test'
import assert from 'node:assert/strict'
import example from '../combat/example.json' with {type:'json'}
import {连续战斗,结算战斗} from '../combat/session.mjs'
import {加时,计算时长,记时,推进时间} from './clock.mjs'
import {打坐结算,切换场景} from './scene.mjs'
import {打坐试算,每年秒数} from './cultivation.mjs'
import {loadDefaultWorldSystem} from '../world/index.mjs'

const world=loadDefaultWorldSystem()
const oneMonth={duration:{unit:'月',value:1}}
const travel={mode:'travel',method:'御空',nodeId:'loc_fj_04_017'}
const time={年:7213,月:3,日:15,时辰:'辰时',秒:0}
function sample() {
  const {人物,功法库}=structuredClone(example.战况)
  const p=人物.沈砚
  p.修炼进度={大境界:'元婴',小境界:'前期',修炼进度:10,天谴:0,丹毒:10}
  p.灵根={品阶:'单灵根',五行:['水']}
  return {人物,功法库,时间:{...time},地点:world.tools.validateLocationUpdate({nodeId:'loc_fj_04_001'}).value}
}

test('修仙历跨年、短月、等待到次日卯时和无效时长',()=>{
  assert.deepEqual(加时({年:7213,月:12,日:31,时辰:'亥时',秒:7199},1),{年:7214,月:1,日:1,时辰:'子时',秒:0})
  assert.equal(计算时长({...time,月:1,日:31},oneMonth),28*86400)
  assert.equal(计算时长(time,{until:{dayOffset:1,时辰:'卯时'}}),86400-7200)
  for (const n of [0,-1,0.5,Number.MAX_SAFE_INTEGER]) assert.throws(()=>计算时长(time,{duration:{unit:'秒',value:n}}))
  assert.throws(()=>计算时长(time,{until:{dayOffset:0,时辰:'卯时'}}))
  assert.throws(()=>加时({...time,月:2,日:29},1))
  assert.throws(()=>计算时长(time,{duration:{value:1,unit:'月',修为:99}}))
})

test('拒绝异常寿元和状态，修复后从原时刻重试',()=>{
  const s=sample(),p=s.人物.沈砚
  p.寿元.年内已过秒=每年秒数
  assert.throws(()=>推进时间(s,'沈砚',30),/寿元/)
  p.寿元.年内已过秒=0
  p.资源池.常规状态=[{名称:'回春',层数:0}]
  assert.throws(()=>推进时间(s,'沈砚',30),/层数/)
  p.资源池.常规状态=[]
  assert.deepEqual(推进时间(s,'沈砚',30).save.时间,{...time,秒:30})
})

test('等待与打坐同样过一个月，仅打坐增加修为及排毒，不改原档和其他人物',()=>{
  const s=sample(), old=structuredClone(s)
  const wait=切换场景(s,'沈砚',{mode:'wait',...oneMonth})
  const sit=打坐结算(s,'沈砚',oneMonth)
  assert.deepEqual(s,old)
  assert.deepEqual(sit.save.时间,wait.save.时间)
  assert.equal(sit.elapsedSeconds,31*86400)
  assert.deepEqual(wait.save.人物.沈砚.修炼进度,s.人物.沈砚.修炼进度)
  assert.deepEqual(sit.save.人物.沈砚.修炼进度,打坐试算(s,{人物:'沈砚',时长秒:31*86400}).修炼进度)
  assert.ok(sit.变化.修为>0 && sit.变化.丹毒<0)
  assert.deepEqual(sit.save.人物.顾青,s.人物.顾青)
  const years=打坐结算(s,'沈砚',{duration:{value:30,unit:'年'}},{灵气浓度:1e6})
  assert.equal(years.save.人物.沈砚.寿元.年龄,s.人物.沈砚.寿元.年龄+30)
  assert.equal(years.save.人物.沈砚.修炼进度.大境界,'元婴')
})

test('常规修速增益到期分段，寿尽时只结算走过的时间',()=>{
  const s=sample(),p=s.人物.沈砚
  p.资源池.常规状态=[{名称:'强化',类型:'强化',层数:2,效果:{修炼速度:'+100%'}}]
  p.寿元.寿命=p.寿元.年龄+1
  p.寿元.年内已过秒=每年秒数-7
  const a=打坐结算(s,'沈砚',oneMonth)
  assert.equal(a.elapsedSeconds,7)
  assert.equal(a.reason,'寿尽')
  const b=打坐结算(s,'沈砚',{duration:{unit:'秒',value:2}})
  const c=打坐结算(b.save,'沈砚',{duration:{unit:'秒',value:5}})
  assert.deepEqual(a.save,c.save)
  assert.throws(()=>推进时间(a.save,'沈砚',1),/寿尽/)
})

test('回春十秒，战斗三秒后零秒停战，存读档再等七秒，总共只恢复两百',()=>{
  const s=sample()
  s.人物.沈砚.资源池.气血损失=240
  s.人物.沈砚.资源池.常规状态=[{名称:'回春',层数:10,来源:'药',效果:{每秒气血:'+20'}}]
  const {人物,功法库,...开战}=structuredClone(example.战况)
  const r=连续战斗(s,{},{开战,轮数:3,自动战斗:false})
  记时(r.存档,'沈砚',r.耗时秒)
  assert.throws(()=>推进时间(r.存档,'沈砚',7),/战斗中/)
  const stop=结算战斗(r.存档,{},{战斗事件:{类型:'停战',同意阵营:['青岚','赤霄']}})
  assert.equal(stop.耗时秒,0)
  const end=推进时间(JSON.parse(JSON.stringify(stop.存档)),'沈砚',7)
  assert.equal(end.变化.气血,140)
  assert.equal(end.save.人物.沈砚.资源池.气血损失,40)
  assert.equal(end.save.时间.秒,10)
  assert.deepEqual(end.变化.状态结束,['回春'])
})

test('真实图谱里程与时刻、隐藏点、不可飞行、非法参数和同节点换景',()=>{
  const s=sample()
  const r=切换场景(s,'沈砚',travel,{world})
  assert.equal(r.elapsedSeconds,122053)
  assert.deepEqual(r.save.时间,{...time,日:16,时辰:'申时',秒:6853})
  assert.equal(r.save.地点.节点名,'剑麓迎仙镇')
  assert.ok(切换场景(s,'沈砚',{...travel,method:'陆海通行'},{world}).elapsedSeconds>122053)
  const local={mode:'local',specificPlace:'迎客堂',duration:{unit:'刻',value:1}}
  const move=切换场景(s,'沈砚',local,{world})
  assert.equal(move.save.地点.节点,s.地点.节点)
  assert.equal(move.elapsedSeconds,900)
  assert.throws(()=>切换场景(s,'沈砚',{...local,specificPlace:'剑麓迎仙镇'},{world}),/跨节点/)
  assert.throws(()=>切换场景(s,'沈砚',{...travel,...oneMonth},{world}),/参数/)
  assert.throws(()=>切换场景(s,'沈砚',travel,{world,overrides:{nodes:{[travel.nodeId]:{hidden:true}}}}),/未发现/)
  s.人物.沈砚.修炼进度.大境界='炼气'
  assert.throws(()=>切换场景(s,'沈砚',travel,{world}),/御空/)
})

test('途中同秒先中毒致死，回春不复活，不写目标节点',()=>{
  const s=sample(),p=s.人物.沈砚
  p.资源池.常规状态=[{名称:'中毒',层数:1000000},{名称:'回春',层数:5,效果:{每秒气血:'+20'}}]
  const r=切换场景(s,'沈砚',travel,{world})
  assert.equal(r.elapsedSeconds,1)
  assert.equal(r.arrived,false)
  assert.equal(r.reason,'气血耗尽')
  assert.equal(r.save.地点.节点,s.地点.节点)
  assert.equal(r.save.在途.已走秒,1)
})
