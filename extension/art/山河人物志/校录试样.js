// 只在 stress=1 的雪谷试阅追加持有物，沿用既有图鉴与原型。编号和顺序固定以便复读校录。
const trialStock=(()=>{
  const places=['松津','千帆','清河','青霄','飞雪','剑麓','万松','石门','栖霞','南渡','寒潭','白露']
  const models=[
    ['照夜','机关鸟','飞行机关'],['听泉','提线木偶','人形'],['巡风','剑匣','剑匣'],['衔书','机关鹤','飞行机关'],
    ['拂云','铁卫','人形'],['穿林','机关虎','机关兽'],['渡川','沉水蛟','蛟龙'],['望月','机关鸟','飞行机关']
  ]
  let enlarged
  function escorts(stress){
    if(!stress)return escortCatalog
    if(enlarged)return enlarged
    enlarged=escortCatalog.slice()
    const engine=escortCatalog.find(x=>x.类别==='傀儡')
    const beasts=escortCatalog.filter(x=>x.类别==='灵兽')
    for(const [i,home] of places.entries()){
      for(const [j,pet] of beasts.entries()){
        enlarged.push({...pet,id:'试阅:兽:'+i+'-'+j,名称:home+['白翎','焰尾','青角'][j],
          描述:'来自'+home+'的'+pet.原型+'。'+pet.描述})
      }
      for(const [j,[name,type,shape]] of models.entries()){
        const n=i*models.length+j,large=n===places.length*models.length-1
        const count=large?128:1+(7*i+j)%12
        const element='金木水火土'[(j+i)%5]
        enlarged.push({...engine,id:'试阅:偶:'+n,名称:home+name+(large?'·十二峰护山大阵机关鸟群':''),
          原型:type,形:shape,五行:element,五行精华:{...engine.五行精华,木:220,[element]:684},
          品质:'玄地黄天'[(i+j)%4],大境界:['金丹','元婴','筑基'][(i+j)%3],
          数量:count,试阅损耗:Array.from({length:count},(_,k)=>[(n+k)%4===0?Math.floor(engine.hp/3):0,0]),
          描述:home+'机关坊所制的'+type+'，机芯刻有「'+name+'」二字。'+(type==='机关鸟'?engine.描述:'关节缝里嵌着一道细铜线。')})
      }
    }
    return enlarged
  }
  function expand(p){
    const supplies=p.bag.filter(x=>['丹药','符箓','素材','杂物'].includes(x[0]))
    for(const [i,home] of places.entries()){
      for(const [j,g] of gearCatalog.spare.entries()){
        p.spares.push({...structuredClone(g),名称:home+'·'+g.名称,完整度:100-(7*i+11*j)%67,
          描述:'内侧留有'+home+'器坊的落印。'+g.描述})
      }
      for(const [j,stock] of supplies.entries()){
        const x=structuredClone(stock)
        x[1]=home+'·'+x[1]
        x[2]=i===11&&j===0?376821:1+(13*i+31*j)%99
        x[3]='从'+home+'带回。'+x[3]
        p.bag.push(x)
      }
    }
  }
  return {escorts,expand}
})()
