// 两个开局的界面.html 是构建模板。生成物包含内嵌画稿和原型，不重复入库。
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {samples} from '../../../extension/prose-fixture.mjs'
import {prosePaintings,proseFile} from '../../../extension/cultivation-remake/ui/prose/media.mjs'
const path=name=>fileURLToPath(new URL(name,import.meta.url))
mkdirSync(path('./旧稿'),{recursive:true})
for (const name of ['朱砂开局','玉阙开局']) {
  execFileSync(process.execPath,[path('../'+name+'/build.mjs'),path('./旧稿/'+name+'.html')],{stdio:'inherit'})
}

// 与开局试阅一样，用内联 importmap 让 file: 下的 Edge 可直接加载 ES 模块。
// 只调当前插件的正文绘制入口。无 TT 初始化、模型请求、旧档或用户资料。
const base=new URL('../../../extension/cultivation-remake/',import.meta.url)
const imports={}
function collect(url){
  if(!url.href.startsWith(base.href)||!url.pathname.match(/\.m?js$/))throw Error(url)
  const id='remake/'+url.href.slice(base.href.length)
  if(Object.hasOwn(imports,id))return id
  imports[id]=''
  const src=readFileSync(url,'utf8').replace(/^(\s*(?:import\s*(?:(?:\{[^}]*\}|[^'";\n]*?)\s*from\s*)?|export\s*(?:\*|\{[^}]*\})\s*from\s*))['"](\.[^'"]+)['"]/gm,
    (_,start,file)=>start+JSON.stringify(collect(new URL(file,url))))
    .replaceAll('import.meta.url','new URL('+JSON.stringify('../../../extension/cultivation-remake/'+id.slice(7))+',document.baseURI).href')
  imports[id]='data:text/javascript;base64,'+Buffer.from(src).toString('base64')
  return id
}
for(const id of ['src/host-tt.mjs','ui/prose/media.mjs'])collect(new URL(id,base))
import {painting} from '../../../extension/cultivation-remake/ui/opening/paintings.mjs'
const sources={'ui/opening/media/cloud.webp':'../朱砂开局/画稿/云山.webp'}
for(const [key,value] of Object.entries(painting))if(key.startsWith('hero-'))sources['ui/opening/media/'+key+'.webp']='../../../extension/art/'+value
for(const [key,value] of Object.entries(prosePaintings))sources['ui/prose/media/'+proseFile(key)]='../../../extension/art/'+value
const {panels,forge,encounter,evolution,battle,practice,known,herd,ambush,wild,puppet,feed,teaching,parley,mercy}=samples()
const entries={自由炼制:panels[1],按方炼制:panels[2],装备改铸:forge,素材加工:panels[3],
  灵兽初遇:encounter,辨识妖兽:known,群狼初遇:herd,群狼交锋:ambush,喂养灵兽:feed,传授灵兽:teaching,伙伴进化:evolution,傀儡进化:puppet,
  交锋战报:practice,临阵求饶:parley,求饶获准:mercy,战场遗留:battle,旧楼回执:{type:'scene',data:panels[1].data}}
// 离线草稿按同一份判定检查目标，样例只带定位所需的公开信息。
const nearby={地点:{节点:wild.地点.节点},野生灵兽:Object.fromEntries(Object.entries(wild.野生灵兽)
  .filter(([name])=>[encounter,...herd].some(p=>p.sighting.basic.name===name))
  .map(([name,{品质,所在地点,种族,修炼进度:{大境界,小境界}}])=>[name,{品质,所在地点,种族,修炼进度:{大境界,小境界}}]))}
const safe=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const body=readFileSync(path('插件实样.tpl'),'utf8')
  .replace('/*IMPORTS*/',()=>safe({imports})).replace('/*NEARBY*/',()=>safe(nearby)).replace('/*PANELS*/',()=>safe(entries)).replace('/*MEDIA*/',()=>safe(sources))
writeFileSync(path('插件实样.html'),body)
console.log('已生成插件实样，'+Object.keys(entries).length+' 份真实工具及旧格式样例。')
