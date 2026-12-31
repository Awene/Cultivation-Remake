import {readFileSync,writeFileSync} from 'node:fs'
import {生成消耗品,登记消耗品} from '../../../extension/cultivation-remake/lib/consumables/generate.mjs'
import {服药结算} from '../../../extension/cultivation-remake/lib/growth/medicine.mjs'
import {突破结算} from '../../../extension/cultivation-remake/lib/growth/breakthrough.mjs'
import {打坐结算} from '../../../extension/cultivation-remake/lib/growth/practice.mjs'
import {双修结算} from '../../../extension/cultivation-remake/lib/growth/dual.mjs'
import {时空面板} from '../../../extension/cultivation-remake/lib/growth/scene.mjs'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
const who='沈青舟',npc='韩映雪',samples={}
function person(){
  return {寿元:{年龄:20,寿命:110},灵根:{品阶:'四灵根',五行:['金','木','水','火']},
    属性:{根骨:10,气感:10,悟性:10,神魂:10,机敏:10},技艺:{战斗类:{}},体质:{元阴:null,元阳:null},
    修炼进度:{大境界:'炼气',小境界:'前期',修炼进度:0,丹毒:0,天谴:0},
    持有:{装备:{},物品:{},功法:['经']},运转功法:{心法:'经'},战斗配装:{装备栏:{}},
    资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}}
}
function fixture(){
  return {时间:{年:7217,月:12,日:6,时辰:'酉时',秒:0},地点:{世界:'凡界',节点名:'天玄剑宗'},物品库:{},
    功法库:{经:{类型:'心法',名称:'归真经',描述:'吐纳。',五行:'混沌',大境界:'炼气',品质:'凡',基础数值:{修炼速度:1}}},
    人物:{[who]:person(),[npc]:person()}}
}
function take(id,out,fields){
  samples[id]={receipt:时空面板(out.save,'1',out).data,...fields}
}
for(const [id,天谴,丹毒,quantity] of [['karma',36,12,3],['clear',3,5,5],['room',20,98.5,5]]){
  const save=fixture(),p=save.人物[who]
  Object.assign(p.修炼进度,{天谴,丹毒,修炼进度:25})
  登记消耗品(save.物品库,'丹',生成消耗品({L:1,Q:2,形式:'丹药',关键词:['降谴丹']},{随机:()=>.22}))
  p.持有.物品.丹=5
  const out=服药结算(save,who,{step:1,pillId:'丹',quantity})
  const {名称,类型,形式,五行精华,大境界,品质}=save.物品库.丹
  take(id,out,{before:{天谴,丹毒},item:{名称,类型,形式,五行精华,大境界,品质}})
}
function write(){
  writeFileSync(new URL('补充样例.js',import.meta.url),'// 补充取样.mjs 从独立存档生成。\nconst specialReceipts='+JSON.stringify(samples,null,2)+'\n')
}
for(const [id,品阶,五行] of [['init','四灵根',['金','木','水','火']],['pair','双灵根',['水','木']],['pure','单灵根',['金']]]){
  const s=fixture(),p=s.人物[who]
  Object.assign(p.修炼进度,{大境界:'凡人',小境界:'凡人'})
  p.寿元.寿命=100
  p.灵根={品阶,五行}
  p.持有.功法=[]
  p.运转功法={}
  const out=突破结算(s,who,{step:1})
  take(id,out,{elements:五行})
}
for(const [id,丹毒,mode,value] of [['detox',25,'detox',1],['clean',1,'detox',2],['trainClean',2,'untilDetox',3]]){
  const s=fixture(),p=s.人物[who]
  Object.assign(p.修炼进度,{丹毒,修炼进度:25})
  const out=打坐结算(s,who,{step:1,mode,duration:{value,unit:'年'}})
  take(id,out,{before:{丹毒},initial:25})
}
for(const [id,value] of [['long',1],['split',30],['chainDual',70],['endDual',2]]){
  const s=fixture()
  if(id==='split')s.人物[who].修炼进度.丹毒=80
  if(id==='endDual')s.人物[npc].寿元.年龄=109
  const out=双修结算(s,who,{step:1,npcName:npc,mode:'long',duration:{value,unit:'年'}})
  take(id,out,{start:out.双修.双方.map(x=>({realm:'炼气前期',progress:s.人物[x.人物].修炼进度.修炼进度}))})
}
const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const previousStat=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave
const p=previousStat.人物[npc]
previousStat.presentNpcIds=[p.人物ID]
Object.assign(p.修炼进度,{大境界:'元婴',小境界:'后期',修炼进度:100,丹毒:0,天谴:0})
p.属性.悟性=25
p.灵根.品阶='单灵根'
p.技艺.战斗类.炼体=100000000
previousStat.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
p.持有.物品.aid=1
const session=createPlanDTurnSession(data,{previousStat})
const run=session.execPlannerTool('attempt_breakthrough',{step:1,npcName:npc,assistPillId:'aid'})
if(!run.accepted)throw Error(run.error)
const b=run.result.突破
const {人物,原境界,目标境界,当前境界,强度,难度,用药,结算阶段:奖励,质量阶段:q}=b
samples.npc={receipt:session.exportRecoveryDraft().panelsById[run.panelId].data,
  major:{人物,原境界,目标境界,当前境界,强度,难度,用药:用药.map(({类型,名称,剩余})=>({类型,名称,剩余})),
    奖励,品质:q.品质,三考:q.记录.map(({名称,技艺,通过,奖励})=>({名称,技艺,通过,奖励})),
    补充:{考核:q.记录.map(x=>[x.熟练度,x.难度])}}}
write()
