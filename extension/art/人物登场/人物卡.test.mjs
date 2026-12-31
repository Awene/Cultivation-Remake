import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {singlePage} from './导出.mjs'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const source=['样例.js','../山河人物志/笔墨.js','人物卡.js'].map(read).join('\n;\n')
const {encounters:demo,arrivalView:view,renderArrival:render}=runInNewContext(
  source+'\n;({encounters,arrivalView,renderArrival})')
const cards=key=>demo[key].filter(x=>x.panel)

test('三种重要性共用登场回执。画稿由试阅情境指定，面板号和人名都不能代替画稿引用',()=>{
  const people=Array.from(cards('compare'))
  assert.deepEqual(people.map(entry=>view(entry).layout),['brief','inset','inset'])
  assert.deepEqual(people.map(({panel})=>view({panel}).layout),['brief','column','column'])
  for(const {panel} of people){
    assert.doesNotMatch(render({panel:{...panel,id:'han'}}),/<img|data-picture/)
  }
  for(const entry of people){
    for(const html of [render(entry),render({panel:entry.panel})]){
      const [front,more]=html.split('<details class="more">')
      assert.match(front,/<dt>外貌<\/dt>[\s\S]*<dt>着装<\/dt>/)
      assert.match(front,/飞雪重剑/)
      assert.doesNotMatch(front,/行事习惯|眼前所求|近期打算/)
      if(entry.panel.data.行事习惯){
        assert.match(more,/<summary>性格与近况/)
        assert.match(more,/行事习惯[\s\S]*眼前所求/)
      }else assert.equal(more,undefined)
      assert.doesNotMatch(html,/外貌与着装|faceBack|turnLink|data-key="turn"/)
    }
  }
  assert.match(render(people[2]),/data-level="核心人物"/)
  assert.match(render(people[2]),/近期打算/)
  assert.doesNotMatch(render(people[0]),/近期打算|好感度|重要性锁定/)
})

test('三档都直接读本次外貌、着装。单项不留空行，性格仅在折叠区出现',()=>{
  for(const grade of ['普通人物','重要人物','核心人物']){
    const panel={type:'character',grade,data:{称呼:'过客',着装:'上装:青布衫、足部:<旧靴>',性格:'沉静'}}
    const [front,more]=render({panel}).split('<details class="more">')
    assert.match(front,/上装:青布衫、[\s\S]*足部:&lt;旧靴&gt;/)
    assert.doesNotMatch(front,/沉静|<dt>外貌/)
    assert.match(more,/性格与近况[\s\S]*沉静/)
    assert.doesNotMatch(render({panel:{...panel,data:{称呼:'过客',外貌:'灰发'}}}),/<details|<dt>着装/)
  }
})

test('仅有称呼时收为一行，路过、空白和其他类型不生成人物卡',()=>{
  const [name]=cards('name')
  assert.equal(view(name).layout,'line')
  assert.doesNotMatch(render({...name,picture:'han'}),/<button|<details|<img/)
  assert.equal(render({}),'')
  assert.equal(render({panel:{type:'character',data:{称呼:' '}}}),'')
  assert.equal(render({panel:{type:'time',data:{称呼:'小药童'}}}),'')
  assert.equal(view(cards('meet')[0]).event,'结识')
})

test('同楼拜师只在第二处写入心愿，补录不混入旧档',()=>{
  const [first,later]=cards('master')
  assert.equal(view(first).event,'初见')
  assert.match(render(first),/药童/)
  assert.doesNotMatch(render(first),/悬壶济世|核心人物/)
  assert.equal(view(later).event,'补录')
  const [main,history]=render(later).split('<details class="more">')
  assert.match(main,/悬壶济世/)
  assert.doesNotMatch(main,/药童|青棉布道袍/)
  assert.match(history,/此前已知/)
  assert.match(history,/药童/)
  assert.doesNotMatch(history,/悬壶济世|<dt>外貌/)
})

test('重逢默认收起。降级不删已公开的资料，文字按原样转义',()=>{
  for(const key of ['back','old'])assert.match(render(cards(key)[0]),/<details class="again">/)
  const html=render({panel:{type:'character',grade:'普通人物',
    data:{称呼:'行脚客',共同经历:'雪中<同行>',着装:'  ',行事习惯:'"引号" & 旁白'}}})
  assert.match(html,/雪中&lt;同行&gt;/)
  assert.match(html,/&quot;引号&quot; &amp; 旁白/)
  assert.doesNotMatch(html,/着装/)
})

test('单文件内嵌画稿、样式和脚本',()=>{
  const html=singlePage()
  assert.doesNotMatch(html,/<script [^>]*src=|<link rel="stylesheet"|"\.\.\/.+?\.(?:png|webp)"/)
  assert.match(html,/data:image\/webp;base64,/)
  assert.match(html,/data:image\/png;base64,/)
})

const inventory=runInNewContext(read('样例.js')+'\n;'+read('随身样例.js')+'\n;belongingsDemo')
test('韩映雪的三档共用同一份持有，穿戴和未穿戴分开计数',()=>{
  const {han,ji,xu,zhou}=inventory
  assert.equal(han.gear.filter(g=>g[1]).length,4)
  assert.equal(han.purse,14059)
  assert.equal(han.moves.length,6)
  assert.equal(han.bag[1][1],'青藤蚀骨符')
  assert.equal(ji.gear.filter(g=>g[1]).length,5)
  assert.equal(ji.spares[0].名称,'龙鳞纹道袍')
  assert.ok(!ji.gear.some(g=>g[1]===ji.spares[0].名称))
  assert.equal(ji.entourage[0].名称,'踏月')
  assert.equal(xu.bag.length,3)
  assert.equal(xu.gear,undefined)
  assert.equal(xu.moves,undefined)
  assert.equal(zhou.bag,undefined)
  assert.equal(zhou.purse,undefined)
})
test('登场随身页从同楼档案取当前分支，不再补造明细，公开卡不带档案',()=>{
  const {han,ji,zhou,xu}=inventory
  assert.deepEqual({...han.essence},{元阴:true,元阳:null})
  assert.deepEqual({...ji.essence},{元阴:null,元阳:false})
  assert.ok(han.age[0]>=18)
  assert.deepEqual(Array.from(han.anatomy,row=>row[0]),['口腔唇舌','胸乳形态','密处甬道','后庭特征','体质与五行','亲密反应','尚存时'])
  assert.equal(ji.anatomy.length,0)
  assert.ok(!JSON.stringify(demo).includes(han.anatomy[0][1]))
  assert.doesNotMatch(JSON.stringify(inventory),/私密档案|virginityNote|sampleAnatomy/)
  for(const p of [zhou,xu])assert.ok(!p.essence&&!p.anatomy)
})
test('同楼拜师的人物样例只携带持有和属性，称呼与经历留给各自的登场回执',()=>{
  const {lin}=inventory
  assert.equal(lin.gear.filter(g=>g[1]).length,3)
  assert.equal(lin.moves.length,6)
  assert.equal(lin.bag[0][1],'九华补气丹')
  assert.doesNotMatch(JSON.stringify(inventory),/悬壶济世|npc信息|重要性锁定|性器信息|好感度/)
})
test('随身试阅直接加载人物志页面，导出可脱离仓库阅读',()=>{
  const source=read('随身.html')
  for(const name of ['根基','衣装','行囊','研习','随行']){
    assert.ok(source.includes('../山河人物志/'+name+'.js'))
    assert.ok(source.includes('../山河人物志/'+name+'.css'))
  }
  const html=singlePage(true)
  assert.ok(!/<script [^>]*src=|<link rel="stylesheet"|"\.\.\/.+?\.(?:png|webp)"/.test(html))
  assert.ok(html.includes('装备:outfit.page,行囊:pack.page,功法:study.page,随行:escort.page'))
})
