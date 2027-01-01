import {officialRows,listBook,personalBook,bookKey,validateBook,levels,fields,memoryRows,localId} from '../../src/control-data.mjs'
import {hashText} from '../../lib/settlement/mvu-commit.mjs'
import {add,button,field,select,fold,note,row,pretty} from './dom.mjs'

function index(root,items,options,show,initial){
  const line=row(root),type=select(line,'分类',[['','全部'],...Object.entries(options)]),q=field(line,'搜索','','search')
  const list=add(root,'div',null,'catalog'),left=add(list,'div'),right=add(list,'div')
  function refresh(id){
    if(id instanceof Event)id=null
    left.replaceChildren()
    right.replaceChildren()
    const filtered=items.filter(r=>(!type.value||type.value===r.kind)&&(!q.value||r.match.includes(q.value)))
    if(!filtered.length)return note(left,'没有符合条件的条目。')
    const chooser=select(left,'条目（'+filtered.length+'）',filtered.map(x=>[x.id,x.title]))
    chooser.size=Math.min(12,Math.max(3,filtered.length))
    if(filtered.some(x=>x.id===id))chooser.value=id
    chooser.onchange=()=>{
      right.replaceChildren()
      show(filtered.find(x=>x.id===chooser.value),right)
    }
    chooser.onchange()
  }
  type.onchange=q.oninput=refresh
  refresh(initial)
  return right
}
export function lore(env){
  const {root,snapshot:s,session,save,notice,go,change,ctx}=env
  if(!s?.data)return note(root,'此版官方资料暂不可读，请先查版本管理。')
  const rows=officialRows(s.data),base=new Map(rows.map(x=>[x.id,x]))
  const account=ctx.userHandle??ctx.currentUser?.handle??ctx.userName??ctx.name1??null
  const key='remake:books:1:'+hashText(JSON.stringify([account,bookKey(s.ref)]))
  const active=s.controls?.book,same=active?.version===bookKey(s.ref)
  let books=[],source,unavailable=false
  try{
    source=localStorage.getItem(key)
    books=JSON.parse(source??'[]').map(x=>validateBook(x,s.data,s.ref))
  }catch{
    unavailable=true
    note(root,'本机书库不可用，仍可查阅和导出本局副本。请检查浏览器存储。')
  }
  const linked=same&&(!books.some(x=>JSON.stringify(x)===JSON.stringify(active)))
  const choices=[['','官方原稿'],...linked?[['#','本局已应用 · '+active.name]]:[],...books.map(x=>[x.id,x.name])]
  const value=choices.some(([id])=>id===session.book)?session.book:linked?'#':same?active.id:''
  const picker=select(root,'本机书库',choices,value),book=value==='#'?active:books.find(x=>x.id===value)
  const editable=!!book&&value!=='#'&&!unavailable
  const open=(id,entry)=>{session.book=id;session.entry=entry;return go('lore')}
  picker.onchange=()=>open(picker.value)
  const store=(next,id,entry)=>{
    if(unavailable||!s.current()||localStorage.getItem(key)!==source)throw Error('书库或聊天已变化，请刷新。')
    const validated=next.map(x=>validateBook(x,s.data,s.ref))
    try{localStorage.setItem(key,JSON.stringify(validated))}catch{throw Error('存储空间不足，请先导出副本。')}
    return open(id,entry)
  }
  note(root,'本局使用'+(active?'「'+active.name+'」'+(same?'':'，版本不同，已暂停'):'官方原稿')+'。本机书库与本局分开保存，应用后从下一轮起生效。导入的文字会进入提示词，请先审阅。')
  const bar=row(root),name=field(bar,'新副本名称',book?book.name+' · 副本':'我的世界书')
  button(bar,'另存副本',()=>{
    const copy=personalBook(s.ref,name.value,book)
    return store([...books,copy],copy.id)
  }).disabled=unavailable
  if(book){
    button(bar,'导出副本',()=>save(pretty(book),'application/json','Remake-book.json'))
    if(editable)button(bar,'删除本机副本',()=>{
      if(confirm('仅删除本机书库中的副本，本局不变。确定删除？'))return store(books.filter(x=>x!==book),'')
    })
  }
  const upload=field(root,'导入副本','','file')
  upload.accept='.json'
  upload.disabled=unavailable
  upload.onchange=async()=>{
    const f=upload.files[0]
    if(!f)return
    try{
      if(f.size>4000000)throw Error('文件过大')
      const raw=validateBook(JSON.parse(await f.text()),s.data,s.ref)
      const copy=personalBook(s.ref,raw.name,raw)
      await store([...books,copy],copy.id)
    }catch(e){notice('导入失败，请检查文件内容与版本。'+(e instanceof SyntaxError?'':e.message),true)}
    finally{upload.value=''}
  }
  const act=row(root)
  button(act,book?'应用到当前候选':'恢复本局官方版',async()=>{
    if(!confirm('只更改当前候选。已出场人物和过去的楼层保持原值，确认继续？'))return
    await change({type:'book',book:book??null})
  },'cmd primary').disabled=s.readOnly||(!active&&!book)||!!book&&JSON.stringify(active)===JSON.stringify(book)
  if(active&&!same)button(act,'导出旧版底稿',()=>save(pretty(active),'application/json','Remake-old-book.json'))
  const update=(id,next)=>{
    const entries=book.entries.flatMap(x=>x.id===id?next?[next]:[]:[x])
    if(next&&!book.entries.some(x=>x.id===id))entries.push(next)
    return store(books.map(x=>x===book?{...x,entries}:x),book.id,id)
  }
  const labels={person:'人物',place:'地志',global:'常驻设定'}
  if(editable){
    for(const k of ['person','place','global'])button(act,'新增'+labels[k],()=>{
      editor.replaceChildren()
      render({id:'local-'+localId(),kind:k,name:'',fields:{}},editor)
    })
  }else note(root,'当前为只读底稿，另存副本后可修改。')
  function render(r,box){
    const {name,kind,id}=r,original=base.get(id)
    const head=add(box,'h2',name||'新增'+labels[kind])
    const controls=row(box)
    if(r.changed&&editable)button(controls,original?'还原此条':'移除新增条目',()=>update(id))
    if(r.deleted)return note(box,'本副本中已移除。原有地图通路及已登场实例保留。')
    let title,parent,level
    if(!original){
      title=field(box,'名称',name)
      if(kind!=='global')parent=select(box,'关联的地图节点',rows.filter(x=>x.node).map(x=>[x.id,x.name+' · '+x.id]),r.parent)
      if(kind==='person')level=select(box,'初始境界 L',levels.map(x=>[x,x]),r.level)
      else if(kind==='place')note(box,'地志补充在关联节点展示，不增加可移动坐标。')
    }
    const edits=fields[kind].map(key=>[key,field(box,key,r.fields[key]??'','area')])
    for(const x of [title,parent,level,...edits.map(([,x])=>x)])if(x)x.disabled=!editable
    if(original&&r.changed)add(fold(box,'查看官方原稿'),'pre',pretty(original.fields))
    if(!editable)return
    button(box,'保存条目',()=>update(id,{kind,id,name:title?.value??name,...parent&&{parent:parent.value},
      ...level&&{level:Number(level.value)},fields:Object.fromEntries(edits.map(([k,e])=>[k,e.value]))}),'cmd primary')
    if(original&&kind!=='global')button(box,'从副本移除',()=>update(id,{id,name,kind,deleted:true}))
    if(!name){head.tabIndex=-1;head.focus()}
  }
  const items=listBook(rows,book).map(r=>({...r,title:(r.deleted?'已移除 · ':r.changed?'已改 · ':'')+r.name,match:[r.id,r.name,...Object.values(r.fields??{})].join(' ')}))
  const editor=index(root,items,labels,render,session.entry)
}
export function memory({root,snapshot:s,session,change}){
  if(!s?.archive)return note(root,'当前没有可核对的记忆分支。')
  const list=memoryRows(s.archive).map(r=>{
    const before=s.controls.memory?.[r.id],patched=before?.source===r.source
    const v=patched?before.value:r.original
    return {...r,before,v,patched,title:(patched?'已改 · ':'')+(v.title||v.summary.slice(0,24)||r.id),match:pretty([v,r.original])}
  })
  note(root,s.readOnly?'当前只读，有待处理候选时请先查看运行概览。':'只修订本分支的文字，保留历史正文、知情范围、事件状态和关联。')
  index(root,list,{volumes:'卷纲',chapters:'章节',events:'事件'},(r,box)=>{
    note(box,'来源楼层　'+r.range.join('–'))
    const title=field(box,'标题',r.v.title),summary=field(box,'摘要',r.v.summary,'area'),tags=field(box,'关键词（用顿号分隔）',r.v.keywords.join('、'))
    add(fold(box,'查看原稿'),'pre',pretty(r.original))
    const apply=extra=>{
      session.memory=r.id
      return change({type:'memory',id:r.id,source:r.source,before:r.before,...extra})
    }
    if(s.readOnly){title.disabled=summary.disabled=tags.disabled=true;return}
    button(box,'保存修订',()=>apply({value:{title:title.value,summary:summary.value,keywords:tags.value.split(/[、,，]/).map(x=>x.trim()).filter(Boolean)}}),'cmd primary')
    if(r.before)button(box,'还原原稿',()=>apply({reset:true}))
  },session.memory)
}
