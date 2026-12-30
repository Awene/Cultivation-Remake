import {writeFileSync} from 'node:fs'
import {生成人物} from '../../../prototype/character/generate.mjs'
import {生成体质} from '../../../prototype/character/physique.mjs'
import {取样} from '../../../prototype/crafting/names.mjs'
import {执行典籍} from '../../../prototype/growth/books.mjs'
import {时空面板} from '../../../prototype/growth/scene.mjs'
import {技艺表,技艺分组} from '../../../prototype/noncombat/check.mjs'

const who='沈青舟',npc='韩映雪',samples={}
const {人物,物品库,功法库}=生成人物({姓名:who,L:2,生平:[]},{随机:取样('研习')})
人物.运转功法={}
人物.战斗配装.装备栏={}
人物.寿元={年龄:20,寿命:180,年内已过秒:0}
const mentor=structuredClone(人物)
mentor.人物ID='b'
mentor.npc信息={}
const base={人物:{[who]:人物,[npc]:mentor},物品库,功法库,时间:{年:7320,月:1,日:1,时辰:'辰时',秒:0},地点:{世界:'凡界',节点名:'照水峰',具体地点:'习艺堂'}}
for(const skill of 技艺表){
  for(const key of ['self','learn','teach','tiny','stop']){
    const save=structuredClone(base)
    const args={step:1,skill,duration:{value:30,unit:'日'}}
    if(['learn','teach','stop'].includes(key)){
      args.mode=key==='teach'?'teach':'learn'
      args.npcName=npc
      args.duration.value=150
    }
    if(key==='tiny')args.duration={value:1,unit:'秒'}
    const student=save.人物[key==='teach'?npc:who],teacher=save.人物[key==='teach'?who:npc]
    student.技艺[技艺分组(skill)][skill]=0
    teacher.技艺[技艺分组(skill)][skill]=6500
    if(key==='self')student.体质=生成体质({品阶:'灵体',关键词:['研习效率']},取样(1))
    if(key==='stop')teacher.寿元={年龄:179,寿命:180,年内已过秒:355*86400}
    const out=执行典籍(save,who,'practice_skill',args,['b'])
    const x=out.研习,panel=时空面板(out.save,'1',out)
    // 按 slice-session 中 practice_skill 的公开回执排版。
    panel.type='learning'
    panel.data.标题=x.指导者?'师徒研习':'自主研习'
    const rows=panel.data.变化
    rows.push(x.学员+' · '+x.技艺+' '+x.原值+' → '+x.新值+'（+'+x.实得+'）')
    if(x.研习倍率>1)rows.push('研习效率 ×'+Number(x.研习倍率.toFixed(4)))
    if(x.指导者)rows.push('指导 · '+x.指导者+'，效率 ×'+Number(x.初始效率.toFixed(3))+' → ×'+Number(x.最终效率.toFixed(3)))
    for(const [name,changes] of Object.entries(out.各人变化))if(name!==who)
      for(const [k,v] of Object.entries(changes))rows.push(name+' · '+k+' '+v)
    ;(samples[skill]??={})[key]=panel
  }
}
writeFileSync(new URL('样例.js',import.meta.url),'// 由取样.mjs生成。\nwindow.TrainingSamples='+JSON.stringify(samples,null,2)+'\n')
