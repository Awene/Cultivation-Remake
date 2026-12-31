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

// TT 2.5.1 的列表只有精简资料。只对本次新增的候选按头像补读一次。
// 宿主的异步方法会更新列表，返回值本身不作回执，不切卡、不写聊天。
async function readDetail(ctx,avatar,index){
  if(typeof ctx.getOneCharacter==='function')await ctx.getOneCharacter(avatar)
  else if(typeof ctx.unshallowCharacter==='function')await ctx.unshallowCharacter(index)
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
    if(!added(c)||c.shallow)return false
    const e=c.data?.extensions
    return (c.name??c.data?.name)===name&&(c.data?.name??c.name)===name&&
      e?.[importKey]===token&&e.cultivation_remake_opening===true&&
      e.cultivation_remake_bound===true&&e.cultivation_remake_release===id
  }
  const requested=new Set()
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
      const ctx=getCtx()
      for(const [index,c] of (ctx.characters??[]).entries()){
        if(!added(c)||!c.shallow||requested.has(c.avatar)||(c.name&&c.name!==name))continue
        requested.add(c.avatar)
        // 不让挂起或失败的详情请求延长导入锁。超时后仍由玩家核对角色库。
        void readDetail(ctx,c.avatar,index).catch(()=>{})
      }
      // 补读可能同步替换或重排列表，重新取一次完整快照，多个匹配也不报成功。
      const found=(getCtx().characters??[]).filter(matches)
      if(found.length)return found.length===1
      await new Promise(resolve=>setTimeout(resolve,150))
    }while(Date.now()<until)
    return false
  }finally{pending=false}
}
