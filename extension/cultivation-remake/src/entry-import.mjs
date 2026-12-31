// 走宿主已有的新增角色流程。只传本地官方卡面，不占用玩家已选的文件、不设覆盖名。
import {versionedEntry,encodeEntryPng} from './entry-template.mjs'

export async function prepareEntry(releases,id,signal){
  const manifest=releases.describe(id)
  if(manifest.releaseId!==id)throw Error('所选版本已变化，请重新选择。')
  const card=versionedEntry(manifest)
  await releases.load(id)
  const res=await fetch(new URL('../ui/opening/media/jade.png',import.meta.url),{mode:'same-origin',signal})
  if(!res.ok)throw Error('入口卡面不可用。')
  const bytes=encodeEntryPng(await res.arrayBuffer(),card)
  return new File([bytes],card.name+'.png',{type:'image/png'})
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

// change 事件本身不代表导入成功。只有角色库出现新头像，且回读版本一致才确认。
export async function deliverEntry(getCtx,file,id){
  const issue=importIssue()
  if(issue)throw Error(issue)
  const input=document.getElementById('character_import_file')
  const before=new Set((getCtx().characters??[]).map(c=>c?.avatar))
  const requested=new Set()
  const name=file.name.slice(0,-4)
  const transfer=new DataTransfer()
  transfer.items.add(file)
  pending=true
  try{
    input.files=transfer.files
    if(input.files.length!==1||input.files[0].name!==file.name)throw Error('未能交给酒馆。')
    input.dispatchEvent(new Event('change',{bubbles:true}))
    const until=Date.now()+10000
    do{
      const ctx=getCtx()
      for(const [index,c] of (ctx.characters??[]).entries()){
        if(!c?.avatar||before.has(c.avatar))continue
        if(c.shallow){
          if(!requested.has(c.avatar)&&(!c.name||c.name===name)){
            requested.add(c.avatar)
            // 不让挂起或失败的详情请求延长导入锁。超时后仍由玩家核对角色库。
            void readDetail(ctx,c.avatar,index).catch(()=>{})
          }
          continue
        }
        const e=c?.data?.extensions
        if(e?.cultivation_remake_opening===true&&e.cultivation_remake_bound===true&&
          e.cultivation_remake_release===id)return true
      }
      await new Promise(resolve=>setTimeout(resolve,150))
    }while(Date.now()<until)
    return false
  }finally{pending=false}
}
