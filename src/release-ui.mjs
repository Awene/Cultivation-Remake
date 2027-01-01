// 当前局和新局的选项分开显示。这里只更改以后开局的偏好。
import { mountAssets } from './asset-ui.mjs'
function add(root,tag,text) {
  const el=document.createElement(tag)
  if(text!=null)el.textContent=text
  root.append(el)
  return el
}
export function mountReleases(session,controller,save,refresh) {
  const {releases,art}=controller
  if (!releases) return ()=>{}
  const panel=add(session,'details'),heading=add(panel,'summary','版本与新局设置')
  const current=add(panel,'p'),details=add(panel,'p')
  const label=add(panel,'label','新游戏使用　')
  const select=add(label,'select')
  select.className='text_pole'
  const fill=()=>{
    if (select.options.length===releases.list().length) return
    select.replaceChildren(...releases.list().map(m=>new Option(m.name+' · '+m.contentVersion.slice(0,8),m.releaseId)))
  }
  const diff=add(panel,'p'),use=add(panel,'button','设为新局默认')
  use.type='button'
  use.className='remake-d-btn'
  const message=add(panel,'p')
  message.setAttribute('role','status')
  function update() {
    use.disabled=!select.value || select.value===releases.defaultId()
    const m=releases.list().find(item=>item.releaseId===select.value)
    diff.textContent=m?m.changes+'。只影响未指定版本的新局，已选版入口卡和原存档保持原版。':'请选择可用发行，原默认版本已缺失。'
  }
  select.onchange=()=>{message.textContent='';update()}
  use.onclick=async()=>{
    use.disabled=select.disabled=true
    try {await releases.choose(select.value);message.textContent='已选择新局默认，当前进度未改动。'}
    catch(e){message.textContent=e.message}
    finally{select.disabled=false;update()}
  }
  const assets=art?mountAssets({root:add(session,'div'),art,getCard:controller.getEntryCard,save,refresh}):()=>{}
  return ()=>{
    fill()
    const meta=controller.currentRelease()
    try {
      const pin=meta?undefined:controller.cardRelease?.()
      const m=releases.describe(meta??pin)
      heading.textContent='版本与新局设置 · '+m.name
      current.textContent='插件 '+releases.shell+' · '+(meta?'本局':pin?'入口卡':'新局')+'第 '+m.generation+' 代 · '+m.contentVersion.slice(0,10)
      details.textContent='内核 '+m.engineVersion+' · 规则 '+m.rulesVersion.replace(/^plan-d-/i,'')+' · 入口 '+m.entryRevision+' · 存档 v'+m.saveSchema+' '+releases.warning()
    } catch(e) {heading.textContent='版本与新局设置 · 原版不可用';current.textContent=e.message;details.textContent=''}
    if (!select.disabled) {select.value=releases.defaultId();update()}
    assets()
  }
}
