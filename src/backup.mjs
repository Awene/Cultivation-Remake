// 只投影本插件持有的槽位，不复制宿主设置、聊天标识、脚本、连接或授权。
import { canStartOpening } from './entrance.mjs'
import { validatePortrait } from '../ui/opening/portrait.mjs'
import { operationId,checkSnapshot,pinReference,planUpgrade,contentReference } from './snapshot.mjs'
import { verifyBundle } from './release-context.mjs'
import { MAX_BYTES,packJSON } from './history.mjs'
import { makePoint } from './restore-point.mjs'

const slotFields=['remake_meta','stat_data','remake_gzip','remake_expired']
const own=new Set([...slotFields,'remake_pending','remake_candidate','remake_operation'])
const notice=message=>{throw Object.assign(Error(message),{publicMessage:message})}
const size=data=>new TextEncoder().encode(JSON.stringify(data)).byteLength
const emptyStats={turns:null,candidates:null,snapshots:null,expired:null}
const isTurn=m=>!m.is_user && !m.is_system
const at=m=>m?.variables?.[m.swipe_id??0]
const projectSlot=v=>Object.fromEntries(slotFields.filter(k=>v[k]!==undefined).map(k=>[k,v[k]]))
const pendingIssue='含未确认的回复，已从进度中排除。请单独导出未完成草稿。'
const coldIssue='部分候选尚未从酒馆载入。未能读取的内容不在文件内。'
const thirdParty='检测到第三方变量。此文件只保留本插件进度，第三方信息需要另行保存。'
const devIssue='旧开发档缺少可核对的正式发行依据，仅供保全与离线查看。'
const missing='缺少原版内核或资料，请先装回匹配的官方发行。'
const invalid='候选、库存、父链或历史校验失败，不能恢复为可玩副本。'

export function projectChat(rows,{pending=()=>false}={}) {
  const issues=new Set()
  let candidates=0
  const chat=rows.map((m,i)=>{
    const s=m?.swipe_id??0
    if(typeof m?.mes!=='string' || !Number.isSafeInteger(s) || s<0 || s>10000)
      notice('宿主未提供完整楼层或有效的候选下标。')
    const row={mes:m.mes,is_user:!!m.is_user,is_system:!!m.is_system,swipe_id:s}
    if (i===0 && m.extra?.remakePortrait) {
      validatePortrait(m.extra.remakePortrait)
      row.extra={remakePortrait:m.extra.remakePortrait}
    }
    if (m.tt_swipe_cold) issues.add(coldIssue)
    const vars=m.variables??{}
    if (Object.keys(vars).some(k=>!/^\d+$/.test(k))) issues.add(thirdParty)
    const keys=Object.keys(vars).filter(k=>/^\d+$/.test(k)).map(Number)
    const count=Math.max(1,s+1,m.swipes?.length??0,m.swipe_info?.length??0,...keys.map(k=>k+1))
    if (count>10001) notice('候选数量超出备份范围。')
    const texts=[]
    for(let j=0;j<count;j++){
      const slot=vars[j]
      if(slot && Object.keys(slot).some(k=>!own.has(k))) issues.add(thirdParty)
      const value=j===s?m.mes:m.swipes?.[j]
      if (slot?.remake_pending || pending(i,j,slot)) {
        issues.add(pendingIssue)
        if(s===j)row.mes=''
        texts.push(null)
        continue
      }
      if(typeof value!=='string')issues.add(coldIssue)
      texts.push(typeof value==='string'?value:null)
      if (slot?.remake_meta) {
        row.variables??={}
        row.variables[j]=projectSlot(slot)
        candidates++
      } else if (slot?.stat_data || slot?.remake_gzip || (i>0 && isTurn(row))) issues.add(coldIssue)
    }
    if(isTurn(row) || count>1)row.swipes=texts
    return row
  })
  return {chat,issues:[...issues],candidates}
}

// 逐行冻结与核对，不再反复拼接整局 UTF-16 大字符串。保留逐字比较，
// 包括未选候选、原话、未确认状态与第三方变量告警，不能只看末楼摘要。
function capture(projection){
  const lines=projection.chat.map(row=>JSON.stringify(row))
  const issues=projection.issues.slice()
  return {
    copy:()=>({...projection,issues:issues.slice(),chat:lines.map(line=>JSON.parse(line))}),
    matches:value=>value.chat.length===lines.length&&value.candidates===projection.candidates&&
      value.issues.length===issues.length&&value.issues.every((s,i)=>s===issues[i])&&
      value.chat.every((row,i)=>JSON.stringify(row)===lines[i])
  }
}

function dependencies(chat) {
  const refs=new Map()
  for(const row of chat)for(const v of Object.values(row.variables??{})) {
    const meta=v?.remake_meta
    if (!meta?.manifestHash) notice(devIssue)
    checkSnapshot(meta)
    refs.set(meta.manifestHash,meta)
    if(meta.nextRelease) refs.set(meta.nextRelease.manifestHash,meta.nextRelease)
  }
  if(!refs.size)notice('没有可核验的存档。')
  return refs
}

function checkText(rows) {
  for(const row of rows) {
    // 消息交给宿主原有的文字渲染器，文件不得携带可执行标记或酒馆附加指令。
    if (row.is_system || [row.mes,...(row.swipes??[])].some(s=>
        /<\s*(?:script|iframe|object|embed|style|link|meta|svg|form|base)\b|<[^>]*\son[a-z]+\s*=|(?:javascript|vbscript)\s*:/i.test(s)))
      notice('文件含系统指令或主动内容，只能保全，不能写入聊天。')
  }
}

export function createBackupController({st,getCtx,identity,bound,canWrite,storeFor,coordinator,acquire,chronicle,
    opening,unconfirmed,releases,reloadImportedChat=()=>st.reloadCurrentChat()}) {
  let preview
  function status() {
    const ctx=getCtx(),id=ctx.getCurrentChatId?.(),chat=st.chat
    const ok=!!id && bound(ctx) && Array.isArray(chat)
    const source=ok?identity(ctx):''
    const idle=ok && !opening() && !coordinator.isRunning() && !st.isGenerating?.()
    const owner=idle && canWrite(id)
    const last=chat?.at(-1),meta=at(last)?.remake_meta
    const empty=ok && canStartOpening(ctx,chat)
    const ready=owner && !storeFor()?.loadDraft?.(id) && !storeFor()?.loadLegacyDraft?.(id)
    const canSave=!!(ready && meta?.commitVersion && !at(last)?.remake_expired && !unconfirmed(at(last)) &&
      st.saveChatConditional && releases)
    const canImport=!!(ready && empty && st.replaceChatContents && st.saveChatConditional && st.reloadCurrentChat &&
      releases && !Object.keys(chat[0]?.variables??{}).some(k=>k!=='0'))
    const canExport=!!(idle && !empty && chat.length)
    const targetKey=JSON.stringify([source,chat?.length,last?.swipe_id,meta?.bindingHash])
    const reason=!ok?'请打开已绑定的单人聊天。':!idle?'请等待本轮结束。':!owner?'当前页只读。':
      !releases?'开发目录只提供保全导出。':!ready?'请先核对未完成草稿。':
      !empty?'恢复副本前，请在同一入口卡另建空聊天。':!canImport?'宿主未提供完整的保存和重开能力。':''
    return {source,scope:source,targetKey,canImport,canExport,canSave,canOffline:canExport && !!releases,reason}
  }
  function snapshot() {
    const ctx=getCtx(),id=ctx.getCurrentChatId(),targets=storeFor()?.draftTargets?.(id)??[]
    const drafts=new Set(targets.map(t=>t.targetFloor+'/'+t.targetSwipe))
    return projectChat(st.chat,{pending:(i,j,v)=>drafts.has(i+'/'+j) || !!v && unconfirmed(v)})
  }
  async function protect(action,fallback) {
    try {return await action()}catch(err) {throw Error(err?.publicMessage??fallback)}
  }
  async function exclusive(write,work) {
    const ctx=getCtx(),id=ctx.getCurrentChatId(),source=identity(ctx)
    const lock=write?acquire(id):coordinator.acquire()
    function guard(){
      lock.assertActive()
      if (!bound(getCtx()) || identity(getCtx())!==source || st.isGenerating?.())notice('聊天或生成状态已改变，操作已停止。')
    }
    try {
      await chronicle.beginTurn()
      guard()
      return await work(guard,source)
    } finally {chronicle.endTurn();lock.release()}
  }

  // 只在 makePoint 持有原分支并负责前后逐字比对时跳过全局投影。损坏的兄弟或后续楼不参与。
  async function preparePoint(context) {
    let file
    const verify=releases?async point=>{
      const result=await protect(()=>exportChat({point},true),'分支导出失败，请保留原件并检查容量。')
      if(result.issues.length)return false
      file=result.file
      return true
    }:undefined
    const point=await makePoint({...context,verify})
    // 开发目录没有发行清单。保留 S2 可读性标志，下载时只标为原始资料。
    return {point,file:file??point,verified:!!file}
  }

  async function exportChat({offline=false,point}={},preparingPoint=false) {
    if (!status().canExport) notice('请先打开静止的游戏聊天。')
    return exclusive(false,async(guard,source)=>{
      const {sealBackup,prepareBackupBlocks}=await import('./backup-file.mjs')
      guard()
      const original=preparingPoint?null:capture(snapshot())
      await releases?.ready
      const {chat,issues,candidates}=point?{chat:structuredClone(point.chat),issues:point.verified?[]:[invalid],
        candidates:point.chat.filter(r=>at(r)?.remake_meta).length}:original.copy()
      const manifests=[],materials=[]
      try {
        for(const meta of dependencies(chat).values()){
          const m=releases.describe(meta)
          manifests.push(m)
          if (offline) materials.push({releaseId:m.releaseId,data:await releases.load(meta)})
        }
      } catch(e){issues.push(e.publicMessage??missing)}
      const bundle={kind:point?'point':offline?'offline':'chat',source,chat,manifests,materials,issues,
        selected:point?.selected}
      if(issues.every(s=>s===thirdParty)){
        try{
          bundle.blocks=await prepareBackupBlocks(chat,guard)
          await checkBundle(bundle,guard,false)
        }catch(e){issues.push(e?.publicMessage??invalid)}
      }
      guard()
      // 校验失败时保全原始 S2 投影，不把转换中的半成品交给播放器。
      if(preparingPoint && issues.length)return {issues}
      const file=await sealBackup(bundle)
      guard()
      if(original && !original.matches(snapshot()))notice('聊天在导出时发生变化，请重新导出。')
      return {file,issues,candidates}
    })
  }

  // 只用当前登记表中的清单。预检时即使附带资料可用也不写资料库。
  async function checkBundle(bundle,guard,importing=true) {
    const {validateRestoreRows}=await import('./backup-graph.mjs')
    const {chat,manifests,materials,kind}=bundle
    await releases?.ready
    checkText(chat)
    if(kind==='point'){
      const selected=bundle.selected,m=at(chat.at(-1))?.remake_meta
      if (selected?.id!==m?.candidateId || selected?.revision!==(m?.bindingHash??m?.statHash))notice(invalid)
    }
    const data=new Map(),repairs=[]
    const refs=dependencies(chat)
    if(manifests.length>refs.size || materials.length>refs.size || materials.some(item=>!manifests.some(m=>m.releaseId===item.releaseId)))notice('文件含无关资料。')
    for(const ref of refs.values()) {
      guard()
      let m
      try {m=releases.describe(ref)} catch {notice(missing)}
      const attached=manifests.find(a=>a.releaseId===m.releaseId)
      if ((!attached && bundle.source!=='remake-point') || attached && JSON.stringify(attached)!==JSON.stringify(m))
        notice('发行清单与原版不符。')
      const material=materials.find(a=>a.releaseId===m.releaseId)
      if (material) await verifyBundle(material.data,m)
      try {data.set(m.manifestHash,await releases.load(ref))}
      catch {
        if (!material) notice(missing)
        const local=Object.freeze({...material.data})
        pinReference(local,m)
        data.set(m.manifestHash,local)
        repairs.push({m,data:material.data})
      }
    }
    const load=meta=>{
      const d=data.get(meta.manifestHash)
      releases.describe(meta)
      if(!d)notice(missing)
      return d
    }
    for (const row of chat) for (const slot of Object.values(row.variables??{})) {
      const meta=slot.remake_meta
      if(meta?.nextRelease && !releases.upgrades(meta).some(x=>x.id===meta.nextRelease.releaseId))notice(missing)
    }
    // 传输用的块号绝不写入酒馆。还原独立 gzip 后按宿主实际字段计量。
    const {blocks}=bundle,packed=new Map()
    let compressed=0
    async function onCold(slot,stat){
      const ids=slot.remake_gzip,key=JSON.stringify(ids)
      if(!packed.has(key))packed.set(key,ids.length===1?blocks[ids[0]]:await packJSON(JSON.stringify(stat)))
      compressed+=packed.get(key).length
      if(compressed>MAX_BYTES)notice(tooLarge)
      guard()
    }
    const {stats,rows}=await validateRestoreRows(chat,{load,guard,point:kind==='point',blocks,onCold})
    const restored=blocks?rows.map(row=>{
      if(!row.variables)return row
      const variables=Array.isArray(row.variables)?row.variables.slice():{...row.variables}
      for(const [index,v] of Object.entries(variables))if(v?.remake_gzip)
        variables[index]={...v,remake_gzip:packed.get(JSON.stringify(v.remake_gzip))}
      return {...row,variables}
    }):rows
    guard()
    materialize(restored,importing&&status().canImport?st.chat:[])
    return {stats,rows:restored,repairs}
  }

  async function inspectFile(file) {
    preview=null
    const {openBackup,openPoint}=await import('./backup-file.mjs')
    const origin=status()
    const guard=()=>{if(status().targetKey!==origin.targetKey)notice('校验时已切换聊天。')}
    let bundle
    try {bundle=await openBackup(file)} catch (e){
      if(e?.code==='BACKUP_LIMIT')throw e
      try {bundle=await openPoint(file)} catch {notice('文件损坏、超限或格式不受支持。请保留原件。')}
    }
    guard()
    const {kind,issues,source,manifests}=bundle
    let verified
    if (issues.every(s=>s===thirdParty)) {
      try {verified=await checkBundle(bundle,guard)} catch (e){issues.push(e?.publicMessage??invalid)}
    }
    guard()
    if (source===origin.source)issues.push('当前聊天是原件，请切换到另建的空聊天。')
    if (!origin.canImport && origin.reason && !issues.includes(origin.reason))issues.push(origin.reason)
    const token=operationId(),canImport=!!verified && issues.every(s=>s===thirdParty) && status().canImport
    if (canImport)preview={token,origin,verified,chat:st.chat,initial:JSON.stringify(st.chat)}
    const last=at(verified?.rows.at(-1))?.remake_meta
    const upgrades=canImport && last?.manifestHash && !last.nextRelease?releases.upgrades(last):[]
    return {token,canImport,kind,issues,upgrades,verified:!!verified,...(verified?.stats??emptyStats),
      versions:manifests.map(m=>m.name+' · '+m.contentVersion.slice(0,10))}
  }
  const tooLarge='恢复后的副本超过酒馆容量上限（200 MB）。请保留原档，另行导出所选分支。'
  function materialize(rows,original) {
    const ctx=getCtx()
    let total=1
    return rows.map((row,index)=>{
      const msg={...row,name:row.is_user?st.name1??'玩家':st.name2??ctx.characters?.[ctx.characterId]?.name??'角色',
        send_date:Date.now(),extra:row.extra??{}}
      if(row.swipes)msg.swipe_info=row.swipes.map(()=>({send_date:msg.send_date,extra:{}}))
      if(row.variables)msg.variables=Array.from({length:row.swipes?.length??1},(_,i)=>row.variables[i]??{})
      if(!index&&original[0]?.variables?.[0]){
        msg.variables??=[{}]
        msg.variables[0]={...original[0].variables[0],...msg.variables[0]}
      }
      total+=size(msg)+1
      if(total>MAX_BYTES)notice(tooLarge)
      return msg
    })
  }
  async function importCopy(token,upgrade) {
    const job=preview
    preview=null
    if(!job || token!==job.token || !status().canImport || job.origin.targetKey!==status().targetKey)
      notice('预检已失效，请在新空聊天上重新选择文件。')
    return exclusive(true,async guard=>{
      const empty=()=>{
        guard()
        if(st.chat!==job.chat || !canStartOpening(getCtx(),st.chat) || JSON.stringify(st.chat)!==job.initial)
          notice('目标聊天已有变化，不会覆盖。')
      }
      empty()
      await st.flushDebouncedChatSave?.()
      empty()
      const {rows,repairs}=job.verified
      if(upgrade!==undefined) {
        const slot=at(rows.at(-1)),meta=slot?.remake_meta
        if (!meta || meta.nextRelease || !releases.upgrades(meta).some(x=>x.id===upgrade))
          notice('没有登记此版本间的转换步骤。')
        const data=await releases.load(upgrade)
        empty()
        // 仅限同实现、同规则、同格式的明确登记路线。未生成新状态，不能再次发放开局物品。
        if (!data.rawGraph.nodes.some(n=>n.id===slot.stat_data?.地点?.节点))notice('升级后缺少当前地点，或末楼没有可用热快照。')
        slot.remake_meta=planUpgrade(meta,contentReference(data))
      }
      const original=st.chat.slice(),next=materialize(rows,original)
      const expected=capture(projectChat(next))
      for(const {m,data} of repairs) {
        await releases.restoreContent(m,data)
        empty()
      }
      st.replaceChatContents(next)
      const match=()=>expected.matches(projectChat(st.chat))
      guard()
      if(!match())notice('装入的副本与文件不符，未请求保存。')
      const result=await st.saveChatConditional()
      guard()
      if(result===false) {
        if(match())st.replaceChatContents(original)
        notice('宿主拒绝保存副本，原件与备份未改。')
      }
      if(!match())notice('保存期间副本发生变化，请重新核对。')
      await reloadImportedChat()
      guard()
      if(!match())notice('重新打开后副本不符，请保留原件和备份。')
      return '副本已在目标聊天保存并重开核对。原聊天未改动。'
    })
  }
  async function saveCurrent() {
    if(!status().canSave)notice('当前候选无法安全保存。')
    return exclusive(true,async guard=>{
      const raw=capture(snapshot()),before=raw.copy()
      if(before.issues.some(s=>s!==thirdParty))notice('存在缺失或待处理的回复，未保存。')
      const {validateBackupChat}=await import('./backup-graph.mjs')
      const {prepareBackupBlocks}=await import('./backup-file.mjs')
      const blocks=await prepareBackupBlocks(before.chat,guard)
      await validateBackupChat(before.chat,{load:releases.load,guard,blocks})
      guard()
      if(!raw.matches(snapshot()))notice('候选已改变，未保存。')
      if(await st.saveChatConditional()===false)notice('宿主拒绝保存。')
      guard()
      if(!raw.matches(snapshot()))notice('回读与保存前不符，请核对原聊天。')
      return '宿主保存调用已返回，内存读回一致。未验证关闭后重开。'
    })
  }
  return {capabilities:status,preparePoint,discardPreview:token=>{if(token===preview?.token)preview=null},
    exportChat:opts=>protect(()=>exportChat(opts),'导出失败，请保留原件并检查容量。'),
    inspectFile:file=>protect(()=>inspectFile(file),'预检失败，请检查文件。'),
    importCopy:(token,upgrade)=>protect(()=>importCopy(token,upgrade),'副本保存未能确认。请重开目标核对，原聊天未改。'),
    saveCurrent:()=>protect(saveCurrent,'保存未能确认，请重新核对当前候选。')}
}
