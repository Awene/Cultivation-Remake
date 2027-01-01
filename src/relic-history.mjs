import {assertRelics} from '../lib/character/relics.mjs'
import {assertRelicTransition} from './relic-transition.mjs'
import {stateHash,checkLineage,legacyMeta} from './snapshot.mjs'
import {readStat,peekStat} from './history.mjs'
import {TransportError} from './transport.mjs'

// 只缓存冷槽的核验依据。完整解压对象仍由三槽历史缓存管理，不能拿兄弟候选代替父楼。
const relicProofs=new WeakMap()
const receipt=meta=>JSON.stringify([meta.memoryDelta,meta.panels])
const changed=()=>{throw new TransportError('TARGET_CHANGED','历史候选或状态已改变，请重新打开并核对原分支。')}
function authority(stat){
  try{assertRelics(stat)}catch(e){throw new TransportError('RELIC_TRANSITION',e.message)}
  return stat.天地灵宝
}
function samePower(a,b){return a?.标识===b?.标识&&a?.受蛊人===b?.受蛊人}

// end 是本次行动之前的历史长度。右滑排除正在重选的整楼，补存排除待确认楼。
export async function verifyRelicHistory(chat,end,rulesVersion,guard=()=>{}){
  checkLineage(chat,end,rulesVersion)
  const path=[]
  for(let i=0;i<end;i++){
    const row=chat[i]
    if(!row||row.is_user||row.is_system)continue
    const swipe=row.swipe_id??0,slot=row.variables?.[swipe],meta=slot?.remake_meta
    if(!meta)continue // 首楼问候及无存档的旧消息不是“未选灵宝”的依据
    const cold=slot.remake_gzip,hot=slot.stat_data,expired=slot.remake_expired
    const hasHot='stat_data' in slot,hasCold='remake_gzip' in slot
    if(slot.remake_pending)changed()
    if('remake_expired' in slot){
      if(expired!==true||hasHot||hasCold)changed()
    }else if(hasHot===hasCold || (hasHot ? !hot : typeof cold!=='string'||!cold))changed()
    path.push({i,swipe,slot,cold,hot,expired,hash:meta.statHash,revision:meta.bindingHash})
  }
  let known=false,previous
  for(const item of path){
    if(item.expired)continue
    const {slot,hot,cold,hash}=item,meta=slot.remake_meta
    // 仅固定的压缩字节可以跨回合复用。热态允许原地编辑，必须重新核对。
    const prior=cold&&relicProofs.get(slot)
    const cached=cold&&peekStat(slot)
    if(prior&&prior.source===cold&&prior.hash===hash&&prior.receipt===receipt(meta)){
      if(cached&&!samePower(authority(cached),prior.power))changed()
      item.power=prior.power
    }else{
      const stat=hot??await readStat(slot)
      if(cold)guard()
      // readStat 仅在首次解压时核对完整状态。预先看过的冷楼也可能被原地修改。
      if(!stat || (!hash&&!legacyMeta(meta)))changed()
      if(hash&&(hot||cached)&&stateHash({stat_data:stat,remake_meta:meta})!==hash)changed()
      const relic=authority(stat)
      item.power=relic&&Object.freeze({...relic})
      if(cold){
        if(slot.remake_gzip!==cold||slot.remake_meta!==meta||meta.statHash!==hash)changed()
        relicProofs.set(slot,{source:cold,hash,receipt:receipt(meta),power:item.power})
      }
    }
    if(known){
      try{assertRelicTransition(previous,item.power)}catch(e){throw new TransportError('RELIC_TRANSITION',e.message)}
    }
    known=true
    previous=item.power
  }
  // 跨异步选组、工具、核验及写盘时，不能将刚才核过的历史用于另一个候选。
  function assertCurrent(rows,strict=true){
    if(rows!==chat)changed()
    for(const {i,swipe,slot,cold,hot,expired,hash,revision,power} of path){
      const row=rows[i],meta=slot.remake_meta
      if((row?.swipe_id??0)!==swipe||row?.variables?.[swipe]!==slot||row.is_user||row.is_system||
         !meta||slot.remake_pending||(strict&&(meta.statHash!==hash||meta.bindingHash!==revision))||
         slot.remake_expired!==expired||slot.remake_gzip!==cold||slot.stat_data!==hot||
         hot&&!samePower(authority(hot),power))changed()
    }
  }
  assertCurrent(chat)
  checkLineage(chat,end,rulesVersion)
  // 只有本次历史整理同步替换的槽位可以更换存储形式，仍校验原身份、修订和选择。
  function applyHistory(history){
    assertCurrent(chat)
    history.apply()
    for(const item of path){
      const slot=chat[item.i].variables[item.swipe]
      if(slot===item.slot)continue
      if(!slot?.remake_gzip&&!slot?.remake_expired)changed()
      Object.assign(item,{slot,cold:slot.remake_gzip,hot:slot.stat_data,expired:slot.remake_expired})
    }
    assertCurrent(chat)
  }
  return {assertCurrent,applyHistory}
}
