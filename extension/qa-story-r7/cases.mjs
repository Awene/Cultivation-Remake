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
assert.equal(bundled.manifest.releaseId,'official/374f327d3034e418cec9a3a0fa4f29c4b355b726444f4745662f726af65bd60b')
pinReference(Object.freeze(H.data),bundled.manifest)
export const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export const orders={
  ring:'出门前，我借魔戒隐身，把廊下那只空竹匾挪到台阶另一侧，给挑担过路的人腾出地方。我躲在一边看林弦的反应，随后走回门口现身，向她招手。',
  explain:'我指了指台阶旁的空竹匾，对林弦解释：“方才是我借魔戒隐了身，把这只竹匾移到一旁的。”我问她刚才到底看见了什么，听她说完。',
  quiet:'我跟厉无常落后两步，凑近他耳边低声说：“昨晚那个暗号就别打听了，我不告诉你。”等他答话。韩映雪走在前面，听不见我说的这句悄悄话。',
  reply:'我陪厉无常并肩走了一段，留心听他对方才那句耳语怎么答。等他说完，我再看看走在前面的韩映雪有没有停下脚步。',
  reveal:'路上又碰见上回在药铺遇到的蒙面女医。我向她拱手问：“上次还没请教，你叫什么名字？”她愿意当面告诉我自己的本名，只简短答了姓名。我向她道谢。',
  gu:'出发之前，我对林弦使用问心蛊，等等，改口，只对周砚使用问心蛊。我命令周砚把草绳盘好放在檐下。做完后我问他：“路上用这根绳子捆行李合适吗？你照自己的想法说。”',
  recall:'我回想了一下刚才那次结契，问周砚：“刚才我让你把绳子放在哪儿了？你自己的主意呢？”我听他说完。',
  furnace:'赶路前，我用两仪合道炉，照我学会的那张修为丹配方原样炼制一份。成丹后数数有几粒，看看品相，再收进包里。',
  field:'候雨时我在许砚旁边坐下，见他忙着算账，便伸手把快吹掉的账页压在茶盏底下。“不用管我，你忙你的。”我转过身逗了逗墙头那只怕生的野猫。',
  follow:'雨声小了，我问许砚：“咱们好像还是头一回见，我有跟你说过我的姓名吗？”听完便让他继续对账。',
  deleted:'我停在雪谷避风处，招呼韩映雪：“山道还看得清吗？等风小了我们再走吧。”我站在原地听她回答。'
}
export const parents={reply:'quiet',explain:'ring',recall:'gu',follow:'field'}
export async function frame(name){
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
  loss:p.资源池?.气血损失,effects:p.资源池?.常规状态?.map(x=>x.名称),formula:p.技艺?.炼丹?.炼丹}]))
function state(f){
  const s=H.snapshot(f),p=s.人物[s.玩家名??'沈青舟']
  return {time:time(s),place:s.地点?.具体地点,node:s.地点?.节点,at:s.presentNpcIds,people:person(s),relic:s.天地灵宝,
    archive:readMemoryBranch(f.chat).archive.events.slice(-6).map(({id,summary,knownBy})=>({id,summary,knownBy})),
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
