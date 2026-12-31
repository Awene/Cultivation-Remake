import {writeFileSync} from 'node:fs'
import {变更体质} from '../../../extension/cultivation-remake/src/physique-action.mjs'
import {体质说明} from '../../../extension/cultivation-remake/lib/character/physique.mjs'
const samples={}
function take(key,name,old,level,品阶,名称,关键词){
  const player='沈青舟',npc=name!==player
  const person={人物ID:'A',体质:old,修炼进度:{大境界:level},...(npc&&{npc信息:{}})}
  const args={step:1,体质:{品阶,关键词,...(名称&&{名称})},...(npc&&{npcName:name})}
  const {体质变更:x}=变更体质({人物:{[name]:person}},player,args,{
    present:['A'],dead:()=>false,seed:key,registry:{entries:new Map()}
  })
  samples[key]={id:'1',type:'physique',data:{标题:'体质变更',时间:'修仙历7217年12月6日申时',地点:'凡界 · 辰州 · 剑麓外山雪谷',
    变化:[x.人物+' · '+x.原体质.名称+' → '+体质说明(x.新体质)]}}
}
const plain={名称:'凡骨',品阶:'凡体'}
take('jade','韩映雪',{名称:'先天剑体',品阶:'灵体'},'元婴','道体','玉髓道体',['修炼速度','遁速'])
take('spirit','沈青舟',plain,'炼气','灵体','听风灵体',['遁速'])
take('immortal','沈青舟',{名称:'听风灵体',品阶:'灵体'},'化神','仙体','太清无垢仙体',['减伤','命中','修炼速度'])
take('mortal','韩映雪',{名称:'玉髓道体',品阶:'道体'},'筑基','凡体',null,[])
take('long','陆怀山',{名称:'北斗七曜玄光不灭身',品阶:'道体'},'金丹','仙体','九天玄霄太上紫府长生琉璃身',['双修分配比例','双修速度','增伤'])
samples.old={type:'physique',data:{标题:'体质变更',变化:['旧疾尽去，筋骨已异于往日。']}}
writeFileSync(new URL('样例.js',import.meta.url),'// 取样.mjs 生成，末例模拟旧楼。\nwindow.PhysiqueSamples='+JSON.stringify(samples,null,2)+'\n')
