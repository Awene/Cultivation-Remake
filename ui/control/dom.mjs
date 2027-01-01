import {paths} from './library.mjs'
export function add(root,tag,text,cls){
  const el=document.createElement(tag)
  if(text!=null)el.textContent=text
  if(cls)el.className=cls
  root.append(el)
  return el
}
export function glyph(root,id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const path=document.createElementNS(svg.namespaceURI,'path')
  for(const [k,v] of Object.entries({'aria-hidden':true,width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.65,'stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v)
  path.setAttribute('d',paths[id])
  svg.append(path)
  root.prepend(svg)
}
export const row=root=>add(root,'div',null,'line')
export const note=(root,t)=>add(root,'p',t,'note')
export function fold(root,title,open=false){
  const el=add(root,'details')
  add(el,'summary',title)
  el.open=open
  return el
}
export function field(root,title,value='',type='text'){
  const l=add(root,'label',title,'control-field')
  const el=add(l,type==='area'?'textarea':'input')
  if(type!=='area')el.type=type
  if(type==='checkbox'){el.checked=!!value;l.classList.add('tick');l.prepend(el)}
  else el.value=value
  return el
}
export function select(root,title,options,value){
  const l=add(root,'label',title,'control-field'),el=add(l,'select')
  el.setAttribute('aria-label',title)
  for(const [k,v] of options)el.append(new Option(v,k))
  if(value!=null)el.value=value
  return el
}
export const pretty=x=>typeof x==='string'?x:JSON.stringify(x,null,2)
export function button(root,name,action,cls='cmd'){
  const b=add(root,'button',name,cls)
  b.type='button'
  b.onclick=async()=>{
    if(b.disabled)return
    b.disabled=true
    try{await action(b)}
    catch(e){b.getRootNode().querySelector?.('[data-notice]')?.report(e.message||'操作未完成',true)}
    finally{b.disabled=false}
  }
  return b
}
export function documentText(root,value){
  const text=pretty(value)??'未记录'
  const bar=row(root),find=field(bar,'查找','','search')
  const pos=add(bar,'span','')
  button(bar,'复制',async()=>{await navigator.clipboard.writeText(text);pos.textContent='已复制'})
  const pre=add(root,'pre',text)
  pre.tabIndex=0
  find.oninput=()=>{
    pre.textContent=''
    const parts=find.value?text.split(find.value):[text]
    if(parts.length>2001){
      pos.textContent='超过 2000 处，请缩小范围'
      pre.textContent=text
      return
    }
    pos.textContent=find.value?'共 '+(parts.length-1)+' 处':''
    parts.forEach((p,i)=>{if(i)add(pre,'mark',find.value);pre.append(p)})
    const first=pre.querySelector('mark')
    if(first)pre.scrollTop=first.offsetTop-pre.offsetTop
  }
}
