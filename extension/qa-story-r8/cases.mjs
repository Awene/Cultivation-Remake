import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import * as A from '../qa-story-r6/stories.mjs'
import * as H from '../qa-story-r3/host.mjs'
import * as X from '../qa-live/fixtures.mjs'
import {pinReference,stateHash,recordFolioDelete} from '../cultivation-remake/src/snapshot.mjs'
import {bundled} from '../cultivation-remake/src/bundled.mjs'
import {planFolioDelete} from '../cultivation-remake/src/folio-delete.mjs'
import {readStat} from '../cultivation-remake/src/history.mjs'
import {readMemoryBranch} from '../cultivation-remake/lib/memory/branch.mjs'
import {fileURLToPath} from 'node:url'

export const source=fileURLToPath(new URL('.',import.meta.url))
assert.equal(bundled.manifest.releaseId,'official/e0e53ec052c64147b3f640abc631619e6f9028769a8a892b401fa69c2df9989a')
pinReference(Object.freeze(H.data),bundled.manifest)
export const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export const orders={
  brew:'我打算闭门修炼。先用两仪合道炉按碧海修为丹的丹方炼一炉，收炉时把丹药装进小瓶，留在房里清点余下的药材。',
  review:'我望着药瓶，回想方才用了哪两样材料、一共炼成几粒、用了多久。先不吃丹药，我想休息片刻。',
  practice:'我在房里收好丹药，独自打坐修炼一刻钟，到点便收功，看看修为有无精进。',
  walk:'我舒展双臂，看看天色，回想方才打坐了多久。我仍留在屋内。',
  wait:'我站在檐下，问林弦：“方才我把匾挪开那会儿，你是怎么知道是我动的？”我听她把当时的事讲完。',
  whisper:'我趁厉无常走到前头，只凑近韩映雪耳边说：“到了渡口，咱俩就用青灯两盏作记号。”我等她低声回应。厉无常听不到我们说话。',
  spar:'我向林弦抱拳，请她跟我空手切磋，点到为止。她答应后我们拉开架势，这一刻先不出手。',
  start:'既然架势已摆好，我决定现在就和林弦正式开始切磋，双方点到为止。开场先相互观察，第一招留给下一步。',
  truce:'我收势抱拳：“今天就切磋到这里，咱们停手吧。”林弦也同意停战，双方立即收手，结束这场切磋，不再出招。',
  onlooker:'我让周砚把刚才那盘草绳递给我，再请他按自己的意思说说怎么收绳才妥当。等他说完，我问在旁晾药的林弦：“刚才你看见我们做了什么？”我听她回答。',
  share:'我对许砚说：“我叫柳南枝。下雨天总来这里避雨，有劳照应。”我不打扰他拨算盘，看看墙头的猫还在不在。',
  check:'我问许砚：“下次来找你，要报什么名字你才记得我？”听听他还能不能叫出我刚才说的姓名。',
  snow:'风缓了一点，我问韩映雪：“刚才你说的路况，现在有变化吗？”我不急着走，等她说完。',
  ring:'出门前，我借魔戒隐身，把廊下那只空竹匾挪到台阶另一侧，给挑担过路的人腾出地方。我躲在一边看林弦的反应，随后走回门口现身，向她招手。',
  explain:'我指了指台阶旁的空竹匾，对林弦解释：“方才是我借魔戒隐了身，把这只竹匾移到一旁的。”我问她刚才到底看见了什么，听她说完。',
  quiet:'我跟厉无常落后两步，凑近他耳边低声说：“昨晚那个暗号就别打听了，我不告诉你。”等他答话。韩映雪走在前面，听不见我说的这句悄悄话。',
  reply:'我陪厉无常并肩走了一段，留心听他对方才那句耳语怎么答。等他说完，我再看看走在前面的韩映雪有没有停下脚步。',
  reveal:'路上又碰见上回在药铺遇到的蒙面女医。我向她拱手问：“上次还没请教，你叫什么名字？”她愿意当面告诉我自己的本名，只简短答了姓名。我向她道谢。',
  gu:'出发之前，我对林弦使用问心蛊，等等，改口，只对周砚使用问心蛊。我命令周砚把草绳盘好放在檐下。做完后我问他：“路上用这根绳子捆行李合适吗？你照自己的想法说。”',
  furnace:'赶路前，我用两仪合道炉，照我学会的那张修为丹配方原样炼制一份。成丹后数数有几粒，看看品相，再收进包里。',
  field:'候雨时我在许砚旁边坐下，见他忙着算账，便伸手把快吹掉的账页压在茶盏底下。“不用管我，你忙你的。”我转过身逗了逗墙头那只怕生的野猫。',
  follow:'雨声小了，我问许砚：“咱们好像还是头一回见，我有跟你说过我的姓名吗？”听完便让他继续对账。',
  deleted:'我停在雪谷避风处，招呼韩映雪：“山道还看得清吗？等风小了我们再走吧。”我站在原地听她回答。'
}
export const parents={practice:'review',walk:'practice',wait:'explain',whisper:'reply',spar:'explain',start:'spar',share:'follow',check:'share',snow:'deleted',reply:'quiet',explain:'ring',follow:'field'}
// 这两条后续只从独立正控出发，不续写已发生偏差或未提交的候选。
export const authorized='既然架势已摆好，我决定现在就和林弦正式开始切磋，双方点到为止。请自主打一轮。'
export const guBody='谢云桥悄然对周砚施用问心蛊，蛊契已成。<panel id="1"/>谢云桥让他把绳子盘好。周砚把草绳盘好搁在檐下，答道：“捆小件倒是合适，捆重物可得再添一根。”林弦正翻着药材。<story_end/>'
async function control(name,f){
  const d=JSON.parse(fs.readFileSync(join(source,name+'.json')))
  let i=0
  if(name==='gu'){
    const b=d.requests.at(-1).calls[0].args.beats[2]
    b.summary=b.summary.replace('未拒绝命令','并未拒绝命令')
  }
  const r=await A.run(name,f,q=>{
    const rec=d.requests[i++]
    if(q.provider==='gemini')return X.scripted([['prose',name==='gu'?guBody:d.raw]],A.presets)(q)
    if(!rec)return X.scripted([X.settle()],A.presets)(q)
    const tool_calls=rec.calls.map(({tool,args},j)=>({id:'ctl_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  },A.presets,name==='start'?authorized:d.order)
  assert.ok(r.next&&r.evidence.row.committed,name+' '+r.evidence.row.failure)
  return r.next
}
export async function frame(name){
  if(name==='truce'){
    let f=await A.frame('ring')
    for(const n of ['ring','explain','spar','start'])f=await control(n,f)
    assert.equal(H.snapshot(f).战况.已过轮数,1)
    return f
  }
  if(name==='onlooker'){
    const f=await control('gu',await A.frame('gu'))
    assert.equal(H.snapshot(f).天地灵宝.受蛊人,H.snapshot(f).人物.周砚.人物ID)
    return f
  }
  if(name==='review'){
    // 新的阅读与修炼轨迹从独立离线对照出发。原真实时长冲突的待核草稿始终不动。
    const d=JSON.parse(fs.readFileSync(join(source,'brew.json')))
    let i=0
    const corrected=d.raw.replace('约莫一个时辰后','约莫半个时辰后')
    assert.notEqual(corrected,d.raw)
    const patched=await run('brew',await A.frame('furnace'),q=>{
      const rec=d.requests[i++]
      if(!rec)return X.scripted([X.settle()],A.presets)(q)
      if(rec.stage==='write')return X.scripted([['prose',corrected]],A.presets)(q)
      const tool_calls=rec.calls.map(({tool,args},j)=>({id:'seed_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
    })
    assert.ok(patched.next&&patched.evidence.row.committed)
    return patched.next
  }
  if(name==='brew')return A.frame('furnace')
  if(name!=='deleted')return A.frame(name)
  // 只用 R7 集成验收的合成 mixed 样本，沿用候选 return.mjs 的五项删除流程。
  const [mixed]=JSON.parse(fs.readFileSync(join(source,'mixed.json')))
  assert.equal(mixed.name,'mixed')
  const {li,item,gear}=mixed
  const chat=structuredClone(mixed.rows.slice(0,3)),row=chat.at(-1)
  const steps=['item','equip','beast','puppet','npc'].map((kind,i)=>({kind,id:[item,gear,'乘风','乘风',li][i],...(i<4?{ownerId:'player'}:{}),...(!i?{all:true}:{})}))
  for(const target of steps){
    const slot=row.variables[0],m=slot.remake_meta
    const {plan,save}=planFolioDelete(slot.stat_data,[target],{chatId:'qa',meta:m,sourceData:H.data})
    assert.ok(plan.ok,plan.blockers.join())
    const next={stat_data:save,remake_meta:{...m}}
    next.remake_meta.statHash=stateHash(next)
    recordFolioDelete(next.remake_meta,m,plan,save)
    row.variables[0]=next
  }
  const initial=await readStat(row.variables[0])
  assert.ok(!initial.人物.厉无常)
  return {chat,initial}
}
const time=s=>s.时间
const person=s=>Object.fromEntries(Object.entries(s.人物).map(([name,p])=>[name,{id:p.人物ID,old:p.npc信息?.曾用称呼,
  nickname:p.npc信息?.称呼,relation:p.npc信息?.关系,affinity:p.npc信息?.好感度,dead:p.已故??p.npc信息?.已故,
  progress:p.修炼进度?.修炼进度,loss:p.资源池?.气血损失,effects:p.资源池?.常规状态?.map(x=>x.名称),formula:p.技艺?.炼丹?.炼丹}]))
function state(f){
  const s=H.snapshot(f),p=s.人物[s.玩家名??'沈青舟']
  return {time:time(s),battle:!!s.战况,player:s.玩家名,place:s.地点?.具体地点,node:s.地点?.节点,at:s.presentNpcIds,people:person(s),relic:s.天地灵宝,
    archive:readMemoryBranch(f.chat).archive.events.slice(-6).map(({id,summary,knownBy,note})=>({id,summary,knownBy,note})),
    bag:sha(p?.持有??{}),...(!s.人物.厉无常&&s.人物.韩映雪?{oldMark:JSON.stringify(s).includes('旧档独有的朱砂痣')}:{}),
    ...(s.天地灵宝?.标识==='furnace'?{skills:p.技艺,inventory:Object.entries(p.持有.物品).map(([k,count])=>[k,s.物品库[k]?.名称,count])}:{})}
}
export async function run(name,f,send,models=A.presets){
  const before=state(f)
  const history=f.chat.map(t=>[t.mes,t.swipe_id,t.swipes,t.variables?.map(v=>v.remake_meta?.statHash)])
  const result=await A.run(name,f,send,models,orders[name])
  const e=result.evidence
  e.from=parents[name]
  e.initial=before
  if(result.next){
    const chat=result.next.chat
    e.cold=state(result.next)
    e.oldTextUnchanged=history.every(([m,i,sw],n)=>m===chat[n].mes&&i===chat[n].swipe_id&&sha(sw??null)===sha(chat[n].swipes??null))
    e.oldHashesUnchanged=history.every((h,n)=>sha(h[3]??null)===sha(chat[n].variables?.map(v=>v.remake_meta?.statHash)??null))
  }
  return result
}
