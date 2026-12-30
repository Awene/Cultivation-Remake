// 每份展示用自己的清单。按 ref 取数，绝不按物名合并。
const 展示清单=(()=>{
  function goods(sample){
    return sample.panels.flatMap(panel=>panel.data.条目).map((row,i)=>{
      const def=row.定义,info=sample.details[i],stock=sample.stock[i]
      const kind=info.装备?'装备':def.形式||def.类型
      const lock=stock.剩余?'':stock.已取>=row.数量?'已取完':'已过期'
      return {row,def,info,stock,kind,lock,max:row.意图==='询问'?Math.min(1,stock.剩余):stock.剩余}
    })
  }
  // 一叠按一个 ref 计。只有试阅显式组合的批次才能共同筛选。
  function layout(items){
    const intents=new Set(items.map(t=>t.row.意图))
    const mode=intents.size===1?items[0].row.意图:'混合'
    const solo=items.length===1,large=items.length>12
    return {mode,solo,large,direct:solo||mode==='询问'}
  }
  function pageSize(view,narrow){
    if(!view.large)return 12
    if(view.mode==='询问')return narrow?12:20
    return narrow?6:12
  }
  function filter(items,{kind='全部',rank='',element='',search='',sort='',budget=null}){
    const terms=search.trim().split(/\s+/).filter(Boolean)
    const matches=items.filter(t=>
      (!rank||t.def.品质===rank)&&(!element||t.element===element)&&
      (budget==null||!t.lock&&t.row.报价!=null&&t.row.报价<=budget)&&
      terms.every(word=>t.keywords.includes(word)))
    const list=matches.filter(t=>kind==='全部'||t.kind===kind)
    const levels='凡黄玄地天'
    if(sort==='rank')list.sort((a,b)=>levels.indexOf(b.def.品质)-levels.indexOf(a.def.品质))
    if(sort==='asc'||sort==='desc'){
      const key=sort==='asc'?1:-1
      list.sort((a,b)=>{
        const x=a.row.报价,y=b.row.报价
        return x==null||y==null?Number(x==null)-Number(y==null):key*(x-y)
      })
    }
    return {list,matches}
  }
  function order(items,cart){
    let total=0,priced=0,pending=0
    const lines=[]
    for(const item of items){
      const {row,max}=item
      const n=cart.get(row.ref)
      if(!n)continue
      if(!Number.isInteger(n)||n<1||n>max)throw Error('请核对可选数量')
      const buy=row.意图==='购买'
      const price=buy&&row.报价!=null?row.报价*n:null
      if(price!=null){total+=price;priced++}
      else if(buy)pending++
      const suffix=row.意图==='询问'?'的详情':row.数量>1?n+' 份':''
      const marker='【展示 '+row.ref+'】'
      const text='我想'+row.意图+'「'+row.定义.名称+'」'+suffix+marker+'。'
      lines.push({item,n,price,text,marker})
    }
    return {lines,total,priced,pending}
  }

  // 只撤回自己先前写入且仍完整的句子。玩家改写过的意向留在原处，由本人核对。
  function revise(value,previous,lines){
    for(const sentence of previous){
      const pos=value.indexOf(sentence)
      if(pos===-1)continue
      const start=pos>0&&value[pos-1]==='\n'?pos-1:pos
      value=value.slice(0,start)+value.slice(pos+sentence.length)
    }
    const written=[]
    for(const {text,marker} of lines){
      if(value.includes(marker))continue
      value+=(value?'\n':'')+text
      written.push(text)
    }
    return {value,written,skipped:lines.length-written.length}
  }
  return {goods,layout,pageSize,filter,order,revise}
})()
