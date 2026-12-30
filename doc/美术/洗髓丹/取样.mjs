import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {生成消耗品,登记消耗品} from '../../../extension/cultivation-remake/lib/consumables/generate.mjs'
import {服药结算} from '../../../extension/cultivation-remake/lib/growth/medicine.mjs'
import {时空面板} from '../../../extension/cultivation-remake/lib/growth/scene.mjs'
const samples={}
function take(key,dim,L,Q,initial,count){
  const save={时间:{年:7217,月:12,日:6,时辰:'戌时',秒:0},地点:{世界:'凡界',节点名:'天玄剑宗',具体地点:'剑麓外山雪谷'},物品库:{},人物:{}}
  const pill=生成消耗品({L,Q,形式:'丹药',关键词:[dim+'洗髓丹']},{随机:()=>.22})
  登记消耗品(save.物品库,'丹',pill)
  const {名称,大境界,品质,五行,五行精华,类型,形式}=save.物品库.丹
  save.人物.沈青舟={属性:{根骨:10,气感:10,悟性:10,神魂:10,机敏:10,[dim]:initial},
    修炼进度:{大境界,小境界:'前期',修炼进度:1,丹毒:0,天谴:0},寿元:{年龄:30,寿命:200},
    持有:{装备:{},物品:{丹:count}},资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}}
  const args={step:1,pillId:'丹'},out=服药结算(save,'沈青舟',args)
  assert.equal(out.服药.剩余,count-1)
  if(count>1)assert.throws(()=>服药结算(out.save,'沈青舟',args),/本境已洗髓/)
  save.人物.沈青舟.属性[dim]=out.服药.洗髓.上限
  assert.throws(()=>服药结算(save,'沈青舟',args),/已达本境洗髓上限/)
  samples[key]={panel:时空面板(out.save,'1',out),pill:{名称,大境界,品质,五行,五行精华,类型,形式}}
}
take('bone','根骨',4,2,17,5)
take('mind','悟性',4,3,11,3)
take('breath','气感',2,1,12,2)
take('speed','机敏',3,2,10,1)
take('soul','神魂',5,4,12,2)
samples.old={panel:{type:'medicine',data:{标题:'服用洗髓丹',变化:['服下洗髓丹一枚，根骨有所增益。']}}}
writeFileSync(new URL('样例.js',import.meta.url),'// 取样.mjs 生成，旧楼为模拟缺项。\nwindow.MarrowSamples='+JSON.stringify(samples,null,2)+'\n')
