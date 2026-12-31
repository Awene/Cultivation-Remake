import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import '../../../extension/cultivation-remake/ui/item-icons.mjs'
import {实际精华} from '../../../extension/cultivation-remake/lib/combat/equipment.mjs'
import {估值} from '../../../extension/cultivation-remake/lib/economy/value.mjs'
import {bundle} from './导出.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const {goods,order,revise,layout,pageSize,filter}=runInNewContext(read('清单.js')+'\n展示清单')
const cases=structuredClone(runInNewContext(read('样例.js')+'\n展示样例'))
const rows=id=>goods(cases.find(t=>t.id===id))
const cart=(list,counts)=>new Map(counts.map((n,i)=>[list[i].row.ref,n]))

test('每件的取样价、折损后精华和同槽装备都能从展示时的定义重算',()=>{
  for(const sample of cases){
    for(const panel of sample.panels){
      assert.equal(panel.type,'items')
      assert.ok(panel.data.条目.length<=12&&panel.data.条目.length>=1)
    }
    const list=goods(sample)
    assert.equal(new Set(list.map(t=>t.row.ref)).size,list.length)
    assert.equal(list.length,sample.stock.length)
    for(const {def,row,info} of list){
      if(row.参考价!=null)assert.equal(row.参考价,估值(def,{完整度:row.完整度}).单价)
      if(info.装备)assert.deepEqual(info.实际精华,实际精华({...def,完整度:row.完整度}))
    }
    for(const w of sample.worn){
      assert.ok(list.some(t=>t.def.类型===w.定义.类型))
      assert.deepEqual(w.实际精华,实际精华(w.定义))
    }
  }
})

test('按回执意图与条目数分栏，单种一百份不进入百件布局',()=>{
  const list=rows('ask')
  list[0].row.数量=100
  assert.equal(layout(list).solo,true)
  assert.equal(layout(rows('owner')).mode,'混合')
  for(const [mode,ids] of [['询问',['npc','view3','view12','view100']],['购买',['buy','sale3','sale12','sale100']],['拾取',['pick','find','find12','find100']]]){
    ids.forEach((id,index)=>{
      const items=rows(id),view=layout(items)
      assert.equal(items.length,[1,3,12,100][index])
      assert.equal(view.solo,index===0)
      assert.equal(view.mode,mode)
      assert.equal(view.direct,mode==='询问'||index===0)
      assert.equal(view.large,index===3)
      if(view.large){
        assert.equal(cases.find(c=>c.id===id).panels.length,9)
        assert.ok(pageSize(view,true)<pageSize(view,false))
      }
    })
  }
})

test('九批合看按分类、品阶、五行、词条和预算找物，排序不影响原始清单',()=>{
  const items=rows('sale100')
  for(const t of items){
    t.element=RemakeIcons.ref(t.def).element
    t.keywords=[t.def.名称,t.def.子类,t.info.词条?.flat().join(' ')].join(' ')
  }
  const names=items.map(t=>t.row.ref)
  const result=filter(items,{kind:'装备',rank:'玄',element:items[0].element,search:'沧浪 刀剑'})
  assert.equal(result.list[0],items[0])
  assert.ok(filter(items,{search:items[0].info.词条[0][0]}).list.includes(items[0]))
  const cheap=filter(items,{budget:9832,sort:'asc'}).list
  assert.ok(cheap.length&&cheap.length<100)
  assert.ok(cheap.every((t,i)=>t.row.报价<=9832&&(!i||t.row.报价>=cheap[i-1].row.报价)))
  assert.deepEqual(items.map(t=>t.row.ref),names)
  const selected=new Map([[items[0].row.ref,1],[items[99].row.ref,1]])
  const sum=order(items,selected)
  assert.equal(sum.total,items[0].row.报价+items[99].row.报价)
  assert.equal(sum.lines[1].marker,'【展示 '+items[99].row.ref+'】')
})

test('按 ref 区分同名物品，零报价照算，待议价、询问和拾取不占购买小计',()=>{
  const list=rows('mixed')
  const {lines,total,priced,pending}=order(list,cart(list,[2,2,3,1,2]))
  assert.equal(total,63)
  assert.equal(priced,2)
  assert.equal(pending,1)
  assert.equal(lines[1].price,0)
  assert.equal(lines[0].item.def.名称,lines[2].item.def.名称)
  assert.notEqual(lines[0].marker,lines[2].marker)
  assert.match(lines[3].text,/询问「半枚铜符」的详情/)
  assert.match(lines[4].text,/拾取「枯藤」2 份/)
})

test('单件询问使用索引原样例，不能按参考价买入或选多份',()=>{
  const list=rows('ask')
  const a=order(list,cart(list,[1]))
  assert.equal(a.lines[0].text,'我想询问「青芝叶」的详情【展示 展60db507d1a0b0237-1】。')
  assert.equal(a.priced,0)
  assert.throws(()=>order(list,cart(list,[2])),/可选数量/)
})

test('旧楼按当时数量展示，选量按本分支已取与保留项限制',()=>{
  const list=rows('old')
  assert.equal(list[0].row.剩余,5)
  assert.equal(list[0].max,3)
  assert.equal(list[1].lock,'已取完')
  assert.equal(list[2].lock,'已过期')
  assert.equal(list[3].max,1)
  for(const counts of [[4],[1,1],[1,0,1],[-1],[1.2]])assert.throws(()=>order(list,cart(list,counts)),/可选数量/)
  assert.equal(order(list,cart(list,[3])).total,165)
})

test('变更数量、重复写入和撤回只动原样意向，尊重玩家改写与原有换行',()=>{
  const list=rows('shop'),base='掌柜，借我一看。\n'
  const first=order(list,cart(list,[1,0,0,0,2])).lines
  const a=revise(base,[],first)
  assert.equal(revise(a.value,a.written,first).value,a.value)
  const b=revise(a.value,a.written,order(list,cart(list,[0,0,0,0,3])).lines)
  assert.equal(b.value.includes('寒渊剑'),false)
  assert.match(b.value,/愈伤丹」3 份/)
  assert.equal(revise(b.value,b.written,[]).value,base)
  const edited=b.value.replace('购买','赊购')+'\n能便宜些吗？'
  const c=revise(edited,b.written,first)
  assert.equal(c.skipped,1)
  assert.equal(revise(c.value,c.written,[]).value,edited)
})

test('导出单文件保留日夜入口、五行图鉴和本地画稿',()=>{
  const html=bundle()
  assert.doesNotMatch(html,/<script[^>]+ src=|<link rel="stylesheet"|url\(["']?\.\.\//)
  assert.match(html,/<script data-remake-preview>/)
  assert.match(html,/data:image\/webp;base64,/)
  assert.match(html,/data:image\/png;base64,/)
  assert.ok(html.indexOf('function ref(value')<html.indexOf('const 展示样例'))
})
