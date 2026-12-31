import {sensitive} from '../../src/compatibility.mjs'
import {officialRows,bookKey,memoryRows,localId} from '../../src/control-data.mjs'
import {add,field,select,note,fold,row,button,pretty} from './dom.mjs'
import {turns,inspectTurn,caption} from './records.mjs'
import {differences} from './library.mjs'

const categories=['运行异常','规划与正文','变量核验','存档与恢复','界面显示','其他']
const code=x=>typeof x==='string'&&/^[A-Za-z0-9_./-]{1,96}$/.test(x)&&!sensitive(x)?x:'未知'
const limit=s=>Array.from(s).length
function digest(d){
  const out={}
  for(const k of ['stage','status','failureCategory'])if(d[k])out[k]=code(d[k])
  for(const k of ['floor','swipe','elapsedMs','reqCount','retries'])if(Number.isFinite(d[k]))out[k]=d[k]
  for(const k of ['elapsed','counts'])if(d[k])out[k]=Object.fromEntries(['plan','write','settle'].filter(t=>Number.isFinite(d[k][t])).map(t=>[t,d[k][t]]))
  return out
}
export function packet({category,description,ref,log,items=[],anchor,depth=0}){
  if(!categories.includes(category)||!description.trim()||limit(description)>1800)throw Error('请提供 1 到 1800 字的问题描述')
  const out={format:'remake.feedback/'+(items.length?2:1),id:localId(),category,description}
  if(log){
    const version={}
    for(const k of ['releaseId','rulesVersion','contentSetId','manifestHash'])if(ref?.[k])version[k]=code(ref[k])
    out.diagnostic={...digest(log),version}
  }
  if(items.length){
    if(items.length>12||![0,1,2].includes(depth))throw Error('最多选择 12 项，回溯两轮')
    out.evidence={floor:anchor?.floor,swipe:anchor?.swipe,depth,items:items.map(x=>{
      const entry={}
      for(const k of ['kind','field','before','after','floor','swipe','startAt','partial','source'])if(x[k]!=null)entry[k]=x[k]
      if([entry.before,entry.after].some(t=>typeof t!=='string'||limit(t)>600))throw Error('片段每侧最多 600 字')
      return entry
    })}
  }
  const text=pretty(out)
  if(sensitive(text))throw Error('发现疑似网址或凭据，请删减或遮盖后再预览')
  if(new TextEncoder().encode(text).length>32768)throw Error('超过 32 KiB，请减少片段')
  return text
}
export function supplements(s,floors){
  const out=[],book=s?.controls?.book
  const compare=(kind,field,a,b,source)=>{
    for(const piece of differences(a,b))out.push({kind,field,source,...piece})
  }
  if(book&&book.version===bookKey(s.ref)){
    const originals=new Map(officialRows(s.data).map(x=>[x.id,x]))
    for(const e of book.entries){
      const original=originals.get(e.id),source=s.ref.contentSetId+' · '+e.id
      if(e.deleted||!original)compare('当前副本','名称',original?.name,e.deleted?'':e.name,source)
      for(const [key,value] of Object.entries(e.fields??{}))compare('当前副本',key,original?.fields[key],value,source)
    }
  }
  if(s?.archive)for(const r of memoryRows(s.archive)){
    const patch=s.controls?.memory?.[r.id]
    if(patch?.source!==r.source||!floors.some(i=>i>=r.range[0]&&i<=r.range[1]))continue
    for(const k of ['title','summary','keywords'])compare('当前记忆修订',k,r.original[k],patch.value[k],r.id)
  }
  return out
}
export function feedback(env){
  const {root,snapshot:s,st,controller,save,session,guard,signal}=env
  const all=s?.bound?turns(st.chat):[],logs=s?.bound?controller.getDiagnostics():[]
  const input=add(root,'div')
  note(input,'仅在本机生成文件。说明里请隐去身份、网址和凭据。技术摘要和原文片段需分别选择，导出前请逐字检查。')
  const category=select(input,'问题类型',categories.map(k=>[k,k])),description=field(input,'发生了什么','','area')
  const log=select(input,'技术摘要',[['','不附带'],...logs.map((d,i)=>[i,(d.ts??'').slice(0,19)+' · '+d.stage+' · '+d.status])])
  const linkedIndex=logs.findIndex(d=>d.ts===session.log?.ts&&d.stage===session.log?.stage)
  if(linkedIndex>=0)note(input,'来源操作　'+logs[linkedIndex].ts+' · '+logs[linkedIndex].stage+'。如需附带，请在上方单独选择。')
  const pick=fold(input,'可选片段 · 默认不附带')
  const anchor=select(pick,'关联回合',all.length?all.map((t,i)=>[i,caption(t)]):[['','无已确认回合']])
  const index=all.findIndex(t=>t.slot===session.record)
  if(index>=0)anchor.value=index
  const depth=select(pick,'回溯范围',[[0,'仅本轮'],[1,'含前一轮'],[2,'含前两轮']])
  const choices=add(pick,'div'),manual=fold(pick,'补充自改提示词差异')
  const stage=select(manual,'阶段',['规划','正文','结算'].map(k=>[k,k]))
  const old=field(manual,'修改前','','area'),next=field(manual,'修改后','','area')
  const selected=new Set()
  const edit=add(pick,'div'),mask=field(pick,'统一遮盖所选片段中的原文')
  const preview=add(root,'div')
  function clear(){preview.replaceChildren()}
  input.oninput=clear
  let revision=0
  function offer(container,value){
    const check=field(container,[value.floor!=null?'楼 '+value.floor:'',value.kind,value.field,value.partial?'（节选）':''].join(' '),false,'checkbox')
    const item={...value}
    let box
    check.onchange=()=>{
      clear()
      if(!check.checked){selected.delete(item);box.remove();return}
      if(selected.size>=12){check.checked=false;env.notice('最多 12 项',true);return}
      selected.add(item)
      box=fold(edit,item.kind+' · '+item.field,true)
      for(const [key,name] of [['before','原文'],['after','内容']]){
        const el=field(box,name,item[key],'area')
        el.oninput=()=>{item[key]=el.value}
        item[key+'Input']=el
      }
      button(box,'取消此项',()=>{check.checked=false;check.onchange()})
    }
  }
  button(manual,'比较差异',()=>{
    if(old.value.length+next.value.length>100000)throw Error('请缩短原稿')
    for(const part of differences(old.value,next.value))offer(manual,{kind:'手填提示词',field:stage.value+' · 原稿第 '+part.startAt+' 字',...part})
  })
  button(pick,'遮盖已选内容',()=>{
    if(!mask.value)return
    clear()
    for(const x of selected)for(const k of ['before','after']){
      x[k]=x[k].replaceAll(mask.value,'〔已遮盖〕')
      x[k+'Input'].value=x[k]
    }
  })
  function reset(){
    revision++
    selected.clear()
    choices.replaceChildren()
    edit.replaceChildren()
    for(const n of manual.querySelectorAll('.tick'))n.remove()
    clear()
  }
  anchor.onchange=depth.onchange=reset
  button(pick,'读取这一范围的可选片段',async()=>{
    guard()
    reset()
    const token=revision,group=all.slice(+anchor.value,+anchor.value+1+Number(depth.value))
    for(const t of group){
      const d=await inspectTurn(env,t)
      if(revision!==token||signal.aborted)return
      const section=fold(choices,caption(t)+' · 已写入',true)
      const addPiece=(kind,field,after,before='')=>{
        const a=Array.from(pretty(after)??''),b=Array.from(pretty(before)??'')
        offer(section,{kind,field,floor:t.floor,swipe:t.swipe,before:b.slice(0,600).join(''),after:a.slice(0,600).join(''),partial:a.length>600||b.length>600})
      }
      if(d.input)addPiece('玩家输入','当轮',d.input)
      for(const [i,x] of d.prose.split(/\n+/).entries())if(x.trim())addPiece('保存的正文','第 '+(i+1)+' 段',x)
      for(const [i,x] of (d.trace?.brief?.split(/\n(?=【)/)??[]).entries())addPiece('实际简报','第 '+(i+1)+' 节',x)
      for(const [i,x] of d.events.entries())addPiece('记忆事件','第 '+(i+1)+' 条',x.summary)
      for(const x of d.changes??[])addPiece('变量变化',x.field,x.after,x.before)
    }
    const more=fold(choices,'当前修订 · 不能证明历史回合使用过')
    for(const x of supplements(s,group.map(t=>t.floor)))offer(more,x)
  })
  button(input,'预览完整报告',()=>{
    guard()
    clear()
    const linked=logs[log.value]
    const text=packet({category:category.value,description:description.value,log:linked,ref:linked?.ref,
      items:[...selected],anchor:all[anchor.value],depth:+depth.value})
    add(preview,'pre',text)
    const yes=field(preview,'我已核对完整报告，允许导出上述内容',false,'checkbox')
    const extra=selected.size&&field(preview,'我同意附带所选的私人片段',false,'checkbox')
    button(preview,'导出已确认的 JSON',()=>{
      guard()
      if(!yes.checked||extra&&!extra.checked)throw Error('请确认导出范围')
      save(text,'application/json','Remake-feedback.json')
    })
  },'cmd primary')
}
