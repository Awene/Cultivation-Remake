// 一份 scene 对应一次净结算。逐笔保留原序和出处，不把同名物品合并。
const 读取交割=({panel,details=[]})=>{
  const goods=[],notes=[]
  let money=null
  const lines=panel?.data?.变化
  if(panel?.type==='scene'&&panel.data?.标题==='资产变动'&&Array.isArray(lines)){
    lines.forEach((text,index)=>{
      if(typeof text!=='string'||!text.trim())return
      const pay=text.match(/^(?:与(.+?)结算，)?灵石 ([+-]\d+)，余额 (\d+)$/)
      if(pay&&!money){
        money={who:pay[1],delta:BigInt(pay[2]),balance:BigInt(pay[3])}
        return
      }
      const match=text.match(/^(交割获得|移出|从([^「」]+)收取|交给([^「」]+))「([^「」]+)」(?:×([1-9]\d*))?$/)
      if(!match){
        notes.push(text)
        return
      }
      const [,action,from,to,name,count]=match
      const detail=details?.[index]
      const attached=detail?.line===text&&detail.def?.名称===name&&detail.info
      goods.push({index,name,count:BigInt(count??1),incoming:action==='交割获得'||!!from,who:from||to,
        detail:attached?detail:null})
    })
  }
  return {goods,money,notes}
}
