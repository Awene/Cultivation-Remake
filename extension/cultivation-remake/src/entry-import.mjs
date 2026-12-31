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

// change 事件本身不代表导入成功。只有角色库出现新头像，且回读版本一致才确认。
export async function deliverEntry(getCtx,file,id){
  const issue=importIssue()
  if(issue)throw Error(issue)
  const input=document.getElementById('character_import_file')
  const before=new Set((getCtx().characters??[]).map(c=>c?.avatar))
  const transfer=new DataTransfer()
  transfer.items.add(file)
  pending=true
  try{
    input.files=transfer.files
    if(input.files.length!==1||input.files[0].name!==file.name)throw Error('未能交给酒馆。')
    input.dispatchEvent(new Event('change',{bubbles:true}))
    const until=Date.now()+10000
    do{
      const found=(getCtx().characters??[]).find(c=>{
        const e=c?.data?.extensions
        return c?.avatar&&!before.has(c.avatar)&&e?.cultivation_remake_opening===true&&
          e.cultivation_remake_bound===true&&e.cultivation_remake_release===id
      })
      if(found)return true
      await new Promise(resolve=>setTimeout(resolve,150))
    }while(Date.now()<until)
    return false
  }finally{pending=false}
}
