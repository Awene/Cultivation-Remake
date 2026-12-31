import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { atlasIndexFiles, parseAtlasData } from '../../../extension/cultivation-remake/ui/opening/atlas.mjs'

const map=new URL('../../../map/',import.meta.url)
const read=path=>readFileSync(new URL(path,map),'utf8')
const files=atlasIndexFiles(read('凡界舆图.html'))
const data=parseAtlasData(files.map(read))
const content=[read('云水/绘制.js'),...['绘图.js','舆图.js'].map(file=>
  readFileSync(new URL(file,import.meta.url),'utf8'))].join('\n;\n')

function sample({packed=false,width=798}={}){
  const paths=[],scripts=[],calls=[]
  const marks={style:{}},wait={}
  const painter=new Proxy({}, {get:()=>()=>{}})
  const canvas={getContext:()=>painter}
  const stage={isConnected:true,querySelector:selector=>selector==='canvas'?canvas:marks}
  const root={isConnected:true,querySelector:s=>s==='.faWait'?wait:s==='.faStage'?stage:{}}
  const sandbox={
    URL,devicePixelRatio:2,esc:s=>s,icon:()=>'',Path2D:class{},
    requestAnimationFrame(fn){calls.push(fn);return calls.length},cancelAnimationFrame(){},
    Image:class{set src(value){paths.push(value);this.naturalWidth=1024}},
    ResizeObserver:class{
      constructor(fn){this.fn=fn}
      observe(){this.fn([{contentRect:{width,height:350}}])}
      disconnect(){}
    },
    document:{
      baseURI:import.meta.url,querySelector:()=>root,createElement:()=>({remove(){}}),
      head:{append(script){
        const path=decodeURI(script.src.slice(map.href.length))
        scripts.push(path)
        runInNewContext(read(path),sandbox)
        script.onload()
      }}
    }
  }
  sandbox.window=sandbox
  if(packed){
    sandbox.folioMapAssets={'合卷/卷底.webp':'blob:base'}
    sandbox.folioMapRoot=map.href
    for(const path of [...files,'潮海/海图.js'])runInNewContext(read(path),sandbox)
  }
  const atlas=runInNewContext(content+'\n;worldAtlas',sandbox)
  return {paths,scripts,wait,marks,async show(time){
    atlas.mount({time})
    await new Promise(resolve=>setImmediate(resolve))
    while(calls.length)calls.shift()()
  }}
}

const here={node:'loc_fj_04_001',sect:'天玄剑宗',domain:'辰州'}
test('近景用正式图籍实画中心与多级瓦片，按需加载，不引入整页控制器',async()=>{
  const s=sample()
  assert.equal(s.scripts.length,0)
  await s.show(here)
  assert.ok(s.wait.hidden,s.wait.textContent)
  assert.deepEqual(data.points[here.node],[905.1,231.6])
  assert.match(s.marks.innerHTML,/data-map-id="loc_fj_04_001".*?left:399px;top:175px.*?当前位置，天玄剑宗/)
  assert.match(s.marks.innerHTML,/云汤泉/)
  assert.equal(s.scripts.some(path=>path.endsWith('阅图.js')),false)
  const paths=s.paths.map(path=>decodeURI(path.slice(map.href.length)))
  assert.ok(paths.includes('合卷/卷底.webp'))
  assert.ok(paths.includes('合卷/01-04_西陆/凡界瓦片/20-12-3.webp'))
  for(const path of paths)assert.ok(existsSync(new URL(path,map)),path)
})

test('窄屏内嵌卷底可用，校录更改所在时不沿用旧节点，陌生地名给出查图入口',async()=>{
  const s=sample({packed:true,width:312})
  await s.show({...here,sect:'松津城'})
  assert.match(s.marks.innerHTML,/当前位置，松津城/)
  assert.equal(s.scripts.length,0)
  assert.ok(s.paths.includes('blob:base'))
  await s.show({...here,sect:'未绘山门'})
  assert.match(s.wait.textContent,/尚未标入舆图/)
})

test('全图和各州图籍的所有地志节点均能定位，覆盖十七州',async()=>{
  const s=sample({packed:true})
  const ids=Object.keys(data.points)
  assert.equal(new Set(ids.map(id=>id.split('_')[2])).size,17)
  assert.equal(ids.length,Object.keys(data.gazetteer).length)
  for(const node of ids){
    await s.show({node})
    assert.ok(s.marks.innerHTML.includes('data-map-id="'+node+'" class="faMark faHere"'),node)
  }
})
