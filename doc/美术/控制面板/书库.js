// 试阅有自己的浏览器存储。每版只保存相对官方底稿的改动，不修改插件、人物实例或地图拓扑。
;(() => {
  const cache=new Map()
  const prefix='remake.preview.desk.v2.'
  Panel.load=(key,fallback)=>{
    if(cache.has(key))return structuredClone(cache.get(key))
    try{
      const value=localStorage.getItem(prefix+key)
      return value===null?fallback:JSON.parse(value)
    }catch{return fallback}
  }
  Panel.store=(key,value)=>{
    cache.set(key,structuredClone(value))
    try{
      localStorage.setItem(prefix+key,JSON.stringify(value))
      return true
    }catch{return false}
  }
  const titles=['凡界与三陆','修行与通商','修士惯例与族群','传音与符信','物件与生死']
  const shape={
    person:['称号','别名','常驻地','势力','身份','公开概述','相貌','衣着偏好','行事作风','声气','常去之处','深交性情','深交轶事','深交忌讳'],
    place:['所属州','类别','简述','公开概述','地标','风俗与规矩','当地传闻','险情','主持人矛盾线索','主持人隐情'],
    global:['常驻正文']
  }
  const text=v=>typeof v==='string'?v:Array.isArray(v)?v.map(text).filter(Boolean).join('\n'):
    v&&typeof v==='object'?Object.entries(v).map(([k,v])=>k+'　'+text(v)).join('\n'):''
  const schema=(kind,values=[])=>Object.fromEntries(shape[kind].map((k,i)=>[k,text(values[i])]))
  function profile(n){
    const p=n.layers?.public||{},d=n.layers?.deep||{}
    return {id:n.id,name:n.name,kind:'person',fields:schema('person',[
      n.title||n.role,n.aliases?.join('、'),n.home,n.faction,p.identity||n.role,n.summary,p.appearance,
      p.stylePreference,p.manner,p.voice,p.habitualPlaces,d.core,d.anchors,d.taboos])}
  }
  function locationEntry(n,domain,type){
    const p=n.public||{},g=n.gm||{}
    return {id:n.id,name:n.name,kind:'place',fields:schema('place',[
      domain,type||n.template||n.type,n.brief,p.overview,
      p.landmarks?.map(l=>typeof l==='string'?l:[l.name,l.desc].filter(Boolean).join('　')),
      p.rules,p.loreHooks,p.dangerHint,g.tension,
      g.secrets?.map(s=>typeof s==='string'?s:[s.scope,s.text].filter(Boolean).join('　'))])}
  }
  const ensure=(ok,message)=>{if(!ok)throw Error(message)}
  const validName=(s,max=64)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u001f]/.test(s)
  const uid=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-')
  const byPriority=id=>(a,b)=>Number(b.id===id)-Number(a.id===id)
  function library(){
    const {id:revision,data,worldRules}=Panel.base
    const people=data.npcCatalog.map(profile).sort(byPriority('npc_fj_04_002'))
    const places=data.loreDomains.flatMap(({domain,areas,nodes})=>[
      locationEntry(domain,domain.name,'大域'),...areas.map(a=>locationEntry(a,domain.name,'圈地')),
      ...nodes.map(n=>locationEntry(n,domain.name))
    ]).sort(byPriority('loc_fj_04_001'))
    const defaults=[...people,...places,...worldRules.split('\n').map((v,i)=>({
      id:'base-rule-'+i,kind:'global',name:titles[i]??'常驻设定'+(i+1),fixed:true,fields:schema('global',[v])
    }))]
    const index=new Map(defaults.map(row=>[row.id,row]))
    ensure(index.size===defaults.length,'官方条目编号重复。')
    const key='world.'+revision
    const official={id:'official',name:'官方 · 凡界初卷',official:true,entries:[]}
    function normalize(raw){
      ensure(raw&&typeof raw==='object'&&Object.hasOwn(shape,raw.kind)&&typeof raw.id==='string','条目类型或编号无效。')
      const {id,kind,name,fields}=raw
      const base=index.get(id)
      ensure(base?base.kind===kind:/^local-[a-f0-9-]{12,64}$/.test(id),'无法匹配底稿条目。')
      if(raw.deleted){
        ensure(base&&!base.fixed,'不能移除固定设定。')
        return {id,kind,deleted:true}
      }
      ensure(validName(name),'名称需为 1 至 64 个字符的单行文字。')
      ensure(!base?.fixed||base.name===name,'固定分组不能更名。')
      ensure(fields&&Object.keys(fields).length===shape[kind].length&&shape[kind].every(k=>
        typeof fields[k]==='string'&&fields[k].length<=30000),'字段不符合本版格式，或单项超过三万字。')
      if(kind==='global')ensure(fields.常驻正文.trim(),'常驻正文不能为空。')
      return {id,kind,name:name.trim(),fields:schema(kind,shape[kind].map(k=>fields[k]))}
    }
    function validated(entries){
      ensure(Array.isArray(entries),'找不到修改清单。')
      const result=entries.map(normalize)
      ensure(new Set(result.map(x=>x.id)).size===result.length,'文件中存在重复编号。')
      return result
    }
    let chosen='official',personal=[],temporary=false
    const loaded=Panel.load(key,null)
    if(loaded){
      try{
        const used=new Set(['official'])
        personal=loaded.books.map(b=>{
          ensure(/^book-[a-f0-9-]{12,64}$/.test(b.id)&&validName(b.name,36)&&!used.has(b.id),'副本格式有误。')
          used.add(b.id)
          return {id:b.id,name:b.name,entries:validated(b.entries)}
        })
        if(used.has(loaded.chosen))chosen=loaded.chosen
      }catch{throw Error('本机世界书副本格式损坏，已停止覆盖。')}
    }
    const current=()=>personal.find(b=>b.id===chosen)??official
    const info=b=>({id:b.id,name:b.name,official:!!b.official})
    const persist=()=>{temporary=!Panel.store(key,{books:personal,chosen})}
    function writable(){
      const b=current()
      ensure(!b.official,'请先另存一份个人世界书。')
      return b
    }
    function list(kind,{deleted=false}={}){
      const entries=current().entries.filter(x=>x.kind===kind)
      const changes=new Map(entries.map(row=>[row.id,row]))
      const rows=defaults.filter(row=>row.kind===kind).map(base=>{
        const update=changes.get(base.id)
        return !update?base:update.deleted?{...base,deleted:true}:{...base,...update,changed:true}
      })
      return [...entries.filter(x=>!index.has(x.id)).map(x=>({...x,added:true})),...rows.filter(r=>deleted||!r.deleted)]
    }
    function fork(name,entries=current().entries){
      ensure(validName(name,36),'版本名需为 1 至 36 个字符的单行文字。')
      name=name.trim()
      ensure(![official,...personal].some(b=>b.name===name),'这个版本名已经使用，请换一个。')
      chosen='book-'+uid()
      personal.push({id:chosen,name,entries:structuredClone(entries)})
      persist()
    }
    const format='remake.preview.worldbook/1'
    return {
      schema:kind=>schema(kind),active:()=>info(current()),books:()=>[official,...personal].map(info),
      original:id=>structuredClone(index.get(id)),volatile:()=>temporary,
      list,fork,
      select(id){
        ensure([official,...personal].some(b=>b.id===id),'版本已不存在。')
        chosen=id
        persist()
      },
      drop(id){
        ensure(id===writable().id,'只能删除当前个人副本。')
        personal=personal.filter(b=>b.id!==id)
        chosen='official'
        persist()
      },
      save({id,kind,name,fields}){
        const b=writable()
        const clean=normalize({id:id||'local-'+uid(),kind,name,fields})
        const old=list(kind)
        if(id)ensure(old.some(r=>r.id===id),'条目已移除，请重新选择。')
        if(!id||old.find(r=>r.id===id)?.name!==clean.name)
          ensure(!old.some(r=>r.id!==id&&r.name===clean.name&&
            (kind!=='place'||r.fields.所属州===fields.所属州)),'已经存在同名条目，请使用其他名称。')
        b.entries=b.entries.filter(r=>r.id!==id)
        const base=index.get(id)
        if(!base||base.name!==clean.name||JSON.stringify(base.fields)!==JSON.stringify(clean.fields))b.entries.push(clean)
        persist()
        return clean
      },
      restore(id){
        const b=writable()
        ensure(index.has(id),'没有对应的官方条目。')
        b.entries=b.entries.filter(r=>r.id!==id)
        persist()
      },
      remove(id){
        const b=writable(),base=index.get(id)
        ensure(!base?.fixed,'固定分组只能编辑正文。')
        b.entries=b.entries.filter(r=>r.id!==id)
        if(base)b.entries.push({id,kind:base.kind,deleted:true})
        persist()
      },
      exportFile(){
        const {name,entries}=writable()
        const file=new Blob([JSON.stringify({format,revision,name,entries},null,2)],{type:'application/json'})
        const a=document.createElement('a')
        a.href=URL.createObjectURL(file)
        a.download=name.replace(/[<>:"/\\|?*]/g,'_')+'-世界书.json'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),5000)
      },
      async importFile(file){
        ensure(file.size<=32*1024*1024,'修改文件过大，请检查是否选错文件。')
        const before=current()
        let body
        try{body=JSON.parse(await file.text())}catch{throw Error('请选用导出的 JSON 世界书。')}
        ensure(before===current(),'读取时已切换版本，请重新导入。')
        ensure(body?.format===format&&body.revision===revision,'世界书格式或官方底稿版本不匹配。')
        ensure(validName(body.name,36),'缺少有效的版本名。')
        let i=1,name=body.name.trim()
        while([official,...personal].some(b=>b.name===name))name=body.name.slice(0,26)+' · 导入 '+i++
        fork(name,validated(body.entries))
      }
    }
  }
  let api
  Panel.world=()=>api??=library()
})()
