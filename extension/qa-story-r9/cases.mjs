import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import * as A from '../qa-story-r6/stories.mjs'
import * as H from '../qa-story-r3/host.mjs'
import * as X from '../qa-live/fixtures.mjs'
import {pinReference} from '../cultivation-remake/src/snapshot.mjs'
import {bundled} from '../cultivation-remake/src/bundled.mjs'
import {readMemoryBranch} from '../cultivation-remake/lib/memory/branch.mjs'
import {fileURLToPath} from 'node:url'

export const source=fileURLToPath(new URL('.',import.meta.url))
assert.equal(bundled.manifest.releaseId,'official/a4f96ca52243ab7568ef87513e93c20e9331e3ff667719ab8ebc799a6bf90ff9')
pinReference(Object.freeze(H.data),bundled.manifest)
export const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')

const old=name=>JSON.parse(fs.readFileSync(join(source,'old-'+name+'.json')))
export const orders=Object.fromEntries(['share','start','truce','reveal','whisper','gu','onlooker','brew'].map(n=>[n,old(n).order]))
Object.assign(orders,{
  nickname:'我问许砚：“我报过了名字，你呢？平时熟人都怎么喊你？”许砚愿意告诉我他的小名，亲口介绍自己叫小砚。我点点头。',
  alias:'我问许砚：“你希望我以后怎么称呼你？”许砚放下算盘，亲口对我说：“我叫小砚，以后就这么叫我吧。”我应下了。',
  bind:'我只对周砚用一次问心蛊，林弦仍在一旁晾药。结契后，我命令周砚把草绳盘好放在檐下。等他做完，我问他：“这绳子适合捆行李吗？你照自己的想法说。”',
  measure:'我在静室按碧海修为丹的丹方用两仪合道炉炼一炉。用漏刻记着开炉到收炉的用时，按一时辰等于两小时来算。收炉当场清点成丹和剩下的药材，不再另做别的事。',
  address:'我照他刚才教的称呼喊了一声“小砚”，问他还记不记得我叫什么。我站在原地听他回答。',
  strike:'我现在和林弦只切磋一轮。我主动攻击林弦，以徒手近身出招，打完这一轮后就等我的下一步指令。',
  listener:'我快走两步跟上厉无常，问他：“刚才我和韩姑娘在后边嘀咕，你听到什么了吗？”我没有再提暗号，等他回答。韩映雪也跟了上来。'
})
export const parents={nickname:'share',alias:'share',address:'alias',strike:'start',truce:'strike',listener:'whisper',onlooker:'bind'}
const seeds={share:['field','follow'],start:['ring','explain','spar'],whisper:['quiet','reply']}
export async function replay(name,f,d,override){
  const a=d.requests
  let i=0
  const result=await run(name,f,q=>{
    const rec=a[i++]
    assert.ok(rec)
    if(rec.stage==='write')return X.scripted([['prose',d.raw]],A.presets)(q)
    const tool_calls=rec.calls.map(({tool,args,invalidArguments,invalid},j)=>({id:'r9_'+i+'_'+j,type:'function',function:{name:tool,arguments:invalidArguments||invalid?'{' : JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:rec.nonterminal??null,tool_calls}}]}
  },A.presets,override)
  assert.equal(i,a.length)
  return result
}
export async function frame(name){
  if(name==='measure')return A.frame('furnace')
  if(name==='bind')return A.frame('gu')
  if(!seeds[name])return A.frame(name==='brew'?'furnace':name)
  let f=await A.frame(seeds[name][0])
  for(const k of seeds[name]){
    const d=old(k)
    const r=await replay(k,f,d,d.order)
    assert.ok(r.next&&r.evidence.row.ok,k+': '+r.evidence.row.failure)
    f=r.next
  }
  return f
}
const time=s=>s.时间
const person=s=>Object.fromEntries(Object.entries(s.人物).map(([name,p])=>[name,{id:p.人物ID,old:p.npc信息?.曾用称呼,
  nickname:p.npc信息?.称呼,relation:p.npc信息?.关系,affinity:p.npc信息?.好感度,dead:p.已故??p.npc信息?.已故,
  progress:p.修炼进度?.修炼进度,loss:p.资源池?.气血损失,effects:p.资源池?.常规状态?.map(x=>x.名称),formula:p.技艺?.炼丹?.炼丹}]))
function state(f){
  const v=f.chat.at(-1)?.variables?.[f.chat.at(-1)?.swipe_id??0],s=v?.stat_data??H.snapshot(f),p=s.人物[s.玩家名??'沈青舟']
  return {time:time(s),battle:!!s.战况,round:s.战况?.已过轮数,formation:s.战况?.阵法,actors:s.战况?.参战,selected:f.chat.at(-1)?.swipe_id??0,reports:Object.values(v?.remake_meta?.panels??{}).filter(x=>x.type==='battle').map(x=>x.rounds),pools:Object.fromEntries(Object.entries(s.人物).map(([k,r])=>[k,r.资源池])),player:s.玩家名,place:s.地点?.具体地点,node:s.地点?.节点,at:s.presentNpcIds,people:person(s),relic:s.天地灵宝,
    archive:readMemoryBranch(f.chat).archive.events.slice(-6).map(({id,summary,knownBy,note})=>({id,summary,knownBy,note})),
    bag:sha(p?.持有??{}),...(!s.人物.厉无常&&s.人物.韩映雪?{oldMark:JSON.stringify(s).includes('旧档独有的朱砂痣')}:{}),
    ...(s.天地灵宝?.标识==='furnace'?{skills:p.技艺,inventory:Object.entries(p.持有.物品).map(([k,count])=>[k,s.物品库[k]?.名称,count])}:{})}
}
export async function run(name,f,send,models=A.presets,order=orders[name]){
  const before=state(f)
  const history=f.chat.map(t=>[t.mes,t.swipe_id,t.swipes,t.variables?.map(v=>v.remake_meta?.statHash)])
  const battles=[],visibility=[]
  const result=await A.run(name,f,(q,stream)=>{
    const last=q.body.messages.at(-1)
    if(last?.role==='tool'){
      try{
        const a=JSON.parse(last.content)
        if(Number.isInteger(a.roundsSettled)&&a.panelId)battles.push(a)
      }catch{}
    }
    const message=q.body.messages.map(m=>m.content??'').join('\n')
    visibility.push({provider:q.provider,lines:message.split('\n').filter(x=>/共同经历|此前公开资料|青灯两盏|小砚|未拒绝命令|称呼.*许砚/.test(x)).map(x=>x.slice(0,210)).slice(-10)})
    return send(q,stream)
  },models,order)
  const e=result.evidence
  e.from=parents[name]
  e.initial=before
  e.battles=battles
  e.visibility=visibility
  if(result.next){
    const chat=result.next.chat
    e.cold=state(result.next)
    e.oldTextUnchanged=history.every(([m,i,sw],n)=>m===chat[n].mes&&i===chat[n].swipe_id&&sha(sw??null)===sha(chat[n].swipes??null))
    e.oldHashesUnchanged=history.every((h,n)=>sha(h[3]??null)===sha(chat[n].variables?.map(v=>v.remake_meta?.statHash)??null))
  }
  return result
}
