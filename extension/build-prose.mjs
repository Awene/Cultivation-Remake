// 从已定稿的独立试阅提取纯绘制组件、样式和静态画框。保留 file: 试阅的原始用法。
// node extension/build-prose.mjs [--check]，不打包样例、操作台、URL 状态或模拟存档。
import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('./art/'+path,import.meta.url),'utf8')
  .replace(/\r\n/g,'\n').replace(/[ \t]+$/gm,'').trim()
const target=new URL('./cultivation-remake/ui/prose/library.mjs',import.meta.url)
const parts=['// 由 extension/build-prose.mjs 从 extension/art 生成。改动组件后重新提取。', "import {art as drawingURL} from './media.mjs'"]
function take(source,pattern){
  const part=source.match(pattern)?.[0]
  if(!part)throw Error('试阅结构已变，请核对 '+pattern)
  return part
}
function literal(key,s){
  if(s.includes(String.fromCharCode(96))||s.includes('$'+'{'))throw Error('模板含插值 '+key)
  const quote=String.fromCharCode(96)
  parts.push('export const '+key+'=String.raw'+quote+s+quote)
}
const views={
  Check:'非战斗判定/判词', Field:'战外使用/短笺', Retrain:'散功重修/重修',
  Physique:'体质变更/玉莲', Study:'典籍参悟/开卷', Training:'研习技艺/研习', Scribe:'抄录拓印/书签',
  Repair:'快捷维修/修缮', Marrow:'洗髓丹/洗髓'
}
const drawings={'换根':'root','散功':'retrain','金脉玉莲':'lotus','开卷':'book'}
for(const [name,path] of Object.entries(views)){
  const before='window.'+name+'UI='
  const source=read(path+'.js')
  if(!source.includes(before))throw Error(path)
  parts.push(source.replace(before,'export const '+name+'UI=')
    .replace(/'画稿\/([^']+)\.png'/g,(_,k)=>{
      if(!drawings[k])throw Error(k)
      return "drawingURL('"+drawings[k]+"')"
    }))
}
const cssMedia={'云山':'cloud','卷末图笺':'atlas','闻录小景':'news','鹤信':'crane','云纹契卷':'contract'}
for(const [name,path] of Object.entries({...views,Transform:'灵兽化形/化形',Progress:'共用/修为变化',
    Banner:'楼首时地/时地',Quest:'历练委托/契书',Spirit:'器灵/器灵',Pack:'共用/行囊回执',Bill:'资产变动/交割',Changes:'物品变动/变动',
    Treasure:'../../extension/cultivation-remake/ui/opening/treasures',Goods:'共用/物品图鉴',
    Result:'修为变化/试阅',Ending:'楼末落点/落点',News:'坊间传闻/闻录',Book:'楼末合卷/合卷'})){
  // 样式在各面板的独立 ShadowRoot 内按需加载，以面板实际宽度适配窄栏。
  const css=read(path+'.css').replaceAll(':root','.paper').replace(/@media\s*\(max-width:/g,'@container (max-width:')
    .replace(/url\("([^"]+)\.(?:webp|png)"\)/g,(_,p)=>{
      const key=cssMedia[p.split('/').pop()]
      if(!key)throw Error(p)
      return 'var(--art-'+key+')'
    })
  literal(name+'CSS',css)
}
const figure=read('灵兽化形/index.html')
const form=read('灵兽化形/试阅.js')
literal('transformHTML',take(figure,/<svg width="0"[^]+?<\/svg>/)+'\n'+take(figure,/<section class="scroll"[^]+?<\/section>/))
parts.push('export '+take(form,/function animateScroll\([^]+?\n}/))
literal('checkArt',take(read('战外使用/index.html'),/<svg width="0"[^]+?<\/svg>/))
literal('progressArt',take(read('修为变化/index.html'),/<svg aria-hidden="true" width="0"[^]+?<\/svg>/))
parts.push(read('共用/修为变化.js').replace(';(() => {','export const Progress=(() => {')
  .replace('globalThis.RemakeCultivation=','return '))
const time=read('场景切换/等候.js')
parts.push(take(time,/function splitTime\([^]+?\n}/),take(time,/function changeRow\([^]+?\n}/))
// 只用横卷的时辰盘和时地栏。天气按当楼文字着色，不接试阅地志和全页监听。
literal('bannerHTML',take(read('楼首时地/横卷.js'),/<div class="heading"[^]+?(?=\s*<section id="gazetteer")/)
  .replace(' href="../楼首时地/四时山水.png"',''))
parts.push(read('楼首时地/天候.js').split('function atmosphere(')[0].trimEnd(),
  'export {splitTime,readWeather,linkSky}')
parts.push('export '+take(read('传授灵兽/试阅.js'),/function parseReceipt\([^]+?\n}/))
const spirit=read('器灵/index.html')
literal('spiritArt',take(spirit,/<svg width="0"[^]+?<\/svg>/))
literal('spiritMark',take(spirit,/<svg class="mark"[^]+?<\/svg>/))
parts.push(read('物品展示/清单.js'),read('共用/物品图鉴.js'),'export {展示清单,物品图鉴}')
// 提取纯绘制回调。正式回执未附带逐件定义，保留原组件的无附件路径。
parts.push(read('资产变动/核账.js'),read('物品变动/行迹.js'))
for(const [path,id] of [['资产变动/交割','bill'],['物品变动/变动','changes']]){
  const source=read(path+'.js')
  const start=source.indexOf('(sample,q,')
  const key="document.getElementById('"+id+"')"
  if(start<0||!source.includes(key)||!source.endsWith('})'))throw Error(path)
  const cb=source.slice(start,-1).replace(key,'target')
  parts.push('export function draw'+(id==='bill'?'Bill':'Changes')+'(target,panel,el){\n'+
    '  const paint='+cb+'\n  paint({panel},new URLSearchParams(),{el,link:()=>{}})\n}')
}
parts.push(read('楼末落点/落点.js').replace('function drawEnding(panels)','export function drawEnding(panels,root)')
  .replace('document.getElementById','root.getElementById'))
parts.push(read('坊间传闻/闻录.js').split('function mountRumor')[0].trimEnd(),'export {rumorDate,paintRumor}')
const book=take(read('楼末合卷/index.html'),/<div id="book"[^]+?(?=\n\s*<\/article>)/)
literal('bookHTML',book)
parts.push(take(read('楼末合卷/合卷.js'),/function line\([^]+?\n}/),
  read('楼末合卷/账单.js').replace('function renderLedger','export function renderLedger'))
const result=parts.join('\n\n')+'\n'
if(process.argv.includes('--check')){
  if(readFileSync(target,'utf8').replace(/\r\n/g,'\n')!==result)throw Error('请运行 node extension/build-prose.mjs 同步正文绘制组件')
}else writeFileSync(target,result)
