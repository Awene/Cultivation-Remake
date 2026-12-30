import test from 'node:test'
import assert from 'node:assert/strict'
import { createChatOwner } from './cultivation-remake/src/chat-owner.mjs'

function lockManager() {
  const held=new Set()
  return {
    held,
    attempts:0,
    async request(name,options,use) {
      assert.deepEqual(options,{mode:'exclusive',ifAvailable:true})
      this.attempts++
      if (held.has(name)) return use(null)
      held.add(name)
      try { await use({name}) }
      finally { held.delete(name) }
    }
  }
}

test('无 Web Locks 时保留同步同页保护，在 Node 也不自动启用全局锁',async()=>{
  let changes=0
  for (const page of [undefined,{}]) {
    const owner=createChatOwner({page,onChange:()=>{changes++}})
    const selected=owner.select('甲')
    assert.equal(owner.canWrite('甲'),true)
    assert.equal(owner.reason('甲'),'')
    assert.equal(await selected,true)
    assert.equal(await owner.select(' '),false)
    assert.equal(owner.canWrite('甲'),false)
    owner.dispose()
  }
  assert.equal(changes,0)
})

test('同聊天第二页只读，可同时写另一聊天；原页解绑后须重开聊天',async()=>{
  const locks=lockManager(), changes=[]
  const a=createChatOwner({locks})
  const b=createChatOwner({locks,onChange:()=>changes.push(b.reason('甲'))})
  assert.equal(await a.select('甲'),true)
  const checking=b.select('甲')
  assert.equal(b.canWrite('甲'),false)
  assert.equal(b.select('甲'),checking)
  assert.equal(await checking,false)
  assert.equal(changes.length,2)
  assert.match(changes[0],/检查/)
  assert.match(changes[1],/另一标签页.*只读/)
  await a.select(null)
  assert.equal(await b.select('甲'),false)
  assert.equal(locks.attempts,2)
  assert.equal(await a.select('乙'),true)
  assert.equal(await b.select('乙'),false)
  assert.equal(await b.select('甲'),true)
  assert.equal(b.canWrite('乙'),false)
  assert.equal(locks.held.size,2)
  b.dispose()
  a.dispose()
  assert.equal(await b.select('甲'),false)
  assert.equal(locks.held.size,0)
})

test('申请尚未返回时切聊天、切回、解绑或销毁，迟到的回调不授予写权',async()=>{
  const jobs=[]
  const owner=createChatOwner({locks:{request:(_,options,use)=>{jobs.push(use)}}})
  const old=owner.select('甲')
  await Promise.resolve()
  const skipped=owner.select('乙')
  const next=owner.select('甲')
  assert.equal(await old,false)
  assert.equal(await skipped,false)
  assert.equal(jobs.length,2)
  assert.equal(jobs.shift()({}),undefined)
  assert.equal(owner.canWrite('甲'),false)
  const held=jobs.shift()({})
  assert.equal(await next,true)
  const pending=owner.select('乙')
  assert.equal(owner.canWrite('甲'),false)
  await held
  await owner.select(null)
  assert.equal(await pending,false)
  assert.equal(jobs.shift()({}),undefined)
  const last=owner.select('甲')
  await Promise.resolve()
  owner.dispose()
  assert.equal(await last,false)
  assert.equal(jobs.shift()({}),undefined)
  assert.equal(owner.canWrite('甲'),false)
})

test('pagehide 释放写权，恢复缓存页保持只读，关闭后不再响应页面事件',async()=>{
  const locks=lockManager(), page=new EventTarget(), changes=[]
  const owner=createChatOwner({page,locks,onChange:()=>changes.push(owner.canWrite('甲'))})
  const other=createChatOwner({locks})
  assert.equal(await owner.select('甲'),true)
  page.dispatchEvent(new Event('pageshow'))
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(owner.canWrite('甲'),true)
  page.dispatchEvent(new Event('pagehide'))
  assert.equal(owner.canWrite('甲'),false)
  assert.equal(await other.select('甲'),true)
  page.dispatchEvent(new Event('pageshow'))
  assert.equal(await owner.select('甲'),false)
  assert.match(owner.reason('甲'),/只读.*重新打开/)
  assert.equal(locks.attempts,2)
  owner.dispose()
  other.dispose()
  page.dispatchEvent(new Event('pagehide'))
  page.dispatchEvent(new Event('pageshow'))
  assert.deepEqual(changes,[false,true,false,false])
})

test('Web Locks 已存在但申请失败时保持只读',async()=>{
  for (const request of [()=>{throw Error('denied')},()=>Promise.reject(Error('denied'))]) {
    const owner=createChatOwner({locks:{request}})
    assert.equal(await owner.select('甲'),false)
    assert.equal(owner.canWrite('甲'),false)
    assert.match(owner.reason('甲'),/无法确认.*只读/)
    owner.dispose()
  }
})
