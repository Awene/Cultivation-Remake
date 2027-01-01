// 一份楼层文档只有一个只读投影。所有写入都回到宿主的候选校验。
const port=window.frameElement.folioPort
const {theme:RemakeTheme,icons:RemakeIcons,model}=port
const escapeText=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
function forDisplay(obj){
  if(typeof obj==='string')return escapeText(obj)
  if(Array.isArray(obj))return obj.map(forDisplay)
  if(obj&&typeof obj==='object')return Object.fromEntries(Object.entries(obj).map(([key,v])=>[key,forDisplay(v)]))
  return obj
}
const people=forDisplay(model.people)
for(const p of people){
  // 仅拆分主角详情页的展示副本，避免与普通状态重复，并保留战况页的原记录。
  const ability=p.id==='su'&&p.conditions?.find(x=>x.relic)
  if(ability){
    p.relic={...ability.relic,name:ability.name}
    p.conditions=p.conditions.filter(x=>x!==ability)
  }
  p.titles=[...new Set(p.title.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]
  if(p.elements)p.root=p.elements+' · '+p.rootGrade
}
const valley={
  cast:()=>people,sample:()=>people,start:{技艺:people[0].skills},
  portraits:{su:port.portrait},shadow:p=>({src:port.media((p.sex==='女'?'女':'男')+'修剪影.png')})
}
const npcSample={orders:p=>model.people.find(x=>x.id===p.id)?.orders??[]}
const gearCatalog={worn:[]},escortCatalog=people.flatMap(p=>p.entourage)
const artCatalog={active:['近身','御物','咒法','神识','幻术','辅助']}
function notifyError(e){
  const help=document.querySelector('#editHelp')
  if(help)help.textContent=e.message
  else{
    const toast=document.querySelector('dialog[open] footer')||document.querySelector('#notice')
    if(toast.id==='notice'){toast.textContent=e.message;showFeedback()}
    else{
      let err=toast.querySelector('[role=alert]')
      if(!err){err=document.createElement('span');err.role='alert';toast.prepend(err)}
      err.textContent=e.message
    }
  }
}
let pending=false
async function persist(id,operation){
  if(pending||port.readonly)return false
  pending=true
  try{
    await port.run(id,operation)
    return '已保存本楼修改。'
  }catch(e){notifyError(e);return false}
  finally{pending=false}
}
function fillActionDraft(command,previous=''){
  try{port.draft(command,previous)}catch(e){notifyError(e)}
}
function quests(){
  const group=(label,value)=>value?'<p><b>'+label+'</b>　'+esc(value)+'</p>':''
  const open=model.quests.map((q,i)=>record('task'+i,esc(q.name),esc(q.status),
    [['目标',q.goal],['委托方',q.client],['进展',q.progress],['交付',q.delivery],['交物',q.items],['期限',q.deadline],['回报',q.reward]]
      .map(([label,value])=>group(label,value)).join(''))).join('')
  const done=model.closed.map(([name,q],i)=>record('closed'+i,esc(name),esc(q?.状态??'已结案'),
    esc(typeof q==='object'?Object.values(q).filter(v=>typeof v==='string').join(' · '):q))).join('')
  return heading('历练')+(open||'<p class="empty">暂无在办委托。</p>')+heading('已结案')+(done||'<p class="empty">暂无结案记录。</p>')
}
