// 只使用当楼体质说明，不能从人物当前状态补写旧词条。
window.PhysiqueUI=(()=>{
  function parse(data){
    const rows=Array.isArray(data?.变化)?data.变化.map(String).filter(Boolean):[]
    if(!rows.length)return null
    const [head,...effects]=rows[0].split(' · ')
    const who=rows[0].indexOf(' · ')
    if(who<1)return {plain:rows}
    const shift=effects.shift().match(/^(.+?) → (.+)$/)
    if(!shift)return {plain:rows}
    const [,before,desc]=shift
    const rank=desc.match(/（(凡体|灵体|道体|仙体)）$/)
    const name=rank?desc.slice(0,-rank[0].length):desc
    const grade=rank?.[1]||name.match(/(凡体|灵体|道体|仙体)$/)?.[1]
    const stats=[],notes=[]
    for(const effect of effects){
      const m=effect.match(/^(.+?)([+−-]\d+(?:\.\d+)?%?)$/)
      if(m)stats.push([m[1],m[2]])
      else notes.push(effect)
    }
    return {actor:head,before,name,grade,stats,notes:notes.concat(rows.slice(1))}
  }
  function el(tag,cls,text){
    const node=document.createElement(tag)
    node.className=cls
    if(text!=null)node.textContent=text
    return node
  }
  const box=cls=>el('div',cls)
  function painting(){
    const art=box('painting')
    art.setAttribute('aria-hidden','true')
    const img=el('img','landscape')
    img.alt=''
    img.src='画稿/金脉玉莲.png'
    img.width=1536
    img.height=1024
    art.append(img,box('aura'))
    for(let i=0;i<32;i++){
      const lotusDust=el('i','lotusDust')
      lotusDust.style.cssText='--left:'+(14+i*47%70)+'%;--end:'+(i*53%120-60)+'px;--delay:'+(i%11)*.1+'s;--duration:'+(1.8+i%6*.3)+'s;--angle:'+(i*97%360)+'deg'
      art.append(lotusDust)
    }
    return art
  }
  function render(data){
    const d=parse(data)
    if(!d)return null
    const page=el('section','physique')
    if(d.plain){
      page.append(el('h2','legacy',data.标题||'体质变更'),el('p','oldText',d.plain.join('\n')))
      return page
    }
    page.dataset.grade=d.grade||''
    const hero=box('vision')
    const copy=box('inscription')
    copy.append(el('div','person',d.actor))
    const title=el('h2','newBody',d.name)
    if(d.name.length>6)title.classList.add('longName')
    copy.append(title)
    const origin=box('origin')
    origin.append(el('span','former','原体质'),el('span','previous',d.before))
    copy.append(origin)
    const ribbon=box('ribbon')
    ribbon.append(el('span','', '体质变更'))
    hero.append(painting(),ribbon,copy)
    page.append(hero)
    const strip=box('traits')
    if(d.grade)strip.append(el('span','grade',d.grade))
    if(d.stats.length){
      const list=el('dl','bonuses')
      list.style.setProperty('--count',d.stats.length)
      for(const [key,value] of d.stats){
        const pair=box('bonus')
        pair.append(el('dt','',key),el('dd','',value))
        list.append(pair)
      }
      strip.append(list)
    }else if(d.grade==='凡体'&&!d.notes.length)strip.append(el('span','empty','无常驻加成'))
    if(strip.childElementCount)page.append(strip)
    for(const text of d.notes)page.append(el('p','extra',text))
    return page
  }
  return {parse,render}
})()
