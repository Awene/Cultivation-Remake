import {writeFileSync} from 'node:fs'
import {非战斗结算} from '../../../prototype/noncombat/tool.mjs'
import {生成装备} from '../../../prototype/equipment/generate.mjs'
import {生成功法} from '../../../prototype/arts/generate.mjs'

const 随机=()=>.2
const p={
  人物ID:'A',寿元:{年龄:20,寿命:220},属性:{根骨:10,机敏:10,气感:10,神魂:10,悟性:26},
  技艺:{战斗类:{阵法:0},生产类:{驯兽:10000,医术:10000}},修炼进度:{大境界:'筑基',小境界:'前期'},
  资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]},
  持有:{功法:['经'],装备:{佩:{物品ID:'佩',完整度:100}},物品:{}},
  运转功法:{心法:'经'},战斗配装:{装备栏:{饰品一:'佩'}}
}
const npc={...structuredClone(p),人物ID:'B',npc信息:{},战斗配装:{装备栏:{}},运转功法:{}}
const s={人物:{沈青舟:p,韩映雪:npc},时间:{年:7217,月:12,日:6,时辰:'酉时',秒:0},
  功法库:{经:生成功法({L:2,Q:0,名称:'辨枢经',类型:'心法',关键词:['破解阵法判定']},{随机}).功法},
  物品库:{佩:生成装备({L:2,Q:0,名称:'分阵佩',位置:'饰品',子类:'佩饰',关键词:['破解阵法判定']},{随机}).装备},
  地点:{节点:'雪谷'},野生灵兽:{青霜狼:{...structuredClone(p),所在地点:'雪谷',数量:1,品质:'玄'}}
}
const samples={}
function take(id,scene,args){
  const {摘要,明细}=非战斗结算(s,'沈青舟',{step:1,scene,...args},['B']).非战斗
  samples[id]={时间:'修仙历7217年12月6日酉时',地点:'辰州 · 天玄剑宗 · 剑麓外山雪谷',标题:'非战斗判定',变化:[摘要,...明细]}
}
take('array','破解阵法',{realm:'筑基',stage:'前期',difficulty:'困难'})
take('miss','闪避机关',{realm:'筑基',stage:'前期',difficulty:'极难'})
take('fall','抵抗威压',{realm:'元婴',stage:'前期',difficulty:'困难'})
take('duel','隐匿',{actorName:'韩映雪',targetName:'沈青舟'})
const poison={名称:'叙述',显示名:'归潮蛊',物品层级:2,品质:'天'}
npc.资源池.潜伏=[{状态:poison}]
take('diagnose','诊断伤势',{targetName:'韩映雪'})
npc.资源池.潜伏=[]
npc.资源池.常规状态=[poison]
take('heal','救治',{targetName:'韩映雪',effectName:'归潮蛊'})
take('tame','驯服妖兽',{targetName:'青霜狼'})
samples.old={标题:'非战斗判定',变化:['沈青舟辨出了残卷上的古篆。','字迹漫漶，仅余三行。']}
writeFileSync(new URL('样例.js',import.meta.url),'// 由取样.mjs生成，末例模拟旧楼。\nwindow.checkSamples='+JSON.stringify(samples,null,2)+'\n')
