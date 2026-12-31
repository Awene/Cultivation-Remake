function workshop([p]){
  const all=p.recipes||[]
  if(!all.length)return heading('制造')+'<p class="empty">尚未习得配方。</p>'
  const skills=[...new Set(all.map(r=>r.skill))]
  if(!skills.includes(view.craft))view.craft=skills[0]
  const n=all.filter(r=>r.skill===view.craft).length
  if(view.design>=n)view.design=0
  return '<div class="workshop"><nav aria-label="制造技艺" class="choices">'+skills.map(k=>
    button('work:'+k,k+'<small>'+all.filter(r=>r.skill===k).length+'</small>',isOn(view.craft===k))
  ).join('')+'</nav>'+study.recipe(p,view.design,true)+'</div>'
}
const worldPages={舆图:worldAtlas.page,历练:quests,消息:newsView.page,制造:workshop,战况:battleView.page}
function worldMenu(){
  return '<nav aria-label="山河见闻" class="world">'+Object.keys(worldPages).map(k=>
    button('world:'+k,icon(k)+k,expanded(view.world===k),view.scene==='fight'&&k==='战况'?'lit':'')
  ).join('')+'</nav>'
}
function region(list){
  if(view.world==='战况')return '<section class="interior region battleRegion" aria-label="战况">'+battleView.page(list)+'</section>'
  return `<section class="interior region" aria-label="${view.world}">${worldPages[view.world](list)}
    <div class="back">${button('back',icon('up')+'收起'+view.world+'，返回人物')}</div></section>`
}
