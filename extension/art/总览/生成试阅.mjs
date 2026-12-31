import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import {samples} from '../../../extension/prose-fixture.mjs'
import {prosePaintings,proseFile} from '../../../extension/cultivation-remake/ui/prose/media.mjs'
const path=name=>fileURLToPath(new URL(name,import.meta.url))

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
const sources={'ui/opening/media/cloud.webp':'../朱砂开局/画稿/云山.webp',
  'ui/status/book/media/机关与蛟龙剪影.png':'../山河人物志/机关与蛟龙剪影.png'}
for(const [key,value] of Object.entries(painting))if(key.startsWith('hero-'))sources['ui/opening/media/'+key+'.webp']='../../../extension/art/'+value
for(const [key,value] of Object.entries(prosePaintings))sources['ui/prose/media/'+proseFile(key)]='../../../extension/art/'+value
const {panels,forge,encounter,evolution,battle,practice,known,herd,ambush,wild,puppet,feed,teaching,parley,mercy}=samples()
const entries={自由炼制:panels[1],按方炼制:panels[2],装备改铸:forge,素材加工:panels[3],
  灵兽初遇:encounter,辨识妖兽:known,群狼初遇:herd,群狼交锋:ambush,喂养灵兽:feed,传授灵兽:teaching,伙伴进化:evolution,傀儡进化:puppet,
  交锋战报:practice,临阵求饶:parley,求饶获准:mercy,战场遗留:battle,旧楼回执:{type:'scene',data:panels[1].data}}
// 用同一笔回执演示两种情况。旧格式只有文字，过期清单仍有原明细但没有可用的当前操作。
const brief=({type,data})=>({type,data})
const report=({type,title,summary,rounds,rawText,loot})=>({type,title,summary,rounds,rawText,loot})
const offers=runInNewContext(readFileSync(path('../物品展示/样例.js'),'utf8')+'\n展示样例')
const historySamples={
  战报逐轮原文:report(practice),战场遗留只读:report(battle),
  旧楼物品清单:offers.find(s=>s.id==='old').panels,
  百工成果摘要:[panels[1],panels[2],forge,panels[3]].map(brief),
  初遇简报:brief(encounter),喂养结果:brief(feed),传授技能名称:brief(teaching),
  进化品阶:[evolution,puppet].map(brief)
}
// 离线草稿按同一份判定检查目标，样例只带定位所需的公开信息。
const nearby={地点:{节点:wild.地点.节点},野生灵兽:Object.fromEntries(Object.entries(wild.野生灵兽)
  .filter(([name])=>[encounter,...herd].some(p=>p.sighting.basic.name===name))
  .map(([name,{品质,所在地点,种族,修炼进度:{大境界,小境界}}])=>[name,{品质,所在地点,种族,修炼进度:{大境界,小境界}}]))}
const safe=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const body=readFileSync(path('插件实样.tpl'),'utf8')
  .replace('/*IMPORTS*/',()=>safe({imports})).replace('/*NEARBY*/',()=>safe(nearby)).replace('/*PANELS*/',()=>safe(entries))
  .replace('/*HISTORY*/',()=>safe(historySamples)).replace('/*MEDIA*/',()=>safe(sources))
writeFileSync(path('插件实样.html'),body)
console.log('已生成插件实样，'+Object.keys(entries).length+' 组常规实样、'+Object.keys(historySamples).length+' 组历史回看。')
