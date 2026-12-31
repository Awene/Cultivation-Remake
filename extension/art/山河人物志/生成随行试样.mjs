// 只导出独立试阅的显示字段。413、414 与人物卷开局器样本一致；另两只仅供 demo 试排。
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {generate} from '../../../extension/cultivation-remake/ui/opening/loadout.mjs'
import {companionData} from './随行读数.mjs'
const specs=[
  ['灵兽','黄','金丹',413],
  ['灵兽','地','元婴',621,'赤火灵狐','炼丹'],
  ['灵兽','天','元婴',622,'白泽鹿','医术'],
  ['傀儡','玄','金丹',414]
]
export function companion([kind,quality,realm,seed,prototypeName='',craft=''],print){
  const sample=generate({kind,quality,realm,prototypeName,craft},seed,4)
  // 试阅用生成种子区分个体。四景中的画位只供主动试画，不按原型自动套用。
  return {id:'su:'+kind+':'+seed,画位:print,...companionData(kind,sample)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const list=specs.map(companion)
  writeFileSync(new URL('./随行试样.js',import.meta.url),'// 由生成随行试样.mjs 生成。\nconst escortCatalog='+JSON.stringify(list,null,2)+'\n')
}
