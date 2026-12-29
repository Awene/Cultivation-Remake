// 试阅用的山门局部示意、事件和信件，与正式舆图及剧情数据独立。
const locations = [
  ['山门','天玄剑宗的山门。石阶从此处起，绕过松林便可看见东线第一处巡山石标。'],
  ['冰崖','断崖上水滴成冰，崖壁只容两人并肩。望北能看见积雪覆盖的山道。'],
  ['外山雪谷','东线巡山路在这里拐了个急弯。背风处留着两行脚印，一行下山，一行止在石阶尽头。']
]
function terrain([hero]) {
  return heading('外山巡路','<span>辰州 · 天玄剑宗</span>')+
    `<div class="trail">
      <svg viewBox="0 0 600 170" preserveAspectRatio="none" aria-hidden="true"><path d="M91 121 Q105 70 174 98 T300 81 T424 73 T509 44"/></svg>
      ${locations.map(([name],i)=>button('place:'+i,icon('pin')+name,isOn(i===view.place))).join('')}
    </div><div class="reading"><p>${locations[view.place][1]}</p></div>`+
    facts([['当前位置',hero.time.where],['天气',hero.time.weather],['地域',hero.time.domain]])
}
function quests() {
  const before=historical()
  const progress=before||view.scene==='fight'?'沿东线查探':'已查明异动'
  return heading('东线巡山',`<span>${before||view.scene==='fight'?'进行中':'待交付'}</span>`)+
    '<p>韩映雪托你沿东线查探封山石标的异状，天黑前回山门复命。</p>'+
    facts([['进展',progress],['交付地','天玄剑宗'],['期限','今日戌时末']])+
    record('rewards','交差约定','灵石 200 枚','向山门值守弟子说明见闻，交还飞雪令后领取报酬。')+
    heading('已结案')+record('closed','护送药材','已完成','药材已送到松津城西的药庐。')
}
function rumors(){
  return heading('坊间传闻','<span>已听闻</span>')+
    record('pine','松海鹤鸣','尚待核实','采药人说，连着三个清晨，有白鹤衔着红线落在大雪压弯的老松上。','万年松海')+
    record('market','药市改期','已证实','大雪封路，原定初七的药市挪到初十。药庐门前已经挂出告示。','松津城')
}
function letters(list){
  const data=[
    ['ji','剑崖留书','今日午时','初雪落在崖顶，那株老松又添了一截新枝。等你巡山回来，带上双剑，我在石台等你。'],
    ['xu','托人带话','昨日辰时','上回送来的寒潭玉正合用。药炼好后我会留一瓶在铺子里，过路时记得来取。']
  ]
  return heading('来讯','<span>已送达</span>')+data.map(([id,subject,time,body],i)=>{
    const p=list.find(x=>x.id===id)
    return record('letter'+i,p.name,time,'<p>'+body+'</p>'+button('visit:'+id,'查看'+p.name+icon('next'),'','textLink'),subject)
  }).join('')
}
function battle(list) {
  const tactics=button('inspect:战斗配置',icon('战况')+'战斗配置','aria-haspopup="dialog"','artPlan')
  if(view.scene!=='fight')return heading('战况',tactics)+'<p class="empty">眼下没有交战。</p>'+
    button('scene:fight','试阅雪谷交锋'+icon('next'),'','textLink')
  const [me,han,foe]=list
  const fighter=(p,action)=>button('visit:'+p.id,avatar(p)+`<span><b>${p.name}</b><small>${action}</small></span>`+icon('right'),'','fighter')
  return heading('雪谷交锋','<span>已过 3 轮</span>'+tactics)+
    '<p class="alert">绿衫修士提出停手，等你回应。</p>'+
    '<div class="duel"><section><h4>己方</h4>'+fighter(me,me.status+'，携'+me.companion.name)+fighter(han,han.status)+'</section>'+
    icon('战况')+'<section><h4>对方</h4>'+fighter(foe,'灵盾未撤')+'</section></div>'+
    '<div class="battleGauges">'+meter('气血',...me.meters.slice(0,2))+meter('灵气',...me.meters.slice(2,4))+'</div>'+
    record('formation','飞雪剑阵','维持中','韩映雪在石阶前维持阵势，护住身后两丈山道。')+
    button('visit:su','回看主角'+icon('next'),'','textLink')
}
const worldPages={舆图:terrain,历练:quests,传闻:rumors,联络:letters,战况:battle}
function worldMenu(){
  return '<nav aria-label="山河见闻" class="world">'+Object.keys(worldPages).map(k=>
    button('world:'+k,icon(k)+k,expanded(view.world===k),view.scene==='fight'&&k==='战况'?'lit':'')
  ).join('')+'</nav>'
}
function region(list){
  return `<section class="interior region" aria-label="${view.world}">${worldPages[view.world](list)}
    <div class="back">${button('back',icon('up')+'收起'+view.world+'，返回人物')}</div></section>`
}
