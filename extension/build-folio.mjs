// 正式楼层复用无演示状态的画稿。宿主读写与交互在 folio，不从独立试阅脚本中删改字符串。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {runInNewContext,Script} from 'node:vm'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8').replace(/\r\n/g,'\n')
const folder=new URL('cultivation-remake/ui/status/book/',import.meta.url)
const shared=name=>'art/山河人物志/'+name
const {icons,brush}=runInNewContext(read('art/人物卷/样本.js')+'\n;folio.art')
const scripts=['connect','笔墨',shared('纹印'),'观画','人物','研习','战况','../map/云水/绘制',shared('绘图'),'舆图','消息','制造','校录',
  '换画',shared('状态'),'删除','根基','衣装','行囊','随行','翻页','ready']
const styles=[shared('画境'),shared('卷内'),'翻页',shared('研习'),'战况','舆图',shared('消息'),'根基',
  shared('取景'),shared('状态'),shared('衣装'),shared('行囊'),'随行','人物志','frame','删除']
const source=(name,ext)=>read((name.startsWith('art/')||name.startsWith('../map/')?name:'folio/'+name)+ext)
const js=['"use strict"\nconst folio={art:'+JSON.stringify({icons,brush})+'}',
  ...scripts.map(name=>source(name,'.js').trim())].join('\n;\n')+'\n'
new Script(js)
const css=styles.map(name=>source(name,'.css').trim()).join('\n')
  .replace(/url\("([^"]+)"\)/g,(_,path)=>'var(--art-'+path.split('/').at(-1).split('.')[0]+')')+'\n'
for(const [file,text] of [['volume.js',js],['volume.css',css]]){
  if(process.argv.includes('--check')){
    if(text!==read('cultivation-remake/ui/status/book/'+file))throw Error('请运行 node extension/build-folio.mjs 同步 '+file)
  }else{
    mkdirSync(folder,{recursive:true})
    writeFileSync(new URL(file,folder),text)
  }
}
