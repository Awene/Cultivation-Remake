// B01 合成开发档，在独立内存宿主保存和重开。无网络、无真实聊天。
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
export async function volumeFixture(pack){
  const root=pack?pathToFileURL(resolve(pack,'cultivation-remake')+'/'):new URL('./cultivation-remake/',import.meta.url)
  const mod=path=>import(new URL(path,root))
  const {createNpcRegistry,installNpc}=await mod('lib/npc/registry.mjs')
  const {summarizeOutfitAndWeapon}=await mod('src/save-codec.mjs')
  const {已故}=await mod('src/reincarnation.mjs')
  const {readStat,clearHistoryCache}=await mod('src/history.mjs')
  const {describeRelease,dataFiles,createReleases,planD}=await mod('src/release-context.mjs')
  const {stateHash,bindSnapshot,makeBinding,contentReference}=await mod('src/snapshot.mjs')
  const {createValleyState}=await mod('src/save-codec.mjs')
  const {hashText}=await mod('lib/settlement/mvu-commit.mjs')
  const {createBackupController}=await mod('src/backup.mjs')
  const {BACKUP_LIMITS}=await mod('src/backup-file.mjs')
  const {personalBook,validateBook,officialRows}=await mod('src/control-data.mjs')
  const {HOT_REPLIES}=await mod('src/history.mjs')
  const read=n=>JSON.parse(readFileSync(new URL('data/'+n+'.json',root),'utf8'))
  const data=Object.fromEntries(Object.entries(dataFiles).map(([k,n])=>[k,read(n)]))
  const manifest=pack?(await mod("src/bundled.mjs")).bundled.manifest:await describeRelease(data)
  const releases=createReleases({initial:manifest.releaseId,currentGeneration:1,
    entries:[{manifest,engine:planD,load:async()=>data}]})
  const ref=contentReference(await releases.load())
  const node=officialRows(data).find(x=>x.node)
  const noop=()=>{}
  function service(chat,id){
    let disk,writes=0
    const st={chat,replaceChatContents(rows){this.chat=rows},
      async saveChatConditional(){disk=JSON.stringify(this.chat);writes++},
      async reloadCurrentChat(){clearHistoryCache();this.chat=JSON.parse(disk)}}
    const lock=()=>({assertActive:noop,release:noop})
    const api=createBackupController({st,getCtx:()=>({getCurrentChatId:()=>id}),identity:()=>id,
      bound:()=>true,canWrite:()=>true,storeFor:noop,opening:()=>false,unconfirmed:()=>false,
      coordinator:{isRunning:()=>false,acquire:lock},acquire:lock,
      chronicle:{beginTurn:noop,endTurn:noop},releases})
    return {api,st,writes:()=>writes}
  }
  function sample(turns,count,large,dynamic=false){
    const state=createValleyState(data)
    if(large){
      const book=personalBook(ref,'测试地志')
      // 极高重复率用于区分文件体积和展开体积，不能据此预测典型玩家存档大小。
      book.entries=Array.from({length:12},(_,i)=>({
        id:'local-'+String(i).padStart(14,'0'),kind:'place',name:'山谷条目'+i,parent:node.id,
        fields:{简述:'荒山',公开概述:'冬雪初停溪水复流青石桥边行人渐多'.repeat(1700).slice(0,26000),风俗与规矩:''}
      }))
      state.人物[state.玩家名??'沈青舟'].本局管理={book:validateBook(book,data,ref)}
    }
    // 与 extension/check-backup.mjs 相同的雪谷候选链。最新五轮保留热快照，其余压缩。
    const registry=createNpcRegistry({catalog:data.npcCatalog,save:state,seed:'B01',outfit:summarizeOutfitAndWeapon,dead:已故})
    const json=JSON.stringify(state),zipped=gzipSync(json).toString('base64')
    const chat=[{mes:'雪谷'}]
    let parent=null,memoryParent=null
    const memoryDelta={newEvents:[],updatedEvents:[]},panels={}
    const statHash=stateHash({stat_data:state,remake_meta:{memoryDelta,panels}})
    let expanded=0
    for(let i=1;i<=turns;i++){
      if(dynamic&&i%3===1){
        const {id}=registry.execute('prepare_character',{create:{姓名:'林客'+i,L:1,生平:[]}},state)
        installNpc(state,registry.drafts.get(id))
      }
      const input='第 '+i+' 轮，原地等待。',floor=i*2
      const swipes=Array.from({length:count},(_,s)=>'雪谷 '+i+' · '+s+'。'+'风雪暂歇，山路仍在。'.repeat(50))
      const variables=swipes.map((text,swipe)=>{
        const meta={floor,swipe,commitVersion:hashText(i+'_'+swipe),textHash:hashText(text),inputHash:hashText(input),
          statHash,memoryParent,memoryDelta,panels,verdict:'OK'}
        let hot=state,cold=zipped
        if(dynamic){
          const player=state.人物.沈青舟
          player.持有.灵石=i*10+swipe
          player.本局管理.memory={'events/evt_f2_s0_1':{source:'合成修订',value:{title:'记事',summary:'雪谷第'+i+'次观雪',keywords:['雪']}}}
          meta.statHash=stateHash({stat_data:state,remake_meta:meta})
          if(turns-i<HOT_REPLIES)hot=structuredClone(state)
          else{
            const raw=JSON.stringify(state)
            expanded+=Buffer.byteLength(raw)
            cold=gzipSync(raw).toString('base64')
          }
        }
        bindSnapshot(meta,makeBinding(ref,parent),'op-'+i+'-'+swipe)
        return {remake_meta:meta,...turns-i<HOT_REPLIES?{stat_data:hot}:{remake_gzip:cold}}
      })
      parent=variables.at(-1).remake_meta
      memoryParent=hashText(JSON.stringify([memoryParent,floor,count-1,parent.commitVersion,parent.textHash]))
      chat.push({is_user:true,mes:input},{swipe_id:count-1,mes:swipes.at(-1),swipes,variables})
    }
    return {chat,expanded:dynamic?expanded:Buffer.byteLength(json)*count*(turns-HOT_REPLIES)}
  }

  return {service,sample,BACKUP_LIMITS,HOT_REPLIES,readStat,stateHash}
}
