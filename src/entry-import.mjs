// 走宿主已有的新增角色流程。只传本地官方卡面，不占用玩家已选的文件、不设覆盖名。
import {versionedEntry,encodeEntryPng} from './entry-template.mjs'
import {localId} from './control-data.mjs'

// 同名同发行也可能来自另一个窗口。仅原生交付的 PNG 带一次性关联号，
// 不改公共模板、发行身份或存档。预期值只从本页生成的 File 获取。
const prepared=new WeakMap()
const importKey='cultivation_remake_import_id'

export async function prepareEntry(releases,id,signal){
  const manifest=releases.describe(id)
  if(manifest.releaseId!==id)throw Error('所选版本已变化，请重新选择。')
  const card=versionedEntry(manifest)
  await releases.load(id)
  const res=await fetch(new URL('../ui/opening/media/jade.png',import.meta.url),{mode:'same-origin',signal})
  if(!res.ok)throw Error('入口卡面不可用。')
  const token=localId()
  card.extensions[importKey]=token
  const bytes=encodeEntryPng(await res.arrayBuffer(),card)
  const file=new File([bytes],card.name+'.png',{type:'image/png'})
  prepared.set(file,{id,token,name:card.name})
  return file
}

let pending=false
export function importIssue(){
  const input=document.getElementById('character_import_file')
  if(!input||input.type!=='file'||input.matches(':disabled,[aria-disabled=true]')||
     typeof DataTransfer!=='function'||typeof File!=='function')
    return '此宿主未提供可用的角色导入控件，请核对酒馆版本。'
  if(pending||input.files?.length)return '酒馆正在处理其他导入，请稍后再试。'
}

// TT 2.5.1 在每次导入后重建精简列表。只对本次新增候选的每轮精简状态补读一次。
// 宿主的异步方法会更新列表，返回值本身不作回执，不切卡、不写聊天。
async function readDetail(ctx,avatar){
  if(typeof ctx.getOneCharacter==='function')await ctx.getOneCharacter(avatar)
  else if(typeof ctx.unshallowCharacter==='function'){
    // 上一次补读可能已重排列表。旧宿主只接受索引，仅在调用这一刻按头像换算。
    const index=ctx.characters?.findIndex(c=>c?.avatar===avatar)
    if(index>=0)await ctx.unshallowCharacter(index)
  }
}

// change 或详情方法的返回值都不是回执。缺关联号时保持未确认，不按名称或发行降级。
export async function deliverEntry(getCtx,file,id){
  const issue=importIssue()
  if(issue)throw Error(issue)
  const receipt=prepared.get(file)
  if(!receipt||receipt.id!==id)throw Error('请重新生成所选版本的入口卡。')
  const {name,token}=receipt
  const input=document.getElementById('character_import_file')
  const characters=getCtx().characters
  if(!Array.isArray(characters))throw Error('无法核对酒馆角色库。')
  const before=new Set(characters.map(c=>c?.avatar))
  const added=c=>typeof c?.avatar==='string'&&c.avatar!==''&&!before.has(c.avatar)
  const matches=c=>{
    const e=c.data?.extensions
    return (c.name??c.data?.name)===name&&(c.data?.name??c.name)===name&&
      e?.[importKey]===token&&e.cultivation_remake_opening===true&&
      e.cultivation_remake_bound===true&&e.cultivation_remake_release===id
  }
  const candidate=c=>added(c)&&(!c.name||c.name===name)
  const incomplete=c=>c.shallow||!c.data
  const awaiting=new Set(),loading=new Set()
  let previous
  const transfer=new DataTransfer()
  transfer.items.add(file)
  prepared.delete(file)
  pending=true
  try{
    input.files=transfer.files
    if(input.files.length!==1||input.files[0].name!==file.name)throw Error('未能交给酒馆。')
    input.dispatchEvent(new Event('change',{bubbles:true}))
    const until=Date.now()+10000
    do{
      for(const c of getCtx().characters??[]){
        if(!candidate(c)||!incomplete(c)||awaiting.has(c.avatar)||loading.has(c.avatar))continue
        const {avatar}=c
        awaiting.add(avatar)
        loading.add(avatar)
        // 一次补读可能重排整个列表。等待写回，但不让挂起的请求延长总时限。
        void readDetail(getCtx(),avatar).then(()=>{
          // 详情写回时上下文、列表和位置都可能已换。记录本轮补全，允许下次精简时再读。
          // 这里只解除补读去重，最终确认仍要求当前角色库中的唯一匹配。
          const row=getCtx().characters?.find(c=>c?.avatar===avatar)
          if(row&&!incomplete(row))awaiting.delete(avatar)
        }).catch(()=>{}).finally(()=>loading.delete(avatar))
      }
      // 不能仅在已读完的子集里判唯一。补读中暂时消失的头像也须等到重新可核对。
      const rows=[]
      for(const c of getCtx().characters??[]){
        if(!added(c))continue
        if(!incomplete(c))awaiting.delete(c.avatar)
        if(candidate(c))rows.push(c)
      }
      if(loading.size||awaiting.size||rows.some(incomplete))previous=null
      else{
        // 连续两次读库都得到同一组候选与匹配关系才确认。列表重排不影响结果。
        const found=rows.filter(matches)
        const current=found.length?JSON.stringify([rows.map(c=>c.avatar).sort(),found.map(c=>c.avatar).sort()]):null
        if(current&&current===previous)return found.length===1
        previous=current
      }
      await new Promise(resolve=>setTimeout(resolve,150))
    }while(Date.now()<until)
    return false
  }finally{pending=false}
}
