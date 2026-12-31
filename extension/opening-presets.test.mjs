// 仅模拟开局模块使用的 DOM 接口和 TT 回调，不启动酒馆，不调用模型。
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {choiceVersion,presetChoices,degree} from './cultivation-remake/ui/opening/choices.mjs'

test('内置预设和读档完整刷新确认页，直到手动确认发送才调用酒馆',async t=>{
  const keys=['RemakeTheme','document','window','location','devicePixelRatio','matchMedia','Image','ResizeObserver','fetch']
  const previous=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k))
  t.after(()=>keys.forEach((k,i)=>{
    if(previous[i])Object.defineProperty(globalThis,k,previous[i])
    else delete globalThis[k]
  }))
  const fields=new Map(), events={}
  const el=id=>{if(!fields.has(id))fields.set(id,{
    // 浏览器的 DOMStringMap 将写入的页码转成字符串，封面翻页按此判断。
    id,dataset:new Proxy({},{set(obj,key,value){obj[key]=String(value);return true}}),style:{setProperty(){},removeProperty(){}},classList:{add(){},toggle(){},remove(){}},getContext:()=>({clearRect(){},setTransform(){}}),
    querySelector:k=>el(id+'/'+k),append(){},addEventListener(){},setAttribute(){},toggleAttribute(){},close(){},showModal(){},clientWidth:900,clientHeight:800
  });return fields.get(id)}
  let submitted
  const doc={getElementById:el,body:el('body'),documentElement:el('html'),querySelector:()=>null,createElement:el,
    addEventListener:(k,f)=>{(events[k]??=[]).push(f)}}
  Object.assign(globalThis,{document:doc,location:{search:'?tt'},devicePixelRatio:1,
   window:{frameElement:{remakeOpening:{card:'示例',start:s=>{submitted=s}}},addEventListener(){},scrollTo(){}},
   matchMedia:()=>({matches:true,addEventListener(){}}),Image:class{async decode(){}},ResizeObserver:class{observe(){}},
   fetch:async path=>({json:async()=>JSON.parse(readFileSync(new URL('./cultivation-remake/ui/opening/'+path,import.meta.url)))})})
  await import('./cultivation-remake/ui/opening/opening.mjs')
  function press(a,v=''){events.click.at(-1)({target:{closest:()=>({dataset:{a,v:String(v)}})}})}
  await t.test('从难度页前后翻动，页码、标题和根基表单同步切换',()=>{
    press('next')
    for(let i=0;i<2;i++){
      assert.equal(+el('book').dataset.step,2)
      assert.match(el('heading').innerHTML,/选择难度/)
      assert.match(el('fields').innerHTML,/class="levels"/)
      press('turn',1)
      assert.equal(+el('book').dataset.step,3)
      assert.match(el('heading').innerHTML,/先天根基/)
      const html=el('fields').innerHTML
      assert.match(html,/data-k="race"/)
      assert.match(html,/class="roots"/)
      assert.match(html,/class="physique"/)
      assert.doesNotMatch(html,/class="levels"/)
      press('turn',-1)
    }
  })
  function expect(s){
    assert.equal(+el('book').dataset.step,10)
    assert.ok(el('heading').innerHTML.includes('确认开局')&&el('heading').innerHTML.includes(degree[s.level][0]))
    assert.ok(el('scene/.overlay').innerHTML.includes(s.name))
    assert.ok(el('fields').innerHTML.includes(s.prose.split('\n')[0]))
    assert.ok(el('foot').innerHTML.includes('确认开篇'))
    assert.equal(submitted,undefined)
  }
  for(const i of [0,1,2]){press('preset',i); expect(presetChoices(i))}
  const existing=el('fields').innerHTML
  const before=RemakeTheme.value
  press('theme')
  assert.equal(doc.documentElement.dataset.theme,before==='light'?'dark':'light')
  RemakeTheme.set(before)
  assert.equal(doc.documentElement.dataset.theme,before)
  assert.equal(el('fields').innerHTML,existing)
  assert.equal(+el('book').dataset.step,10)
  for(const [level] of degree.entries()){
    const selected={...presetChoices(1),level,name:'陆江舟',freeIdentity:'行医',story:2,prose:'一场山雨，满城落花。',relic:'furnace',years:{age:32,look:25,life:130}}
    const text=async()=>JSON.stringify({版本:choiceVersion,选择:selected})
    await el('file').onchange({target:{files:[{text}]}})
    expect(selected)
    if(level===5){press('next'); assert.ok(el('dialog/.glassBody').innerHTML.includes('发送开局设定')); assert.equal(submitted,undefined); press('embark');assert.deepEqual(submitted,selected)}
  }
})
