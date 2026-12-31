import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {renderProseWithBattlePanels as render} from './cultivation-remake/src/host-tt.mjs'
import {parseTransfer,presentation,silent} from './cultivation-remake/ui/prose/present.mjs'
import {prosePaintings} from './cultivation-remake/ui/prose/media.mjs'
import {closingBills} from './cultivation-remake/ui/prose/volume.mjs'

const scene=(标题,...变化)=>({type:'scene',data:{时间:'酉时',地点:'山门',标题,变化}})
const start=scene('楼首')
test('静默只影响显示。混排、重复标记与漏标不吞楼首和正常行动',()=>{
  const panels={start,1:{type:'heart'},2:{type:'attributes'},3:scene('典籍登记'),4:scene('物品登记'),
    5:scene('配方典籍'),6:scene('生产工具'),7:scene('出战配置'),8:scene('物品变动','收入灵石 100'),
    9:scene('随行变动','放生灵兽'),10:scene('资产变动','购入生产工具')}
  const snapshot=structuredClone(panels)
  for(const n of [1,2,3,4,5,6,7])assert.ok(silent(panels[n]))
  for(const n of [8,9,10])assert.ok(!silent(panels[n]))
  for(const prose of ['<panel id="5"/><panel id="5"/>入夜。<panel id="8"/>','<panel id="6"/><panel id="10"/>入夜。','入夜。']){
    const el={}
    render(el,prose,'',1,panels,x=>x)
    assert.doesNotMatch(el.innerHTML,/<panel|REMAKEPANEL|配方典籍|物品登记|出战配置|典籍登记|生产工具 ·/)
    for(const word of ['楼首','入夜。','收入灵石','放生灵兽','购入生产工具'])
      assert.equal(el.innerHTML.split(word).length,2)
  }
  assert.deepEqual(panels,snapshot)
})
test('首段真正转场仍合并。首段化形与独立初见均保留，状态栏和行动顺序不依靠编号大小猜测',()=>{
  const el={}
  render(el,'<panel id="1"/>山下。','',1,{start,1:scene(undefined,'转场')})
  assert.doesNotMatch(el.innerHTML,/楼首/)
  render(el,'<panel id="2"/><panel id="1"/>','',1,{start,1:{type:'character',data:{称呼:'云微'}},2:scene('灵兽化形','化形为云微')})
  assert.match(el.innerHTML,/楼首.*化形为云微.*初见 · 云微/s)
})
test('五维发点保留当时总数，NPC 自动分配不提示，分配回执本身不出卡',()=>{
  const el={}
  render(el,'<panel id="1"/><panel id="2"/>','',1,{
    1:{...scene('突破成功','五维 +7，待分配共 10 点','五维 +2，机敏 +2'),type:'breakthrough'},
    2:{...scene('五维分配','待分配 3 点'),type:'attributes'}})
  assert.match(el.innerHTML,/五维 \+7，五维点数待分配 10 点.*五维 \+2，机敏 \+2/)
  assert.doesNotMatch(el.innerHTML,/待分配 3 点|五维分配/)
})
test('共用类型按确切标题分流，旧档未知标题仍沿用原卡',()=>{
  for(const [标题,kind] of Object.entries({'研读':undefined,'师徒研习':'training','自主研习':'training','拓印 · 残碑':'scribe','抄录 · 丹书':'scribe','默写 · 剑诀':'scribe'}))
    assert.equal(presentation({type:'learning',data:{标题}}),kind)
  assert.equal(presentation(scene('战后搜刮')),'loot')
  assert.equal(presentation(scene('灵兽化形')),'transform')
  assert.equal(presentation(scene('伙伴进化')),'evolution')
  assert.equal(presentation(scene('伙伴进化预览')),undefined)
  assert.equal(presentation(scene('物品变动','灵兽化形')),'changes')
  assert.equal(presentation(scene('物品变动预览','灵兽化形')),undefined)
  for(const [title,kind] of Object.entries({'资产变动':'bill','快捷维修':'repair','喂养灵兽':'feed','传授灵兽':'teach','器灵':'spirit'}))
    assert.equal(presentation(scene(title)),kind)
})
test('只合并明确标出的末尾交割，委托约定、重复标记和其他行动均保留原位',()=>{
  const panels={1:scene('资产变动','灵石 +3，余额 5'),2:scene('资产变动','灵石 -2，余额 3'),
    3:{type:'quest',data:{标题:'历练 · 山门 · 已结清',变化:['约定报酬 · 4 灵石']}},
    4:scene('物品变动','丢弃「草药」×2')}
  const read=s=>closingBills(s.replace(/\d/g,k=>'<panel id="'+k+'"/>'),panels)
  assert.deepEqual(read('前文1 2\n'),['1','2'])
  assert.deepEqual(read('1插叙2'),['2'])
  for(const text of ['12结语','13','14','1插叙1','123'])assert.deepEqual(read(text),[])
  panels[3].data.变化.push('灵石 +4，余额 7')
  assert.deepEqual(read('1 2 3'),['1','2','3'])
})
test('转出与入账独立保留。前后读数缺失时不倒算，原卡仍然可读',()=>{
  const data={标题:'传功结算',变化:['韩映雪 · 元婴中期 8% → 0%（扣除 8 点）','境界差 0.2 · 吸收率 80% · 换算 7.97 点',
    '沈青舟 · 修为 +0 个百分点','元婴前期 1% → 元婴前期 1% · 天谴 100 → 100','天谴已满']}
  const result=parseTransfer(data)
  assert.deepEqual(result.entries.map(e=>e.delta),[-8,0])
  assert.deepEqual(result.notes,['天谴 100 → 100','天谴已满'])
  data.变化[0]=data.变化[0].replace('8%','接近 100%')
  assert.equal(parseTransfer(data),undefined)
  const el={}
  render(el,'<panel id="1"/>','',1,{1:{type:'transfer',data}})
  assert.match(el.innerHTML,/接近 100%.*天谴已满/)
})
test('打包画稿均有原件，正式组件不含取样存档和试阅控制器',()=>{
  for(const path of Object.values(prosePaintings))assert.ok(readFileSync(new URL('./art/'+path,import.meta.url)).length)
  const library=readFileSync(new URL('./cultivation-remake/ui/prose/library.mjs',import.meta.url),'utf8')
  assert.doesNotMatch(library,/history\.replaceState|location\.hash|stat_data|checkSamples|cultivationExamples|韩映雪|沈青舟/)
})
