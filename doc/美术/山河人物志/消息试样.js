// 雪谷试阅的同楼快照和主线分开存放，沿用 takeDeliveries 的可读标记。
// 联络只留本次送达的引用。旧楼没有后来的来信，交锋中不投递。
function newsSample(list,{scene,local,demo}){
  const old=scene==='old'&&local
  const year=Number(list[0].time.year)||1
  const date=(月,日,年=year)=>({年,月,日,时辰:'子时',秒:0})
  const entries=[]
  function report(id,kind,title,place,number,scope,published,expires,body,status='流传中'){
    entries.push({id,kind,title,originName:place,originNodeId:'loc_fj_04_'+number,domainId:'dom_fj_04',
      spreadScope:scope,published,expires,status,heardByPlayer:true,text:place+'·'+title+'。'+body})
  }
  if(!old&&scene!=='fight')report('pine','妖兽异动','松海鹤鸣','万年松海','086','本地',date(12,6),date(3,6,year+1),
    '采药人说，连着三个清晨，有白鹤衔着红线，落在大雪压弯的老松上。有人认得线头打的结，是山下猎户系鹰铃的手法。')
  report('market','坊市集会','药市改期','松津城','005','本州',date(12,4),date(3,4,year+1),
    '松津城的药商都在收摊，说是大雪封路，原定初七的药市要挪到初十。卖药茶的婆婆指了指城西，说药庐门前新贴了一纸告示。',
    old||scene==='fight'?'流传中':'已解决')
  if(demo){
    report('lamp','航路异闻','逆水灯','千帆港','004','本州',date(12,5),date(3,5,year+1),
      '夜航的船工说，有一盏白灯总在逆流而上。两位老舵手各画了一张水路图，标出的却是同一处浅滩。')
    report('steps','秘境传闻','第七级石阶','石门关','018','全凡界',date(11,6),date(2,4,year+1),
      '挑夫说，山壁下那六级断阶沾了雨水便会多出一级。两个同行下过崖底，带回的石屑一黑一白。')
    report('needle','灵气潮汐','罗盘偏针','天玄剑宗','001','本地',date(10,10),date(1,8,year+1),
      '行商抱怨近日罗盘到黄昏就偏向同一边，修盘师傅却说旧铜针不受影响，正找人带两副盘子同去试一试。')
  }
  const refs=[],lines=[]
  function contact(id,渠道,body){
    const person=list.find(p=>p.id===id)
    const 称呼=person?.rawName??person?.name
    if(!称呼)return
    refs.push({人物ID:id,称呼,渠道})
    lines.push('【'+称呼+' · '+渠道+'】'+body)
  }
  if(scene!=='fight'){
    if(old)contact('zhou','神识传音','东线石阶结了冰。我在山门边放了一篓草绳，回来前记得缠在靴底。')
    else{
      contact('ji','配对传讯玉简','初雪落在崖顶，那株老松又添了一截新枝。等你巡山回来，带上双剑，我在石台等你。')
      contact('xu','青鸟信驿','驿使在山门留了口信。松津城药庐寄来一封书信，封口压着两片青叶，凭姓名到驿站领取。')
      if(demo)contact('bai','亲访','山门弟子来报，白鹤生正在迎客亭候见，手里拿着半截褪色的红线。')
    }
  }
  return {save:{时间:{...date(12,6),时辰:old?'申时':'酉时'},传闻:{条目:entries},联络:{上轮:refs}},
    story:lines.join('\n\n')}
}
