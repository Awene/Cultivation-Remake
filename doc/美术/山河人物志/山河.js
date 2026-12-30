function quests() {
  const before=historical()
  const progress=before||view.scene==='fight'?'沿东线查探':'已查明异动'
  return heading('东线巡山',`<span>${before||view.scene==='fight'?'进行中':'待交付'}</span>`)+
    '<p>韩映雪托你沿东线查探封山石标的异状，天黑前回山门复命。</p>'+
    facts([['进展',progress],['交付地','天玄剑宗'],['期限','今日戌时末']])+
    record('rewards','交差约定','灵石 200 枚','向山门值守弟子说明见闻，交还飞雪令后领取报酬。')+
    heading('已结案')+record('closed','护送药材','已完成','药材已送到松津城西的药庐。')
}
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
