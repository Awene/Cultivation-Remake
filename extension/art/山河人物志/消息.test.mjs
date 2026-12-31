import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { 加时 } from '../../../prototype/growth/clock.mjs'
import { takeDeliveries } from '../../../prototype/npc/outreach.mjs'
import { knownNews } from '../../../prototype/world/rumors.mjs'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const source=read('消息试样.js')+'\n'+read('消息.js')
const {newsView:news,newsSample:sample}=runInNewContext(source+'\n;({newsView,newsSample})')
const cast=[{id:'su',time:{year:1102}},{id:'ji',name:'纪临川'},{id:'xu',name:'许青蘅'},{id:'zhou',name:'周砚'},{id:'bai',name:'白鹤生'}]
const project=s=>news.rows(s.save,cast,s.story)
const names=s=>Array.from(project(s),x=>x.title)

test('传闻只显示当楼已知且有效的条目，跨年、时辰和到期边界与引擎一致',()=>{
  const now={年:1102,月:12,日:31,时辰:'亥时',秒:7199}
  const base={id:'heard',title:'旧灯',originName:'千帆港',originNodeId:'loc_fj_04_004',kind:'航路异闻',
    status:'流传中',text:'千帆港·旧灯。船工瞧见一盏灯。',heardByPlayer:true,published:now,expires:加时(now,1)}
  const pool=[base,{...base,id:'hidden',heardByPlayer:false},{...base,id:'past',expires:now},
    {...base,id:'future',published:加时(now,1),expires:加时(now,2)},{...base,id:'stale',status:'已过时'},
    {...base,id:'solved',status:'已解决'}]
  const save={时间:now,传闻:{条目:pool}}
  const rows=news.rows(save)
  assert.equal(rows.length,2)
  assert.equal(rows[0].body,'船工瞧见一盏灯。')
  assert.equal(rows[0].originNodeId,'loc_fj_04_004')
  assert.equal(rows[1].solved,true)
  for(let i=0;i<3;i++){
    save.时间=加时(now,i)
    assert.deepEqual(Array.from(news.rows(save).filter(x=>!x.solved),x=>x.id),knownNews(save).map(x=>'rumor-'+x.id))
  }
  assert.equal(news.rows({...save,时间:{...now,月:2}}).length,0)
})

test('来讯只从同楼已送达的引用和原句读取，拒绝拼接未送达的正文、重复称呼和隐私字段',()=>{
  const item={人物ID:'ji',称呼:'纪临川',渠道:'配对传讯玉简',动机:'隐藏缘由'}
  const {text,delivered}=takeDeliveries('雪停了。<contact id="ji">去崖顶\n等我。</contact>',{offers:[item]})
  const save={联络:{上轮:delivered,在途:{人物ID:'xu',事由:'隐情'}},人物:{纪临川:{npc信息:{背景:'不公开'}}}}
  const before=structuredClone(save)
  const rows=news.rows(save,cast,text+'\n下行不应提取。')
  assert.equal(rows.length,1)
  assert.equal(rows[0].body,'去崖顶 等我。')
  assert.equal(rows[0].person,'ji')
  assert.doesNotMatch(JSON.stringify(rows),/隐藏缘由|隐情|不公开|下行/)
  assert.equal(news.rows(save)[0].body,'')
  assert.equal(news.rows(save,cast,text+'\n'+text)[0].body,'')
  assert.equal(news.rows(save,[],text)[0].person,'')
  assert.equal(news.rows({联络:{在途:item}},cast,text).length,0)
  assert.deepEqual(save,before)
  save.联络.上轮.push({...item,人物ID:'other'})
  assert.ok(news.rows(save,cast,text).every(x=>!x.body))
})

test('旧楼与最新、战中和多条来讯互不补值，旧页签书签仍可访问',()=>{
  const old=sample(cast,{scene:'old',local:true}),live=sample(cast,{scene:'old',local:false})
  assert.deepEqual(names(old),['周砚','药市改期'])
  assert.deepEqual(names(live),['纪临川','许青蘅','松海鹤鸣','药市改期'])
  assert.equal(project(old).at(-1).solved,false)
  assert.equal(project(live).at(-1).solved,true)
  assert.deepEqual(names(sample(cast,{scene:'fight'})),['药市改期'])
  assert.equal(names(sample(cast,{demo:true})).length,8)
  for(const kind of ['传闻','联络']){
    const v=news.restore(new URLSearchParams({world:kind}))
    assert.equal(v.world,'消息')
    assert.equal(v.newsKind,kind)
  }
  assert.equal(news.restore(new URLSearchParams('world=联络&note=letter1')).newsId,'contact-xu')
  assert.equal(news.restore(new URLSearchParams('world=传闻&note=market')).newsId,'rumor-market')
  assert.equal(news.restore(new URLSearchParams('world=传闻&note=letter0')).newsId,'')
})

test('历史楼和交锋仅查阅。改名保留原字面，来讯、地点和回讯操作不会改档或自动发送',()=>{
  const commands=[],places=[]
  const list=[cast[0],{id:'ji',name:'纪&amp;君',rawName:'纪&君',title:'问剑崖'},...cast.slice(2)]
  const view={scene:'old',local:true,world:'消息',newsKind:'全部',newsQuery:'',newsId:''}
  const shell={view,folio:{art:{icons:{}}},valley:{portraits:{},shadow:()=>({src:''})},
    register:{current:()=>({data:{journal:{news:{}}}})},
    historical:()=>view.scene==='old'&&view.local,Intl,
    fillActionDraft:text=>commands.push(text),worldAtlas:{open:where=>places.push(where)}}
  const ui=runInNewContext(read('笔墨.js')+'\n'+source+'\n;newsView',shell)
  for(const scene of ['old','fight']){
    view.scene=scene
    assert.doesNotMatch(ui.page(list),/newsAction:act/)
    ui.activate('newsAction','act')
    assert.equal(commands.length,0)
  }
  Object.assign(view,{scene:'walk',local:false})
  assert.match(ui.page(list),/纪&amp;君/)
  assert.doesNotMatch(ui.page(list),/纪&amp;amp;君/)
  view.newsId='contact-xu'
  assert.match(ui.page(list),/取信/)
  ui.activate('newsAction','act')
  assert.match(commands[0],/许青蘅/)
  view.newsId='rumor-pine'
  assert.match(ui.page(list),/打听/)
  ui.activate('newsAction','atlas')
  assert.equal(places[0],'loc_fj_04_086')
  ui.activate('newsAction','act')
  assert.match(commands[1],/松海鹤鸣/)
  view.newsId='rumor-market'
  assert.doesNotMatch(ui.page(list),/newsAction:act/)
  Object.assign(view,{demo:true,newsId:'contact-bai'})
  assert.match(ui.page(list),/应见/)
  ui.activate('newsAction','act')
  assert.match(commands[2],/白鹤生/)
  view.newsQuery='从未有过的题名'
  assert.match(ui.page(list),/没有找到相符的消息/)
})
