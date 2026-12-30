// 酒馆与 file: 试阅共用的可编辑路径。只接收人物实例，不读取人物书。
;(() => {
  const groups=[
    ['性器信息',[['oral','口腔唇舌'],['breasts','胸乳形态'],['vaginal','密处甬道'],['anal','后庭特征']]],
    ['体质与反应',[['elementBasis','体质与五行'],['responseStyle','亲密反应']]],
    ['状态差异',[['virginityNote.intact','尚存时'],['virginityNote.lost','已损后']]]
  ].map(([title,fields])=>({title,fields:fields.map(([key,label])=>({path:'私密档案.'+key,label}))}))
  const traits=['元阴','元阳'].map(label=>({label,path:'体质.'+label}))
  const options=['尚存','已损','不具备','未详']
  const values=[true,false,null,undefined]
  const text=v=>options[values.indexOf(v)]??'未详'
  const known=new Set([...traits,...groups.flatMap(g=>g.fields)].map(f=>f.path))
  const adult=age=>Number.isFinite(age)&&age>=18
  function read(person,path){
    const [root,k,branch]=path.split('.')
    const v=person[root]?.[k]
    if(root==='体质')return text(v)
    const entry=branch?v?.[branch]:v
    return typeof entry==='string'?entry:''
  }
  function write(person,path,value){
    if(!known.has(path))throw Error('无法修改该字段。')
    const [root,k,branch]=path.split('.')
    if(root==='体质'){
      const n=options.indexOf(value)
      if(n<0||!person.体质)throw Error('请核对体质与性征状态。')
      if(values[n]===undefined)delete person.体质[k]
      else person.体质[k]=values[n]
      return
    }
    if(typeof value!=='string'||value.length>12000)throw Error('请将每项内容控制在 12000 字以内。')
    const profile=person.私密档案??={gate:{nsfwOnly:true}}
    if(branch){
      if(typeof profile[k]==='string')throw Error('旧档仅有一段状态记录，请先保留原文。')
      ;(profile[k]??={})[branch]=value
    }else profile[k]=value
  }
  function branch(body,sex){
    const yin=body?.元阴,yang=body?.元阳
    const value=sex==='男'?yang:sex==='女'?yin:
      typeof yin==='boolean'&&yang==null?yin:typeof yang==='boolean'&&yin==null?yang:undefined
    return value===true?'intact':value===false?'lost':''
  }
  function rows(person,age,sex){
    if(!adult(age))return []
    const current=branch(person.体质,sex)
    return groups.flatMap(({fields})=>fields.flatMap(({path,label})=>{
      if(path.includes('.virginityNote.')&&path.split('.').at(-1)!==current)return []
      const v=read(person,path).trim()
      return v?[[label,v]]:[]
    }))
  }
  globalThis.RemakePrivateProfile={groups,traits,options,text,adult,read,write,rows,branch}
})()
