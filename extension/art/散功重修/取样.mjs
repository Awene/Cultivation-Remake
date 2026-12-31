import {readFileSync,writeFileSync} from 'node:fs'
import {重修结算} from '../../../prototype/growth/retraining.mjs'
import {时空面板} from '../../../prototype/growth/scene.mjs'

const section=readFileSync(new URL('../../../doc/变量/正文面板与MVU取数索引.md',import.meta.url),'utf8').split('### 22　散功重修')[1].split('### 23　')[0]
const [breakdown,roots]=Array.from(section.matchAll(/```json\s*([\s\S]*?)```/g),m=>JSON.parse(m[1]))
function sample(first){
  const p={
    先天属性:{悟性:15,根骨:12,气感:12,机敏:10,神魂:10},属性:{悟性:20,根骨:15,气感:15,机敏:12,神魂:12},
    灵根:{品阶:'双灵根',五行:['金','火']},体质:{元阳:false},寿元:{年龄:300,寿命:305,年内已过秒:328},
    技艺:{战斗类:{},生产类:{}},修炼进度:{大境界:'元婴',小境界:'前期',修炼进度:68,丹毒:10,天谴:4},
    资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]},
    战斗配装:{装备栏:{}},持有:{物品:{},功法:[],装备:{}},运转功法:{}
  }
  const s={人物:{陆遥:p,陆怀山:structuredClone(p)},时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0},地点:{世界:'凡界',节点名:'落霞谷'},物品库:{},功法库:{}}
  const args={step:1,toName:'陆遥'}
  if(first){
    Object.assign(p.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
    p.属性={...p.先天属性}
    p.灵根={品阶:'无灵根',五行:['无']}
    p.寿元={年龄:19,寿命:100}
    args.fromName='陆怀山'
  }else{
    p.待分配=3
    p.突破记录={筑基:{五维点数:5,已分配:{悟性:2}}}
  }
  const out=重修结算(s,first?'replace_spiritual_root':'disperse_cultivation',args)
  return 时空面板(out.save,'1',out)
}
const old={id:'1',type:'retraining',data:{标题:'散功结算',变化:['散功已毕，重归炼气前期。','所余寿元不足十年。']}}
writeFileSync(new URL('样例.js',import.meta.url),'// 前两例取自取数索引，另两例由重修工具生成，末例模拟旧楼。\nwindow.RetrainSamples='+JSON.stringify({breakdown,roots,first:sample(true),short:sample(false),old},null,2)+'\n')
