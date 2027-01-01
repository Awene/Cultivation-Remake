// Continue copies of the TT records in the Node harness. Nothing is written to the portable app.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {select,story,hand,settle,han,li} from '../qa-live/fixtures.mjs'
export async function continueCopy(root,item,source){
  process.env.REMAKE_B_PACK=join(root,'packs/tt')
  process.env.REMAKE_B_FIXTURES=join(root,'offline/extension/qa-gameplay')
  globalThis.fetch=()=>assert.fail('offline only')
  const {play}=await import(pathToFileURL(join(process.env.REMAKE_B_FIXTURES,'host.mjs')))
  const {readMemoryBranch}=await import(pathToFileURL(join(process.env.REMAKE_B_PACK,'cultivation-remake/lib/memory/branch.mjs')))
  const ring=item.kind==='ring'
  const branches=[]
  for(const swipe of ring?[0,1]:[0]){
    const chat=structuredClone(source),last=chat.at(-1)
    if(swipe){last.swipe_id=swipe;last.mes=last.swipes[swipe]}
    const archive=readMemoryBranch(chat).archive
    const order=ring?'我问林弦，她刚才看见了什么。':item.kind==='battle'?'我仍不出手，只看场中形势，不推进下一轮。':'我不下命令，安静听听对方自己的打算。'
    const line=ring?'林弦答道：“我只瞧见竹匾翻过来了。”':item.kind==='battle'?'你留意眼前的阵势。':item.kind==='command'?'韩映雪谈起自己的剑法。':'厉无常自行谈起赶路的打算。'
    const h=hand(ring?[item.other]:[han,li])
    if(ring)h[1].refs.events=archive.events.map(e=>({id:e.id,audience:[item.other],mode:'summary'}))
    if(!item.ok){
      let requests=0
      await assert.rejects(play({chat,order},()=>{requests++;assert.fail('pending bypass')}),{code:'MISSING_TURN_STATE'})
      assert.equal(requests,0)
      branches.push({status:'MISSING_TURN_STATE',requests})
      continue
    }
    const r=await play({chat,order},[select(),h,story(line),settle()])
    const status=r.result.status??r.result.result?.status
    assert.equal(status,'COMMITTED',item.name)
    assert.equal(r.meta.verdict,'OK')
    assert.equal(r.step,2)
    assert.equal(r.chat.length,chat.length+2)
    const plan=r.log.find(x=>x.stage==='plan').messages.map(x=>x.content).join('\n')
    const expected=item.queue.at(-1)[1].memoryOps.addEvents.slice(swipe)
    for(const {summary} of expected){
      assert.ok(plan.includes(summary),item.name)
      assert.ok(r.events.some(x=>x.summary===summary))
      assert.ok(r.next.includes(summary))
    }
    if(ring){
      const known=r.events.map(x=>x.knownBy)
      assert.deepEqual(known,expected.map(x=>x.knownBy))
      const scoped=r.brief.split('\n').filter(x=>x.includes('仅限林弦调用'))
      assert.ok(scoped.some(x=>x.includes('只看见空竹匾')))
      assert.ok(!scoped.some(x=>x.includes('隐身')))
      if(swipe)assert.ok(!plan.includes(item.claim))
    }else if(item.kind==='battle'){
      assert.equal(r.after.战况.已过轮数,1)
      assert.equal(Object.keys(r.after.战况.阵法??{}).length,Number(item.formed))
    }else{
      assert.equal(r.after.天地灵宝.受蛊人,item.kind==='gu'?li:han)
    }
    branches.push({swipe,status,saves:r.step,events:r.events.length})
  }
  return branches
}
