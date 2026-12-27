// 设计坐标保留在 points，定位、实绘线和题名只对浏览生效。相邻图册沿用原索引。
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=f=>fs.existsSync(f+'.json')?JSON.parse(fs.readFileSync(f+'.json','utf8').replace(/^\uFEFF/,'')):{}
// 旧索引只用于稳定地点序号。真实卷序与正式页保持一致。
const page=fs.readFileSync('../凡界舆图.html','utf8').split('src="合卷/01-04_西陆/图籍.js"')[0]
export const volumes=Array.from(page.matchAll(/src="([^"]+\/图籍\.js|合卷\/旧索引\/[^"]+\.js)"/g),([,file])=>({
 dir:file.slice(0,file.lastIndexOf('/')),indexOnly:file.startsWith('合卷/旧索引/'),
 ...JSON.parse(fs.readFileSync('../'+file,'utf8').split(' = ')[1])
}))
const [north,...rest]=volumes
const previous=[...north.items,{i:75},...rest.flatMap(d=>d.items)]
assert(previous.every((o,i)=>o.i===i))
for(const v of rest)for(let o of previous)Object.assign(o,v.connections?.[o.id])
const design=read('落图'),ds=design.atlas.domains.slice(0,4).map(o=>o.name)
const catalog=new Map(),pts=new Map(),routes=new Map()
for(let d of ds){
 const folder='../'+design.atlas.domains.find(x=>x.name===d).code+'_'+d
 const position=read(folder+'/定位'),traces=read(folder+'/行路')
 for(const x of read(folder+'/选点')){
  const {id,name:n}=x
  if(x.type==='批注'&&n!=='岩浆'||x.type==='屏障'||n==='屏障')continue
  catalog.set(id,[x.domainCode&&x.domainCode!=='00'?x.domainName:d,x])
  if(position[id]||position[n])pts.set(id,position[id]||position[n])
  const route=traces[id]||traces[n]
  if(route)routes.set(id,route)
 }
}
const skip=previous.filter(o=>o.i<266||catalog.has(o.id))
const reset=skip.map(o=>o.i),retired=new Set(reset)
const points=read('定点'),lines=read('定线')
const aliases={'da1ba00d':'丹松林','83a13002':'玄麦平原','e9b23c1a':'雾笋竹林','c81dc065':'闻弦湖','c87bac56':'锦源瀑','4d3c8435':'陨坑荒原','14235c13':'兽丘','306d7439':'故战原'}
const special={'黑市':'舷下夜市','旧河道':'北辰故河','天雷':'天雷原','古河道（干涸）':'北辰故河','农业平原':'泠川平原'}
const prose={东长城:'自清晏关向东北望，城垣横过古海床，顺金缝山的山脊起伏。沿途烽燧以石灰抹顶，远远便能瞧见。',泠川平原:'泠川出山之后，村落沿着大小引水渠连成片。入秋稻熟，官仓前的河道停满了等着过秤的粮船。',七轮河:'山水出高原，向东的一股绕田脚流到合流府。上游水位一高，河畔的磨坊便赶紧收起草绳，免得散草绞坏下游的水轮。','万帆港':'一排排驳船贴着江堤，海船泊在外湾。天亮前，行商把瓷器、绢帛和茶箱装上头班潮船。潮水未退，桅杆上的灯火已一直排到海口。','锦绣城':'锦州国都临闻弦湖而建。城门外泊着丝船，巷口家家有染池。晴日从桥上望去，湖边万家晾起的彩练一直铺到城根。','琉璃沙洲':'河湾水缓，退水时露出一片透亮的细沙。采沙人用竹筛一层层洗去杂石，拣最白的几篓送往窑场。','金缝山':'金线隐在石英脉中。雨后山崖洗得发白，石缝里便露出一星半点暗黄，采金人沿它向山腹掘进。','乌金层口':'半山腰横着几道乌黑的煤层，井口木轮昼夜转动。出山的煤车大半往南去，白瓷府一开大窑，坡下便排起长队。','古烽燧群':'风把夯土吹开，露出当年埋在墙里的枯芦。旧烽台之间仍能彼此望见，只有最近的那座，每逢无月的夜里，石灶里还会透出一点红。','天玄剑宗':'天玄诸峰列在雪山东麓。山道穿松林，过索桥，再沿石阶折上剑台。每到换防时节，背剑弟子便在山门前领了边关的军符。','东陵城':'从望海京来的车马在东陵换辕。从这里再往东，营垒接到海峡，一望见合烽台的烟，城中便收起市旗。','黑市':'白日看去，回潮外锚地只是一片等风的船。入夜有人提着一盏蒙了黑纱的灯上岸，芦荡后面才摆出货摊。潮头一动，小舟又各归大船。','霜角鹿群':'白鹿在林缘刨开冻土觅食。猎人循着霜角上抖落的碎冰，常能在天黑前摸到一处不冻的水眼。','瀑布':'雪岭融水穿过岩隙，在崖前跌成几股白练。山脚数股溪水在此汇入锦水。','岩浆':'从衔雪火山的豁口向东南看去，一条红练穿过黑岩，直落进山坳中的熔湖。','泠川':'泠川由山口奔下，在旧河床前折入平原，沿岸是稻田、水闸与进京的粮舟。'}
const clean=s=>s.replace(/零四区锦州/g,'锦州').replace(/零四区/g,'锦州').replace(/零三区/g,'赤州').replace(/零七区云梁/g,'梁州').replace('06 东岬','东岬').replace(/无缝衔接/g,'连接').replace('06 东岬','东岬').replace('锦州合流府','锦州合流府').replace('休闲者','修行者').replace(/！/g,'。')
const fallback={瓷驮道:'横沙向南的驼道，驮队出沙海后在白瓷府换装瓷货。',清晏商道:'由鹭脚集经清晏关北上，马帮沿着山麓走到镜霜湖。',翻梁粮道:'车队装了合流府的麦粮，自高原翻梁西去横沙城。',六辙商道:'山间商旅沿着车辙往来，过渡口便到六辙城。',南舶官道:'自河网平原穿过南方林地，过几处村镇便可望见万帆港。',西长城:'城墙从月泉城一带爬上高梁，日落后烽火逐台相传。'}
export const items=[]
const rename={}
for(const [id,[d,o]] of catalog){
 const {kind,points:raw,radiusG,locked}=o.geom
 const prior=previous.find(p=>p.id===id)
 const name=special[o.name]||aliases[id.slice(0,8)]||(['商路','道路','河流','岩浆'].includes(o.name)?prior?.name:null)||o.name
 const line=kind==='line',area=kind==='area',major=kind==='point'&&(['城市','宗门','港口'].includes(o.type)||['千萼庭','天弓上苑','穹庐金帐汗庭','石门关','清晏关','无面城','东陵城','合浦城','望海京','松津城'].includes(name))
 const rawTrace=lines[id]||routes.get(id)||raw
 const trace=line?rawTrace:undefined
 const buried=line&&['伏龙洞群','废弃洞穴通道'].includes(name)
 const underground=['地底驿镇','百里暗河'].includes(name)
 const mid=Math.floor(trace?.length/2)
 const [cx,cy]=line?(trace.length%2?trace[mid]:trace[mid].map((v,i)=>(v+trace[mid-1][i])/2)):o.reference.centerG
 const [x,y,w,h]=points[id]||pts.get(id)||[cx,cy]
 const i=previous.length+items.length
 const text=clean(prose[o.name]||fallback[name]||o.desc||prior?.text||o.note||name)
 const a={i,id,worldId:o.worldId,domainCode:o.domainCode,name,kind,type:o.type==='批注'?'熔岩':o.type,region:d,x,y,w:line||area||underground?0:w||radiusG*1.7||6,h:line||area||underground?0:h||radiusG*1.21||4,points:raw,radiusG,locked,trace,flow:o.flow,major,rank:major?5:o.tier==='高'?15:o.tier==='低'?34:23,seal:major?(o.type==='宗门'?'宗':o.type==='港口'?'港':name==='千萼庭'?'灵':name==='穹庐金帐汗庭'?'庭':name.at(-1)):undefined,water:o.type==='水域'||/湖$|泉$|瀑$/.test(name),text,alias:[o.name!==name?o.name:null,prior?.name!==name?prior?.name:null,o.worldId].filter(Boolean).join(' '),buried,underground,vertical:!major&&!area&&!line&&/峰|瀑|谷|山|冰壁|门|岭|峡|泉/.test(name)}
 items.push(a)
 if(prior)rename[prior.i]=i
}
export const all=[...previous.map(o=>retired.has(o.i)?{i:o.i,points:[],kind:'retired'}:o),...items]

const indexed=new Map(all.filter(o=>o.worldId).map(o=>[o.worldId,o]))
const graph=read('../编图/凡界图谱')
for(const n of graph.nodes){
 let p=all.find(o=>o.id===n.legacyId)
 if(p)indexed.set(n.id,p)
}
const journeys=[]
for(const o of items.filter(o=>o.kind==='line')){
 const info=graph.routes.find(t=>t.legacyId===o.id)
 const list=(info?.via||[]).map(k=>indexed.get(k)).filter(Boolean)
 const add=(p)=>{const [pt,d]=all.filter(o=>o.kind==='point').map(o=>[o,Math.hypot(o.x-p[0],o.y-p[1])]).sort((a,b)=>a[1]-b[1])[0];if(d<6&&!list.includes(pt))list.push(pt)}
 if(!list.length){add(o.trace[0]);add(o.trace.at(-1))}
 const steps=list.map((p,i)=>[p.i,i===0?'起程':i===list.length-1?'抵达':'途经'])
 const along={东长城:['清晏关','金缝山'],西长城:['月泉城','西长城马市'],西垣河:['盟契古庭','月泉城'],七轮河:['盟契古庭','合流府']}[o.name]
 if(along)steps.splice(0,steps.length,...along.map(n=>[items.find(q=>q.name===n).i,'沿线']))
 if(steps.length)journeys.push({title:o.name,path:o.i,steps})
}
const related=[]
for(const [title,names]of [['候潮夜渡',['回潮外锚地','舷下夜市']],['闻弦泛舟',['锦绣城','聆风斋','下沉六坊']],['十日陵寝',['残阳大金字塔','金面干尸陵','圣甲虫沙陵']],['巨木藏种',['千萼庭','天弓上苑','失年轮','东虚门']]]){
 const steps=names.map(n=>items.find(x=>x.name===n)).filter(Boolean).map(o=>[o.i,'同境'])
 if(steps.length>1)related.push({title,steps})
}
const interior=[[287,97],[1120,96],[1139,210],[1126,295],[1093,311],[1004,337],[906,355],[863,399],[836,435],[770,457],[726,410],[674,398],[290,395]]
export const region={interior,l:268,t:60,w:920,h:446,mid:20,z:36,reset,rename,items,journeys,related,areas:Object.fromEntries(design.atlas.domains.slice(0,4).map(a=>[a.code,{name:a.name,short:a.name,box:a.box}]))}
for(const o of items){
 assert(o.x&&o.y&&o.i===all[o.i].i&&o.text&&Number.isFinite(o.w),o.name)
 if(o.kind==='line')assert(o.trace.every(p=>Number.isFinite(p[0]+p[1])),o.name)
}
if(process.argv[1]?.endsWith('编籍.mjs')){
 fs.writeFileSync('01-04_西陆/图籍.js','window.SIZHOU = '+JSON.stringify(region))
 fs.writeFileSync('选点.json',JSON.stringify([...catalog.values()].map(a=>a[1]),null,1))
 console.log(items[0].i,items.length,journeys.length,ds.map(d=>[d,...['point','line','area'].map(kind=>items.filter(o=>o.kind===kind&&o.region===d).length)]))
 console.log('缺描述',items.filter(x=>x.text===x.name).map(x=>x.name))
}
