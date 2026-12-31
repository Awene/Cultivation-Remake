// 本页只试阅同一份离线回执。后续楼层由取样脚本事先结算，按钮不提交指令。
function verdict(){
  if(c.pending)return '求饶待复'
  if(c.ending?.结束原因==='求饶获准')return '求饶获准'
  if(c.ending?.结束原因==='停战')return '停战'
  const race=sequence.flat().findLast(e=>e.action==='escape')
  if(race&&c.teams.length===2){
    const escaped=book.final.some(p=>p.name===race.actor&&p.status==='脱战')
    if(escaped||race.result==='失败'&&!c.ended)return race.skill
  }
  if(!c.ended&&c.stopReason==='有单位离场')return '交锋暂歇'
  return book.reason
}

function chaseScore(event){
  const pair=el('div','race')
  const top=Math.max(1,event.run,event.chase)
  for(const [name,role,score] of [[event.actor,'逃跑',event.run],[event.target,'追击',event.chase]]){
    const track=el('div','runner')
    const value=el('b','',score.toLocaleString('zh-CN',{maximumFractionDigits:2}))
    value.title=String(score)
    track.append(el('span','',shownName(name)+' · '+role),value,el('i'))
    track.style.setProperty('--distance',Math.max(0,score/top)*100+'%')
    pair.append(track)
  }
  return pair
}

function pleaButton(action,plea){
  const b=el('button','branch',action+'求饶')
  b.type='button'
  const scope=plea.求饶范围==='全队'?'代表全队':'为自己'
  const decision=action==='接受'?'，同意停战。':'，继续战斗。'
  const line='我'+action+plea.求饶者+scope+'提出的求饶'+decision
  b.dataset.sentence=line
  b.onclick=()=>writeDraft(line)
  return b
}
function renderSettlement(){
  const strip=$('settlement')
  strip.replaceChildren()
  const actions=sequence.flat()
  const race=actions.findLast(e=>e.action==='escape')
  const plea=c.pending||c.previousPending
  if(!plea&&c.teams.length>=12&&c.stopReason==='有单位离场'){
    const gone=book.final.filter(p=>/死亡|脱战|落败|被俘获|认输/.test(p.status))
    if(gone.length){
      const line=el('div','retired')
      line.append(icon('flag'),el('strong','',gone.map(p=>p.name+' '+p.status).join('、')),el('span','','本轮暂停，战斗未结束'))
      strip.append(line)
    }
  }
  if(plea){
    const line=el('div','parley')
    const scope=plea.求饶范围==='全队'?'代表全队':'为自己'
    const actor=plea.求饶者
    const desc=el('div')
    const title=c.pending?actor+scope+'求饶':
      c.event==='拒绝求饶'?'你拒绝了'+actor+'的求饶':c.event==='接受求饶'?'你接受了'+actor+'的求饶':actor+scope+'求饶'
    desc.append(el('strong','',title))
    const status=c.pending?'战斗暂停，等你回应':c.ending?.结束原因==='求饶获准'?'各方同意，交锋结束':
      actions.filter(e=>e.actor===actor&&(['interfere','escape','exit'].includes(e.action)||e.skill==='流血')).map(e=>e.skill+e.value).join(' → ')
    desc.append(el('span','',status))
    line.append(icon('flag'),desc)
    if(c.pending){
      const choices=el('div','branches')
      choices.append(el('span','','填入输入栏'),pleaButton('接受',plea),pleaButton('拒绝',plea))
      line.append(choices)
    }
    strip.append(line)
  }
  if(race&&Number.isFinite(race.run)&&Number.isFinite(race.chase)){
    const line=el('div','pursuit')
    line.append(chaseScore(race))
    const end=actions.some(e=>e.action==='exit'&&e.actor===race.actor&&e.status==='脱战')
    line.append(el('span','ruling',end?race.actor+'已脱战':race.skill))
    strip.append(line)
  }
  // 只有最后一轮里明列的本人成长可以展示，不从新档倒推。
  const gains=book.frames.at(-1)?.raw.split(/\r?\n【战后技艺成长】\r?\n/)[1]
  if(gains){
    const growth=el('div','growth')
    growth.append(icon('roll'),el('strong','','战后技艺成长'),el('span','',gains.trim()))
    strip.append(growth)
  }
  strip.hidden=!strip.childElementCount
  syncDraft()
}

// file: 试阅无法导入正式 ESM。这里按 loot.mjs 的原始序号生成预览句，和取样的真实输入逐字核对。
function previewIntent(loot,picks){
  if(!picks.length)return ''
  const groups=new Map()
  for(const [index,n] of picks){
    const row=loot.条目[index-1]
    if(!groups.has(row.称呼))groups.set(row.称呼,[])
    groups.get(row.称呼).push(row.类别==='灵石'?n+' 枚灵石':'「'+row.名称+'」'+(n>1?'×'+n:''))
  }
  const list=Array.from(groups,([who,items])=>who+'：'+items.join('、'))
  return '我要搜刮战场，取走以下物品（'+list.join('；')+'）。【搜刮 '+loot.id+' '+picks.map(p=>p.join('x')).join(',')+'】'
}
function lootIcon(index,size){
  const item=c.panel.loot.条目[index-1]
  const wrap=el('span','lootIcon')
  if(window.RemakeIcons)wrap.innerHTML=RemakeIcons.icon({...item,...(c.lootDetails??c.lootImages)?.[index-1]},{size})
  else wrap.append(icon('bag'))
  return wrap
}

// 每个试阅情境独立保留输入内容，同一次填写只替换面板自己的句子。
const drafts=new Map()
function prepareDraft(){
  $('composer').hidden=!c.pending&&(!c.panel.loot||c.panel.loot.只读)
  if(!drafts.has(c.id))drafts.set(c.id,{text:'',line:'',prefix:''})
  $('draft').value=drafts.get(c.id).text
  $('notice').textContent=''
  syncDraft()
}
function syncDraft(){
  const draft=drafts.get(c.id)
  const exists=draft.line&&draft.text.includes(draft.line)
  $('undoDraft').hidden=!exists
  for(const b of $('settlement').querySelectorAll('[data-sentence]')){
    b.setAttribute('aria-pressed',String(!!exists&&draft.line===b.dataset.sentence))
  }
}
function writeDraft(sentence){
  const draft=drafts.get(c.id)
  const box=$('draft')
  const prev=draft.line
  const pos=prev?box.value.lastIndexOf(prev):-1
  if(sentence&&box.value.includes(sentence)&&pos<0){
    $('notice').textContent='输入栏已有这段内容。'
  }else if(pos>=0){
    const from=!sentence&&draft.prefix&&box.value[pos-1]==='\n'?pos-1:pos
    box.value=box.value.slice(0,from)+sentence+box.value.slice(pos+prev.length)
  }else if(sentence){
    // 手工改过拾取标记时先提示，避免同一份清单产生冲突的两条指令。
    if(c.panel.loot&&box.value.includes('【搜刮 '+c.panel.loot.id+' ')){
      $('notice').textContent='已有手动修改过的搜刮指令，请先移除旧指令。'
      box.focus()
      return
    }
    draft.prefix=box.value&&!box.value.endsWith('\n')?'\n':''
    box.value+=draft.prefix+sentence
  }
  draft.line=sentence
  draft.text=box.value
  box.dispatchEvent(new Event('input',{bubbles:true}))
  $('notice').textContent=sentence?'已填写，尚未发送。':'已撤回本次填写。'
  const end=sentence?box.value.lastIndexOf(sentence)+sentence.length:box.value.length
  box.setSelectionRange(end,end)
  box.focus({preventScroll:true})
  $('composer').scrollIntoView({block:'nearest'})
}
function bindSettlement(){
  $('draft').oninput=()=>{
    drafts.get(c.id).text=$('draft').value
    $('notice').textContent=''
    syncDraft()
  }
  $('undoDraft').onclick=()=>writeDraft('')
  bindLoot()
}

// 33 的静态下楼样本单独陈列。确认选择、填写文字和回放结束均不进入本页。
function showReceipt(){
  const {picks,panel}=c.pickup
  const receipt=$('receipt')
  $('battleStory').hidden=$('composer').hidden=true
  const {标题,变化,时间,地点,经过时间}=panel.data
  const heading=el('div','receiptHeading')
  heading.append(el('span','','下一楼'),el('strong','',标题),el('small','',时间+' · 耗时 '+经过时间))
  const changes=el('div','changes')
  for(const [i,text] of 变化.entries()){
    const change=el('div')
    change.append(lootIcon(picks[i][0],42),el('span','',text))
    changes.append(change)
  }
  receipt.replaceChildren(heading,changes,el('small','',地点))
  receipt.hidden=false
  $('hint').textContent='独立的下一楼样例。玩家已发送取走灵石、塔盾及丹药的意向，本楼按实际获准的三项出具回执。'
  for(const b of $('cases').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.case==='receipt'))
  save()
}
