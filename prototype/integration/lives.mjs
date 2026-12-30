// S7 合成分支。这里只验证已经确认的身份隔离，不定义正式继承表。
import {openBackup} from '../../extension/cultivation-remake/src/backup-file.mjs'
import {validateBackupChat} from '../../extension/cultivation-remake/src/backup-graph.mjs'
import {buildOpening} from '../../extension/cultivation-remake/src/opening-state.mjs'
import {已故,轮回快照} from '../../extension/cultivation-remake/src/reincarnation.mjs'
import {readStat} from '../../extension/cultivation-remake/src/history.mjs'
import {decodeStat} from '../../extension/cultivation-remake/src/save-codec.mjs'
import {标准} from '../inventory/generate.mjs'
import {sha256} from '../../extension/cultivation-remake/src/release-context.mjs'
import {startTimeline} from './worlds.mjs'

// 仅比较未来的形态策略。旧档和当前游戏仍以普通寿元判定。
export function trialDeath(person,policy) {
  if (policy==='ghost-age-exempt' && person.种族==='冥族')
    return 已故({...person,寿元:{...person.寿元,年龄:0}})
  return 已故(person)
}

export async function lifeTrial(file,releases) {
  const {chat,issues,kind}=await openBackup(file)
  if (issues.length || kind==='point')throw Error('试验需要通过校验的完整分支备份')
  await validateBackupChat(chat,{load:releases.load})
  const end=chat.at(-1),slot=end.variables[end.swipe_id],meta=slot.remake_meta
  const old=decodeStat(await readStat(slot),null,meta.saveSchema)
  const name=old.玩家名??'沈青舟',g=old.诸界
  const ending=轮回快照(old,name)
  if(!ending||meta.source!=='turn'||meta.verdict!=='OK'||!g?.lifeId||!g.timelineId)
    throw Error('必须来自已核验的死亡候选')
  if(old.人物[name].种族==='冥族')throw Error('冥族再死亡规则待定')
  const data=await releases.load(meta)
  const ledger=new Map()
  async function branch({mode,continuity,choices}) {
    if(!['rebirth','ghost'].includes(mode)||!['keep','reset'].includes(continuity))throw Error('人生与世界选择须分别确定')
    const ghost=mode==='ghost',keep=continuity==='keep'
    const request=structuredClone(choices)
    if(ghost)request.race='冥族'
    const token=await sha256(new TextEncoder().encode(标准([meta.candidateId,meta.bindingHash,mode,continuity,request])))
    if(ledger.has(token))return structuredClone(ledger.get(token))
    const {save}=buildOpening(data,request)
    const nextName=save.玩家名,hero=save.人物[nextName]
    if(已故(hero)||(ghost&&hero.种族!=='冥族'))throw Error('新形态没有合法起点')
    const lifeId=ghost?g.lifeId:'life/'+token
    let next=save
    if(keep) {
      if(save.开局.雪谷同行)throw Error('延续世界需要不附带固定同行的捏人样本')
      const people=structuredClone(old.人物)
      delete people[name]
      if(Object.hasOwn(people,nextName))throw Error('新姓名与故人冲突')
      // 试验保留历史人物，不推定认亲。旧熟识和知情材料随原档保存。
      const previous={}
      if(old.作品) {
        save.作品=structuredClone(old.作品)
        for(const a of save.作品.activities)if(a.status==='active')a.status='review'
      }
      const archived=Object.values(save.作品?.archive??{}).map(x=>x.p)
      for(const p of [...Object.values(people),...archived])if(p.npc信息) {
        const info=p.npc信息
        previous[p.人物ID]={关系:info.关系,道侣:info.道侣,好感度:info.好感度}
        info.关系='身份待确认'
        info.道侣=false
        info.好感度=0
      }
      save.人物={...people,[nextName]:hero}
      for(const key of ['功法库','物品库']) {
        const defs=structuredClone(old[key])
        for(const [id,value] of Object.entries(save[key])) {
          if(Object.hasOwn(defs,id)&&标准(defs[id])!==标准(value))throw Error('实例定义冲突，不能覆盖前世物品')
          defs[id]=value
        }
        save[key]=defs
      }
      save.presentNpcIds=[]
      save.时间=structuredClone(old.时间)
      save.地点=structuredClone(old.地点)
      save.诸界={...structuredClone(g),lifeId,claimsPending:true}
      save.诸界.priorRelations=previous
      // 旧剧情、个人知情与计划留在原备份，不能越过形态边界自行采用。
      for(const a of save.诸界.activities)if(a.status==='active')a.status='review'
    } else {
      next=startTimeline(save,{lifeId,timelineId:'timeline/'+token,start:'base',fallback:'base',
        worlds:[{id:'base',safe:save.地点}],links:[]})
    }
    next.诸界.formId='form/'+token
    next.诸界.origin={lifeId:g.lifeId,timelineId:g.timelineId,formId:g.formId??null,death:meta.candidateId,mode}
    // 试验只带来源证明。剧情事实、认亲、随身资产和个人记忆的具体继承规则未定。
    const result={token,ending,save:decodeStat(next,null,1)}
    ledger.set(token,structuredClone(result))
    return result
  }
  return {branch,ending:structuredClone(ending),count:()=>ledger.size}
}
