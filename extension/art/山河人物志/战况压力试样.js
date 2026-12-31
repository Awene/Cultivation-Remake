// 仅供 --battle 导出。四队战报负责名单与气血，试选名册不写入人物持有。
const battleStress=(()=>{
  const samples=new Map()
  function catalog(large){
    const prefixes=['青岚','照夜','云海','玄霜','流霞','澄江','空山','天风','九曜','明月']
    const phases=['木','火','土','金','水']
    const grades=['凡','黄','玄','地','天']
    const realms=['筑基','金丹','元婴']
    const pills=[
      ['护身丹','减免所受伤害'],['回春丹','恢复气血'],['聚灵丹','恢复灵气'],
      ['醒神丹','增强神识抵抗'],['轻身丹','提高闪避']
    ]
    const skills=[['近身','剑诀'],['御物','飞星式'],['咒法','引雷诀'],['神识','摄魂印'],['辅助','护心咒']]
    const beasts=['霜隼','青狐','火鸦','白虎','灵鹿','玄龟','金雕','雪狼','云蛟','月照貂']
    const moves=[],bag=[],held=[]
    const machines=['机关鸟','铁卫','剑匣','提线木偶','守山巨像']
    for(let i=0;i<(large?1000:50);i++){
      const row=Math.floor(i%50/5),col=i%5
      const suffixId=large?'·'+String(i+1).padStart(4,'0'):''
      const meta={品质:grades[col],五行:phases[(row+col)%5],大境界:realms[(row+col)%3]}
      const prefix=prefixes[row]
      const [type,end]=col===4&&row%3===2?['幻术','迷踪引']:skills[col]
      const art={...meta,id:'trial-'+i,名称:prefix+end+suffixId,类型:type,消耗:'灵气: '+(i%50===48?30000:250+i%50*90)}
      if(type==='幻术')art.特殊效果=[{触发:'命中后',施加状态:'迷惑',层数:1}]
      if(type==='辅助')art.特殊效果=[{触发:'施术时',获得护盾:300+row*100}]
      moves.push([type,art.名称,'','已学',art])
      const talisman=large&&row%2===0
      const [suffix,effect]=pills[col],form=talisman?'符箓':'丹药'
      const name=prefix+(talisman?['破风符','赤焰符','落岩符','飞刃符','冰锥符'][col]:suffix)+suffixId
      const detail=talisman?{直接伤害:120+i}:col===1?{恢复气血:80+i}:{}
      bag.push([form,name,1+i%9,'',meta.大境界+' · '+meta.品质+'品',null,
        {...meta,名称:name,类型:'消耗品',形式:form,效果:detail},
        talisman?'直接伤害 '+(120+i):effect+' '+(5+row*2+col)+'%'])
      const pet=['阿','小','听','踏','逐'][col]+['雪','霜','日','风','林','潮','月','星','云','岚'][row]+suffixId
      held.push({...meta,id:'pet-'+i,类别:'灵兽',名称:pet,name:pet,原型:beasts[row],rank:meta.大境界+'前期',health:1})
      if(large){
        const name=prefix+machines[col]+suffixId
        held.push({...meta,id:'machine-'+i,类别:'傀儡',名称:name,name,原型:machines[col],rank:meta.大境界+'前期',health:1})
      }
    }
    return {moves,bag,held}
  }
  return (ctx,large=false)=>{
    if(!samples.has(large))samples.set(large,catalog(large))
    const {moves,bag,held}=samples.get(large)
    const units=ctx.units.map((u,i)=>i===0?u:{...u,rank:['金丹后期','元婴前期','元婴中期'][i%3],
      meters:[...u.meters.slice(0,2),i*1770%21000,21000]})
    return {...ctx,units,me:{...ctx.me,moves,bag},held}
  }
})()
