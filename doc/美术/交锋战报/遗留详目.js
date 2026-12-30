// 只读当次结算的公开摘录。回看旧楼时，未知的价格、效果与受损读数留空。
globalThis.遗留详目=function(row,definition){
  const x=definition??row.素材??{}
  const fmt=n=>n.toLocaleString('zh-CN')
  const stones=n=>fmt(n)+' 灵石'
  const gear=row.类别==='装备'
  const money=row.类别==='灵石'
  const price=!money&&Number.isSafeInteger(x.参考价)&&x.参考价>0?x.参考价:null
  const stats=[],effects=[],notes=[],essence=[]
  let summary=row.说明||''
  if(money){
    summary='搜刮成功后计入灵石余额。'+(row.数量>1?'可分次取走，余款留在原处。':'')
  }
  if(price!=null)stats.push([row.数量>1?'单价':'参考价',stones(price)])
  if(gear&&Number.isInteger(row.完整度))stats.push(['完整度',row.完整度+'%'])
  if(gear&&row.完整度===0)notes.push('已损坏，修复后才能穿戴。')
  if(gear&&Number.isSafeInteger(x.维修费))stats.push(['维修费',stones(x.维修费)])
  if(x.消耗)stats.push(['消耗',x.消耗.replace(/(灵气|气血): *(\d+)/g,(_,k,n)=>fmt(+n)+' '+k)])
  if(x.类型==='素材'){
    stats.push(['加工耗时','一时辰'])
    effects.push(['炼器提纯','选定一行，将其余各行约四成精华转入这一行。'])
    if(row.品质&&row.品质!=='凡')notes.push('加工失败会降低一档品质。')
    else if(row.品质==='凡'&&row.境界&&row.境界!=='凡人')notes.push('凡品加工失败会降低一阶大境界。')
  }
  if(Array.isArray(x.词条))effects.push(...x.词条)
  for(const key of ['近身','御物']){
    const move=x.攻击动作?.[key]
    if(move)effects.push([key,move])
  }
  if(x.代价说明)notes.push(x.代价说明)
  const full=x.五行精华
  const current=gear&&row.完整度!==100?x.实际精华:full
  const elements=[...'金木水火土']
  if(elements.every(k=>Number.isSafeInteger(current?.[k])&&Number.isSafeInteger(full?.[k]))){
    for(const k of elements)essence.push([k,current[k],full[k]])
  }
  return {summary,stats,effects,notes,essence,price}
}
