// 当前局与恢复的两个独立折页。打开前不读缓存、卡片或图片，下载均由玩家点击。
import { entryTemplate, entryRelease, entryRevision, previewEntry, mergeEntry, encodeEntryPng } from './entry-template.mjs'

function node(tag,text,cls) {
  const el=document.createElement(tag)
  if (text!=null) el.textContent=text
  if (cls) el.className=cls
  return el
}
function button(label,act,subject='') {
  const el=node('button',label,'remake-d-btn')
  el.type='button'
  if (subject) el.setAttribute('aria-label',label+' · '+subject)
  el.onclick=act
  return el
}
function section(root,title) {
  const box=node('details')
  const note=node('div')
  const list=node('div','','asset-list')
  list.setAttribute('aria-label',title)
  list.setAttribute('role','region')
  list.tabIndex=0
  const message=node('div')
  message.setAttribute('role','status')
  box.append(node('summary',title),note,list,message)
  root.append(box)
  return {box,note,list,message}
}
const sizes=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1})
const size=n=>n>=1048576?sizes.format(n/1048576)+'\u00a0MB':Math.ceil(n/1024)+'\u00a0KB'

function mountArt(root,art,refresh) {
  const {box,note,list,message}=section(root,'可选美术包')
  const totals=node('strong')
  note.append(totals,node('div','基础画面随插件提供。安装和卸载只影响本浏览器的画面，不改变规则和存档。本地导入请选择 .rart 文件。'))
  let busy=false
  async function show() {
    const rows=await art.list()
    const cache=rows.filter(x=>x.installed && !x.bundled)
    const bundled=rows.filter(x=>x.bundled).length
    totals.textContent='随附 '+bundled+' 包，缓存 '+cache.length+' 包，缓存大小 '+size(cache.reduce((n,x)=>n+x.bytes,0))
    list.replaceChildren(...rows.map(row))
    if (!rows.length) list.textContent='当前版本没有可选图包。'
  }
  async function run(item,file) {
    if (busy) return
    const removing=item?.installed
    if (removing && !window.confirm('从本浏览器卸载「'+item.label+'」？所有使用它的存档都会改用基础画面。再次使用需重新下载或导入。')) return
    busy=true
    list.setAttribute('aria-busy','true')
    list.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-disabled','true'))
    const focus=list.contains(document.activeElement)
    const action=removing?'卸载':file?'导入':'下载'
    message.textContent=item?'正在'+action+'「'+item.label+'」…':'正在检查图包…'
    let done=false
    try {
      if (!item) await art.prepare()
      else {
        if (removing) await art.remove(item.id)
        else await art.install(item.id,file)
        done=true
      }
      await show()
      message.textContent=item?'「'+item.label+'」已'+(removing?'卸载':'安装')+'。重新打开画面即可查看，仍未更新时请保存后刷新页面。':''
    } catch {
      if (!item || done) {
        totals.textContent=''
        list.replaceChildren()
      }
      message.textContent=done?'图包已变更，请重新展开核对。':item?
        action+'失败，请核对图包版本、可用空间或网络后重试。':'图包列表不可用，请重新展开重试。仍可正常开局。'
    } finally {
      busy=false
      list.removeAttribute('aria-busy')
      list.querySelectorAll('button').forEach(btn=>btn.removeAttribute('aria-disabled'))
      if (focus && document.activeElement===document.body && box.open) {
        const target=Array.from(list.children).find(el=>el.dataset.pack===item?.id)
        ;(target?.querySelector('button')??list).focus()
      }
    }
    if (done) try { await refresh?.() } catch { /* 图包已落盘，显示可待下次重开。 */ }
  }
  function row(item) {
    const {id,label,bytes,installed,bundled,canDownload}=item
    const line=node('div','','asset-row')
    line.dataset.pack=id
    const info=node('div')
    const status=bundled?'随插件提供':installed?'已缓存':canDownload?'未安装':'需本地导入'
    info.append(node('strong',label),node('div',status+' · '+size(bytes)))
    line.append(info)
    if (bundled) return line
    if (installed) line.append(button('卸载',()=>run(item),label))
    else {
      const actions=node('div','','asset-actions')
      if (canDownload) actions.append(button('下载',()=>run(item),label))
      const file=node('input')
      file.type='file'
      file.accept='.rart'
      file.hidden=true
      file.setAttribute('aria-label','选择 '+label+' 的 .rart 文件')
      file.onchange=()=>{
        const value=file.files?.[0]
        file.value=''
        if (value) run(item,value)
      }
      actions.append(button('导入',()=>{if (!busy) file.click()},label),file)
      line.append(actions)
    }
    return line
  }
  box.ontoggle=()=>{if (box.open) run()}
}

// 即便合并结果保留了原卡的附加字段，也只把可见的入口字段放进下载副本。
function exportFields(card,rows,pin) {
  const data=structuredClone(entryTemplate)
  if(pin)data.extensions.cultivation_remake_release=pin
  for (const {key} of rows) {
    if (typeof entryTemplate[key]!=='string') continue
    // 原卡缺失和主动清空都不能回填为新版文案。入口卡文本按空字符串导出。
    data[key]=card[key]??''
  }
  return data
}

function shown(value) {
  if (value==null) return '未设置（保留时导出空白）'
  return value || '空白'
}
function mountEntry(root,getCard,save) {
  const {box,note,list,message}=section(root,'入口卡对照与下载')
  const download=button('下载入口卡 PNG',exportCard)
  box.insertBefore(download,message)
  let version, busy=false
  const choices=new Map()
  function compare() {
    const current=getCard?.()
    const previous=current?.extensions?.cultivation_remake_opening && current.character_version===entryRevision
      ? entryTemplate : undefined
    const rows=current?previewEntry(previous,current):[]
    // 投影后再传给合并接口，宿主自定义对象和其他插件的配置不参加比较、克隆或下载。
    const fields=Object.fromEntries(rows.map(({key,current})=>{
      if (current!=null && typeof current!=='string') throw Error('入口字段格式异常')
      return [key,current]
    }))
    const pin=entryRelease(current)
    return {current:current && fields,previous,rows,pin,stamp:JSON.stringify([rows,pin])}
  }
  function update() {
    const left=[...choices.values()].filter(select=>!select.value).length
    download.disabled=busy || left>0
    message.textContent=left?'还有 '+left+' 项需要选择。':''
  }
  function render(force=false) {
    if (!box.open) return
    let preview
    try { preview=compare() } catch {
      version=undefined
      list.replaceChildren()
      note.textContent='入口卡资料不可用，请核对角色后重新展开。'
      download.disabled=true
      message.textContent=''
      return
    }
    if (!force && version===preview.stamp) return
    version=preview.stamp
    choices.clear()
    const {current,previous,rows}=preview
    const tip=!current?'未读取到入口卡，可下载官方模板。':previous?'已识别当前模板。本地修改默认保留。':'原模板版本未知，请逐项选择有差异的内容。'
    note.replaceChildren(node('strong','官方模板 '+entryRevision),node('div',tip),
      node('div','PNG 只含官方模板和下列内容，原卡名称、其他设置和第三方数据不会带入。请在酒馆手动导入新卡，原卡和聊天保持原样。'))
    list.hidden=!rows.length
    list.replaceChildren(...rows.map(({key,label,previous,current,next,status})=>{
      const line=node('div','','asset-row')
      const values=node('div','','asset-values')
      values.append(node('strong',label))
      if (status!=='same') {
        if (previous!==undefined) values.append(node('div','上版　'+shown(previous)))
        values.append(node('div','当前　'+shown(current)),node('div','新版　'+shown(next)))
      }
      line.append(values)
      if (status!=='same') {
        const select=node('select')
        select.name='remake-entry-'+key
        select.setAttribute('aria-label',label+'取值')
        if (status==='conflict') select.append(new Option('请选择',''))
        select.append(new Option('保留当前','current'),new Option('采用新版','next'))
        select.value=status==='conflict'?'':status==='local'?'current':'next'
        select.onchange=update
        choices.set(key,select)
        line.append(select)
      } else line.append(node('span','与新版一致'))
      return line
    }))
    update()
  }
  async function exportCard() {
    if (download.disabled || busy) return
    const stamp=version
    const selection=Object.fromEntries([...choices].map(([k,v])=>[k,v.value]))
    busy=download.disabled=true
    choices.forEach(select=>{select.disabled=true})
    message.textContent='正在生成入口卡…'
    try {
      const result=await fetch(new URL('../ui/opening/media/jade.png',import.meta.url),{mode:'same-origin'})
      if (!result.ok) throw Error()
      const jade=await result.arrayBuffer()
      if (!root.isConnected || !box.open) return
      const {current,previous,rows,pin,stamp:latest}=compare()
      if (stamp!==latest || stamp!==version) {
        render(true)
        message.textContent='入口卡已变更，请重新核对后下载。'
        return
      }
      const card=current?mergeEntry(previous,current,entryTemplate,selection):entryTemplate
      await save(encodeEntryPng(jade,exportFields(card,rows,pin)),'image/png','本格修仙-Remake.png')
      message.textContent='已请求下载，请到酒馆手动导入新卡。'
    } catch {
      message.textContent='无法生成入口卡，请核对选择和插件内的玉阙原图后重试。'
    } finally {
      busy=false
      choices.forEach(select=>{select.disabled=false})
      download.disabled=version===undefined || [...choices.values()].some(select=>!select.value)
    }
  }
  box.ontoggle=()=>{ if (box.open) render(true) }
  return ()=>render()
}

export function mountAssets({root,art,getCard,save,refresh}) {
  root.classList.add('remake-assets')
  root.replaceChildren(node('style',`
    .remake-assets {line-height:1.55;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .remake-assets details {border-top:1px solid var(--remake-edge);padding:4px 0}
    .remake-assets summary {font-weight:600;color:var(--remake-gold);padding:5px 2px}
    .remake-assets summary:hover {color:var(--remake-jade)}
    .remake-assets :focus-visible {outline:2px solid var(--remake-jade);outline-offset:-2px}
    .remake-assets strong {color:var(--remake-ink)}
    .remake-assets .asset-list {max-height:min(32vh,260px);overflow:auto;margin:4px 0}
    .remake-assets .asset-row {display:flex;align-items:center;justify-content:space-between;gap:4px 8px;flex-wrap:wrap;padding:6px 4px;border-bottom:1px solid var(--remake-edge)}
    .remake-assets .asset-actions {display:flex;gap:6px;flex-wrap:wrap}
    .remake-assets :is(button,select,summary) {min-height:32px;box-sizing:border-box;touch-action:manipulation}
    .remake-assets select {padding:4px;max-width:100%;width:auto;border:1px solid;border-radius:4px;font:inherit}
    .remake-assets [role=status]:not(:empty) {color:var(--remake-jade);padding:5px 0}
    .remake-assets [aria-busy=true] button {cursor:wait;opacity:.6}
    .remake-assets .asset-values {white-space:pre-wrap;min-width:0;flex:1 1 15em}
  `))
  mountArt(root,art,refresh)
  return mountEntry(root,getCard,save)
}
