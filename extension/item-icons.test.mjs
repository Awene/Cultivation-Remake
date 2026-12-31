import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import './cultivation-remake/ui/item-icons.mjs'
import {主五行} from './cultivation-remake/lib/combat/rules.mjs'
import {generate,acquire,slots,slotType,options} from './cultivation-remake/ui/opening/loadout.mjs'
import {presetChoices,availablePoints} from './cultivation-remake/ui/opening/choices.mjs'
import {studyPlan} from './cultivation-remake/ui/opening/study-kit.mjs'
import {possessions} from './cultivation-remake/ui/status/read.mjs'
import {buildOpening} from './cultivation-remake/src/opening-state.mjs'

const {src,describe,icon}=globalThis.RemakeIcons
const graphic=(def,opts)=>decodeURIComponent(src(def,opts).split(',')[1])
const elements=['金','木','水','火','土','混沌']

// 画心允许可信的本地 WebP，仍禁止远程图、任意 data URI 及脚本。
function verifyGraphic(svg){
  const stripped=svg.replace(/<image x="[\d.]+" y="[\d.]+" width="[\d.]+" height="[\d.]+" href="data:image\/webp;base64,([a-zA-Z0-9+/=]+)"\/>/g,(_,b64)=>{
    const data=Buffer.from(b64,'base64')
    assert.equal(data.toString('ascii',0,4),'RIFF')
    assert.equal(data.toString('ascii',8,12),'WEBP')
    assert.equal(data.readUInt32LE(4)+8,data.length)
    return ''
  })
  assert.doesNotMatch(stripped,/NaN|undefined|<script|<foreignObject|<image|href="(?!#)/)
}
test('按原型、形制和技艺覆盖全部过审画稿，共图使用同一画心，缺属性和固定色分开',()=>{
  const rows=[...RemakePaintBase.rows,...RemakePaintCollection]
  const sources=new Set(),names=new Set()
  for(const {group:kind,family,names:labels,art,no} of rows)for(const name of labels){
    names.add([kind,family,name].join('/'))
    const obj=['傀儡','灵兽'].includes(kind)?{kind,name:'自定称呼',成长:{原型:name}}:
      kind==='装备'?{类型:family,子类:name}:kind==='功法'?{类型:name}:
      family==='典籍'?{类型:family,内容:name==='配方'?{配方ID:'x'}:name==='技艺典籍'?{技艺:'医术'}:{功法ID:'x'}}:
      ['器具','火焰'].includes(family)?{类型:'工具',子类:family,生产特长:name}:
      family==='素材'?{类型:family,名称:name==='遗骸'?'苍狼的尸体':name}:{类型:family,形式:name}
    const ref=JSON.parse(JSON.stringify(RemakeIcons.ref(obj)))
    assert.match(icon(ref),new RegExp('data-paint="'+no+'"'),no+' '+name)
    for(const element of [...elements,'无']){
      const svg=graphic(ref,{element,rank:'天'})
      verifyGraphic(svg)
      assert.ok(svg.includes(art.原色||art[element]),no+' '+element)
      assert.ok(svg.includes(RemakePaintBase.frames.天))
      sources.add(svg)
    }
  }
  assert.equal(names.size,146)
  assert.equal(rows.length,145)
  assert.equal(sources.size,949)
  assert.equal(src({kind:'灵兽',prototypeName:'万魂幡'}),src({kind:'灵兽',prototypeName:'百鬼幡'}))
  assert.notEqual(src({kind:'灵兽',prototypeName:'万魂幡魂群'}),src({kind:'灵兽',prototypeName:'万魂幡'}))
  assert.doesNotMatch(icon(null,{empty:true,type:'武器'}),/data-paint/)
})

test('自定义开局生成的品类在入包后仍选同图，不传原型昵称代替正式原型',()=>{
  for(const {group:kind,family,names,no} of [...RemakePaintBase.rows,...RemakePaintCollection])for(const name of names){
    const form=kind==='装备'?{position:family,form:name}:
      kind==='灵兽'||kind==='傀儡'?{prototypeName:name}:
      family==='素材'&&name!=='遗骸'?{form:'素材',material:name}:
      family==='消耗品'?{form:name}:
      ['器具','火焰'].includes(family)?{form:family,craft:name}:null
    if(!form)continue
    const row=generate({kind,realm:'炼气',quality:'玄',element:'木',...form},1729,4)
    for(const item of [row,row.def,RemakeIcons.ref(row.def,{kind,name:row.name})]){
      assert.match(icon(item),new RegExp('data-paint="'+no+'"'),no+' '+name+' '+row.name)
      assert.ok(src(row)===src(item),no+' '+name)
    }
  }
})

test('随行头像方框复用品阶和五行，框心透明，不影响普通图标、补图和空槽',()=>{
  const frames=new Set()
  for(const rank of ['凡','黄','玄','地','天'])for(const element of elements){
    const unit={种族:'霜隼',名称:'拂雾',品质:rank,五行:element}
    const opts={kind:'灵兽',portraitFrame:true}
    const before=icon(unit,{kind:'灵兽'})
    const frame=icon(unit,opts)
    assert.match(frame,/data-portrait-frame=/)
    assert.doesNotMatch(frame,/data-icon-ref|拂雾|霜隼|blob:/)
    const svg=decodeURIComponent(frame.match(/src="[^,]+,([^"]+)"/)[1])
    assert.doesNotMatch(svg,/<image|<script|NaN|undefined|<rect [^>]*fill="(?!none)/)
    frames.add(svg)
    assert.equal(icon(unit,{kind:'灵兽'}),before)
    assert.equal(icon(unit,{...opts,empty:true}),icon(unit,{kind:'灵兽',empty:true}))
    assert.equal(icon(unit,{...opts,kind:'傀儡'}).split(' src=')[1],frame.split(' src=')[1])
  }
  assert.equal(frames.size,elements.length*5)
})
test('图标从真实定义取主五行，不按名字、列表位置或随机数推断属性',()=>{
  for(const kind of ['物品','装备'])for(const element of elements){
    const row=generate({kind,position:'武器',form:kind==='物品'?'丹药':'刀剑',quality:'玄',realm:'炼气',element},126,4)
    assert.equal(describe(row).element,element)
    assert.equal(describe(row.def).element,主五行(row.def.五行精华))
    assert.equal(src(row.def),src(row))
  }
  assert.equal(describe({名称:'焚天丹'}).element,'无')
  assert.equal(describe({五行精华:{木:10,火:10}}).element,'混沌')
  assert.equal(describe({成长:{五行:'水'},五行精华:{土:6}}).element,'水')
  assert.equal(describe({名称:'青云长裤',类型:'下装'}).id,'trousers')
  assert.equal(describe({种族:'霜隼'},{kind:'灵兽'}).id,'bird')
  assert.equal(describe({种族:'霜隼'},{kind:'傀儡'}).id,'doll')
})
test('所有空槽和器型有图，成品按五行、品阶分绘，空槽不冒用品质',()=>{
  const shape=new Set()
  for(const slot of [...slots,'心法','身法','护体','灵兽','傀儡']){
    const spec=describe(null,{empty:true,type:slot,rank:'天',element:'水'})
    assert.equal(spec.rank,'')
    assert.equal(spec.element,'无')
    assert.equal(spec.id,describe(null,{type:slotType(slot),empty:true}).id)
    shape.add(spec.id)
    assert.match(graphic(spec),/^<svg/)
  }
  assert.equal(shape.size,14)
  for(const kind of ['物品','装备']){
    for(const position of kind==='装备'?[...new Set(slots.map(slotType))]:['']){
      const {form,quality}=options({kind,position},4)
      for(const f of form.filter(Boolean)){
        const art={类型:position||'消耗品',子类:f}
        const images=new Set()
        for(const rank of quality)for(const element of elements){
          const spec=describe(art,{kind,rank,element})
          const svg=graphic(spec)
          verifyGraphic(svg)
          for(const [,id] of svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g))assert.ok(svg.includes('id="'+id+'"'),id)
          images.add(svg)
        }
        assert.equal(images.size,quality.length*elements.length)
      }
    }
  }
})
test('同一开局的实物、功法、传本、配方与傀儡在状态栏保持同图，存档不含展示资源',()=>{
  const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url),'utf8'))
  const s={...presetChoices(0),level:0}
  const art={kind:'功法',type:'近身',title:'云卷式',element:'火',bias:'进攻',seed:36,realm:'炼气',quality:'凡',book:false}
  s.kit.items=[art,{...art,book:true,title:'百步拳经',seed:37},{kind:'配方',type:'回春丹方',realm:'炼气',quality:'黄',book:true}]
  const items=[{kind:'物品',form:'毒物'},{kind:'装备',position:'下装'},{kind:'傀儡'}].map((spec,i)=>
    generate({...spec,realm:'炼气',quality:'玄',element:'木'},200+i,s.L))
  for(const x of items)acquire(s.basket,x,availablePoints(s))
  const {save}=buildOpening({rawGraph:read('fanjie_graph'),hanLore:read('lore_han'),hanPreset:read('preset_han'),npcCatalog:read('characters')},s)
  const before=JSON.stringify(save)
  const p=possessions(save,save.玩家名)
  for(const item of items)assert.equal(src(p[item.kind].find(v=>v.名称===item.name).图标),src(item))
  const r=studyPlan(s).rows
  assert.equal(src(p.功法[0].图标),src(r[0].x))
  for(const i of [1,2]){
    const item=p.物品.find(x=>x.名称===r[i].name)
    assert.equal(src(item.图标),src(r[i].x,{kind:i===1?'典籍':'配方',rank:r[i].d.quality}))
  }
  assert.equal(before,JSON.stringify(save))
  assert.doesNotMatch(before,/data:image\/svg|rm-item-art/)
})
test('自由题名不会进入 SVG 或图片属性',()=>{
  const bad='"><script>alert(1)</script>'
  const x={名称:bad,类型:bad,五行:bad,品质:bad,id:bad,empty:false}
  assert.equal(icon(x,{size:bad}).includes(bad),false)
  assert.equal(graphic(x).includes(bad),false)
  assert.equal(src(x),src({名称:'普通杂物'}))
})

test('同一份开局、楼层和旧面板引用在补图后按原型重查，不受昵称、同名技能或空槽影响',()=>{
  const {ref,register}=RemakeIcons
  const unit={种族:'月照貂',成长:{原型:'月照貂',五行:'水'},品质:'地',技能:[],描述:'无需复制的长文'}
  const state={人物:{甲:{持有:{物品:{},装备:{},灵兽:{阿白:unit}}}}}
  const before=JSON.stringify(state)
  const row={kind:'灵兽',name:'阿白',def:unit}
  const open=describe(row)
  const panel=JSON.parse(JSON.stringify(possessions(state,'甲').灵兽[0].图标))
  assert.deepEqual(panel,ref(row))
  assert.ok(!('id' in panel)&&!('描述' in panel)&&!('成长' in panel))
  assert.equal(open.id,'fox')
  const base=src(panel)
  const blank=src(row,{empty:true})
  register('技能','月照貂','storm')
  assert.equal(describe({名称:'月照貂',类型:'近身'}).id,'storm')
  assert.equal(src(panel),base)
  register('灵兽','月照貂',(body,edge)=>'<circle cx="50" cy="50" r="21" fill="'+body+'" stroke="'+edge+'"/>')
  const own=src(panel)
  assert.notEqual(own,base)
  for(const obj of [row,panel,open,unit,{...row,name:'小雪'}]){
    assert.equal(src(obj),own)
    assert.match(icon(obj),/data-element="水" data-grade="地"/)
  }
  assert.equal(src(row,{empty:true}),blank)
  assert.equal(describe(row,{kind:'傀儡'}).id,'doll')
  assert.equal(describe({名称:'月照貂'},{kind:'功法'}).id,'storm')
  register('灵兽','月照貂',()=>'<path d="M20 20H80V80Z"/>')
  assert.notEqual(src(open),own)
  assert.equal(src(open),src(panel))
  assert.equal(JSON.stringify(state),before)
})

test('键、原型、题名、同类和通用图依次查找，缺少专属图不影响旧的图案描述',()=>{
  const {ref,register}=RemakeIcons
  const pet=ref({种族:'霜隼',名称:'小寒',图标键:'寒羽·冬',品质:'玄',五行:'水'},{kind:'灵兽'})
  assert.equal(describe(pet).id,'bird')
  register('灵兽','小寒','tiger')
  assert.equal(describe(pet).id,'tiger')
  register('灵兽','霜隼','deer')
  assert.equal(describe(pet).id,'deer')
  register('灵兽','寒羽·冬','serpent')
  assert.equal(describe(pet).id,'serpent')
  assert.equal(describe({种族:'未命名'},{kind:'灵兽'}).id,'fox')
  assert.equal(describe({名称:'无名',类型:'未知'}).id,'bag')
  assert.equal(describe({id:'tiger',rank:'地',element:'火',empty:false}).id,'tiger')
  assert.throws(()=>register('灵兽','小寒','不存在的图案'),/未知/)
  assert.equal(describe({kind:'灵兽',name:'小寒'}).id,'tiger')
  for(const kind of ['装备','物品','傀儡','典籍','配方','功法']){
    const pointer=ref({名称:'照夜'},{kind})
    const old=describe(pointer)
    assert.notEqual(old.id,'dial')
    register(kind,'照夜','dial')
    assert.equal(describe(old).id,'dial')
    assert.equal(describe(pointer).id,'dial')
  }
})

test('九尾天狐专属画、通用白狐和回春木偶在每种五行与品阶都有完整图案',()=>{
  const forms=[{kind:'灵兽',prototypeName:'九尾天狐'},{kind:'灵兽'},{kind:'傀儡'}]
  const images=new Set()
  for(const obj of forms)for(const element of elements)for(const rank of ['凡','黄','玄','地','天']){
    const svg=graphic(obj,{element,rank})
    verifyGraphic(svg)
    for(const [,id] of svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g))assert.ok(svg.includes('id="'+id+'"'),id)
    images.add(svg)
  }
  assert.equal(images.size,90)
})

test('图鉴的尸体图适用于战场遗骸和入包后的完整素材，普通材料与装备不受影响',()=>{
  const {entries,ref}=RemakeIcons
  assert.ok(entries().some(x=>x.kind==='物品'&&x.name==='尸体'))
  const body={名称:'霜隼的尸体',类型:'素材',品质:'地',五行精华:{水:10}}
  const picture=src({kind:'物品',name:'尸体',element:'水',rank:'地'})
  for(const 类别 of ['尸体','遗骸']){
    const row={类别,名称:body.名称,素材:body}
    assert.equal(describe({类别}).id,'corpse')
    assert.equal(src(row),picture)
    assert.equal(src(ref(row)),picture)
    assert.equal(src({...row,名称:'无名者',素材:{...body,名称:'无名者'}}),picture)
  }
  assert.equal(src(body),picture)
  assert.equal(describe({类别:'物品',名称:body.名称}).id,'corpse')
  assert.equal(describe({类型:'素材',名称:'寒潭鳞片'}).id,'herb')
  assert.equal(describe({类型:'素材',名称:'霜隼的尸体·羽毛'}).id,'herb')
  assert.equal(describe({类别:'装备',类型:'武器',名称:'尸体'}).id,'jian')
})

test('TT 商品和战场遗留按当次快照查图，更新拾取数量后仍沿用同一引用',async()=>{
  const {renderProseWithBattlePanels}=await import('./cultivation-remake/src/host-tt.mjs')
  const {刷新遗留}=await import('./cultivation-remake/lib/inventory/loot-panel.mjs')
  const item={名称:'澄心丹',类型:'消耗品',形式:'丹药',品质:'黄',五行精华:{水:9,火:1}}
  const remains={名称:'寒潭灵鲤的尸体',类型:'素材',品质:'地',五行精华:{金:10}}
  const loot={type:'loot',id:'abc',位置:'雪谷',条目:[
    {ref:'1',类别:'遗骸',名称:remains.名称,称呼:'山谷',数量:2,素材:remains},
    {ref:'2',类别:'灵石',名称:'灵石',数量:20,称呼:'山谷'}
  ]}
  const panels={1:{type:'items',data:{标题:'药铺',条目:[{定义:item,剩余:2,意图:'购买',ref:'e1'}]}},
    2:{type:'battle',title:'交锋',summary:'已结束',loot}}
  const before=JSON.stringify(panels)
  const el={}
  renderProseWithBattlePanels(el,'<panel id="1"/><panel id="2"/>','',3,panels)
  assert.equal(el.innerHTML.match(/class="rm-item-art"/g)?.length,3)
  for(const def of [item,remains,{kind:'灵石'}])assert.ok(el.innerHTML.includes(src(def)))
  assert.ok(el.innerHTML.includes('data-item-ref="e1"'))
  const next={firstElementChild:{querySelector:()=>null}}
  const card={dataset:{lootId:loot.id},ownerDocument:{createElement:()=>next},replaceWith:()=>{}}
  刷新遗留({querySelectorAll:()=>[card]},[loot],{展示已取:{1:1}},()=>null,icon)
  assert.ok(next.innerHTML.includes(src(remains)))
  assert.match(next.innerHTML,/×1/)
  assert.equal(JSON.stringify(panels),before)
})

test('同一配方在展示定义和典籍列表都按配方查图，摘要不借其他物品的属性',()=>{
  const book={类型:'典籍',名称:'灵香方',内容:{配方ID:'r1'},品质:'地'}
  assert.equal(describe(book).kind,'配方')
  assert.equal(src(book),src({kind:'配方',name:book.名称,rank:'地'}))
  assert.equal(describe({类别:'物品',名称:'灵香方'}).element,'无')
})

test('器灵 SVG 绑定共享引用，补图原位更新且不改动动画坐标',()=>{
  const {bindImage,register,refresh}=RemakeIcons
  const attrs={x:16,y:16}
  const image={localName:'image',dataset:{},getAttribute:k=>attrs[k],setAttribute:(k,v)=>{attrs[k]=v}}
  const def={类型:'武器',子类:'刀剑',名称:'参商双刃',五行:'金',品质:'玄'}
  bindImage(image,def,{kind:'装备'})
  assert.equal(attrs.href,src(def))
  register('装备',def.名称,'split-light')
  refresh({querySelectorAll:selector=>selector.includes('image[')?[image]:[]})
  assert.equal(attrs.href,src(def))
  assert.equal(image.dataset.form,'split-light')
  assert.equal(image.dataset.grade,'玄')
  assert.equal(attrs.x,16)
  assert.equal(attrs.y,16)
})

test('带兵器模板的穿戴件按实际部位绘图，已有专属名称优先',()=>{
  for(const [类型,id] of [['足部','boots'],['下装','skirt'],['袜装','hose'],['武器','jian']]){
    assert.equal(describe({类型,子类:'刀剑',名称:'无名定制'}).id,id)
  }
  assert.equal(describe({类型:'足部',子类:'刀剑',名称:'踏雪穿云'}).id,'heel')
  assert.equal(describe({类型:'足部',子类:'常服',名称:'星纹高跟鞋'}).id,'heel')
})
