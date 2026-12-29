import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {updateThemeButton} from './cultivation-remake/ui/status/view.mjs'

const code=readFileSync(new URL('./cultivation-remake/ui/theme.js',import.meta.url),'utf8')
const key='cultivation-remake.theme'
function page({store=new Map(),parent,hash='',night=false,blocked=false}={}){
  const events={},dataset={theme:'宿主原色'}
  const system={matches:night,addEventListener:(type,fn)=>{events.system=fn}}
  const env={
    URLSearchParams,location:{hash},console,
    window:{frameElement:parent?{remakeOpening:{theme:parent}}:null},
    document:{documentElement:{dataset},currentScript:{hasAttribute:()=>!!hash}},
    matchMedia:()=>system,
    addEventListener:(type,fn)=>{events[type]=fn},
    localStorage:{
      getItem(k){if(blocked)throw Error('拒绝读');return store.get(k)},
      setItem(k,v){if(blocked)throw Error('拒绝写');store.set(k,v)}
    }
  }
  runInNewContext(code,env)
  return {theme:env.RemakeTheme,events,dataset,system}
}

test('默认跟随系统，手动设置后在同页、其他标签和重开时一致，不改 TT 原主题',()=>{
  const store=new Map(),a=page({store}),b=page({store})
  assert.equal(a.theme.value,'light')
  a.system.matches=true
  a.events.system()
  assert.equal(a.theme.value,'dark')
  assert.equal(store.size,0)
  a.theme.toggle()
  assert.equal(store.get(key),'light')
  a.system.matches=false
  a.events.system()
  a.system.matches=true
  a.events.system()
  assert.equal(a.theme.dark,false)
  a.theme.set('dark')
  b.events.storage({key})
  assert.equal(b.dataset.remakeTheme,'dark')
  assert.equal(b.dataset.theme,'宿主原色')
  assert.equal(page({store,hash:'#night=0'}).theme.dark,true)
  b.theme.toggle()
  a.events.storage({key})
  assert.equal(a.dataset.remakeTheme,'light')
  a.theme.set('无效')
  assert.equal(store.get(key),'light')
})

test('开局 iframe 与酒馆共用显示偏好，存储禁用时仍双向同步，关闭后释放监听',()=>{
  const host=page({blocked:true}),frame=page({parent:host.theme,blocked:true})
  assert.equal(host.theme,frame.theme)
  const values=[]
  const close=frame.theme.subscribe(value=>values.push(value))
  host.theme.toggle()
  frame.theme.toggle()
  host.theme.set('light')
  close()
  host.theme.toggle()
  assert.deepEqual(values,[false,true,false])
  assert.equal(host.dataset.remakeTheme,'dark')
})

test('沿用旧开局选择，未设置时兼容试阅链接，链接本身不会覆盖其它页面',()=>{
  const store=new Map()
  assert.equal(page({store,hash:'#theme=dark'}).theme.dark,true)
  assert.equal(page({store,hash:'#night=1'}).theme.dark,true)
  assert.equal(store.size,0)
  store.set('remake-moon-opening-theme','dark')
  const a=page({store})
  assert.equal(a.theme.dark,true)
  a.theme.toggle()
  assert.equal(page({store}).theme.dark,false)
})

test('切换日夜只替换状态栏图标与提示，保留原按钮及展开内容',()=>{
  const button={setAttribute(k,v){this[k]=v}}
  const box={querySelector:q=>q==='[data-action="theme"]'?button:null}
  updateThemeButton(box,false)
  assert.equal(button['aria-label'],'切换到夜间')
  const moon=button.innerHTML
  updateThemeButton(box,true)
  assert.equal(button['aria-label'],'切换到日间')
  assert.notEqual(button.innerHTML,moon)
  assert.equal(box.innerHTML,undefined)
})
