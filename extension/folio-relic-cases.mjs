// 只使用随库雪谷样本。首楼是旧版紧凑档，末楼前两个候选共用同一份施蛊前资料。
import {readFileSync} from 'node:fs'
import {createValleyState,createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {encodeStat} from './cultivation-remake/src/save-codec.mjs'
import {bindSnapshot,makeBinding,contentReference,stateHash} from './cultivation-remake/src/snapshot.mjs'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'

const read=name=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url)))
export const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),npcCatalog:read('characters'),
  hanPreset:read('preset_han'),hanLore:read('lore_han')}
const ref=contentReference(data,'folio-relic-test')
export function relicFloors(){
  const base=createValleyState(data),han='npc_fj_04_002'
  base.presentNpcIds=[han,'npc_enemy_li']
  const legacy={stat_data:encodeStat(base),remake_meta:{floor:0,swipe:0,commitVersion:'legacy'}}
  legacy.remake_meta.statHash=stateHash(legacy)
  const player='沈青舟'
  base.人物[player].本局校录={状态:'安好',状态说明:'未见伤病或行动限制。'}
  function withRelic(id){
    const s=structuredClone(base)
    grantRelic(s,player,id)
    return s
  }
  const gu=withRelic('gu'),bound=structuredClone(gu)
  useGu(bound,player,han)
  const field=withRelic('field')
  const session=createPlanDTurnSession(data,{previousStat:structuredClone(field)})
  const participants=['player',han].map((id,i)=>({id,team:i+1}))
  session.execPlannerTool('create_battle',{battleType:'切磋',participants})
  session.execPlannerTool('advance_battle',{orders:participants.map(({id})=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
  const battle=session.exportRecoveryDraft().stagedSave
  if(!battle.战况)throw Error('战时样本未进入交锋')
  const furnace=withRelic('furnace')
  // 留出足够多的普通状态，覆盖窄列中的左右翻页和详情浮层。
  furnace.人物[player].资源池.常规状态=['护体','明目','凝神','定心','轻身'].map(名称=>({名称,层数:1,性质:'增益'}))
  const saves=[gu,bound,furnace,withRelic('ring'),field,battle,base]
  const variables=saves.map((save,swipe)=>{
    const meta={floor:2,swipe,commitVersion:'folio-'+swipe}
    const slot={stat_data:encodeStat(save,1),remake_meta:meta}
    meta.statHash=stateHash(slot)
    bindSnapshot(meta,makeBinding(ref,legacy.remake_meta),'read-'+swipe)
    return slot
  })
  return [{mes:'旧雪谷',variables:[legacy]},{mes:'我看向韩映雪。',is_user:true},
    {mes:'雪落无声。',swipe_id:0,variables}]
}
