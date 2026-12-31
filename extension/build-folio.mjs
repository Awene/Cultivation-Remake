// 共用定稿画面。按具名边界移除试阅入口和模拟数据，边界变化时让构建失败。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {runInNewContext,Script} from 'node:vm'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8').replaceAll('\r\n','\n')
const page=name=>read('../doc/美术/山河人物志/'+name)
const folder=new URL('cultivation-remake/ui/status/book/',import.meta.url)
const input=name=>page(name+'.js')
function boundary(text,key,from=0){
  const i=text.indexOf(key,from)
  if(i<0)throw Error('人物志画稿缺少 '+key)
  return i
}
function cut(text,a,b,replacement=''){
  const start=boundary(text,a)
  return text.slice(0,start)+replacement+'\n'+(b?text.slice(boundary(text,b,start+a.length)):'')
}
function patch(text,...entries){
  for(const [from,to] of entries){
    boundary(text,from)
    text=text.replaceAll(from,()=>to)
  }
  return text
}
const {icons,brush}=runInNewContext(page('../人物卷/样本.js')+'\n;folio.art')
const scripts=['"use strict"\nconst folio={art:'+JSON.stringify({icons,brush})+'}',read('folio/connect.js')]
scripts.push(patch(input('笔墨'),
  ["String(s ?? '').replaceAll('&','&amp;')","String(s ?? '').replace(/&(?!(?:amp|quot|lt|gt|#39);)/g,'&amp;')"],
  ['data-key="${key}"','data-key="${esc(key)}"']),input('纹印'),input('观画'),
  patch(input('人物'),["p.relation==='道侣'","p.partner"],["'山河人物志/雪谷/最近查看'","'山河人物志/最近查看/'+port.scope"]))

const study=cut(input('研习'),'    const on=isRunning','  function fee',[
  "    persist('su',{type:'move',id:a.id,enabled:!isRunning(p,a)})",
  "    return ''","  }"].join('\n'))
scripts.push(patch(study,["if(p.id!=='su'||!a)","if(model.battle)return '交锋中，战后可调整'\n    if(p.id!=='su'||!a)"],
  ['试阅配置仅保存在本机。','配置保存在当前候选。'],['试阅配方用素材名标识','按素材编号核对'],
  ['[type,name,count] of p.bag','[type,,count,,,,item] of p.bag'],['stock.set(name,(stock.get(name)','stock.set(item.id,(stock.get(item.id)'],
  ["x[1]===name)?.[6]","x[6]?.id===name)?.[6]"],['size:26})+esc(name)','size:26})+esc(entry.labels[entry.materials.indexOf(name)])'],
  ["const locked=historical()","const locked=model.traveling||historical()"],
  ['return reading(p,item,progress(p.rank))','return item[5]??null']))
let fight=cut(input('战况'),'  const sample={','  const parts=')
fight=cut(fight,'  function read(list)','  function pool(',[
  '  function read(list){',
  '    const me=list[0],held=escort.group(me)',
  '    const b=forDisplay(model.battle)',
  "    for(const u of b.units)u.portrait=u.person?avatar(list.find(x=>x.id===u.id)):RemakeIcons.icon(u,{kind:u.kind,name:u.name})",
  "    return {...b,me,held,pet:b.units.find(u=>u.主人==='su'&&!u.离场)}",
  '  }'].join('\n'))
scripts.push(patch(cut(fight,'  function toolbar()','  function refresh('),
  ["if(!own||own.离场","if(historical()||!own||own.离场"],["if(!order)return '<p class=\"fieldInactive\">'","if(historical())return '<p class=\"fieldInactive\">本楼记录只读</p>'\n    if(!order)return '<p class=\"fieldInactive\">'"],
    ["'item/'+name","'item/'+item[6].id"],
  ["+quoted(name),friends),","+quoted(name),item[8]?enemies:friends),"],
  ["if(u.name===pet?.name","if(u.名称===pet?.rawName"],
  ['{page,toolbar,exampleId,activate','{page,activate'],["button('scene:fight','试阅雪谷交锋'+icon('next'),'','textLink')","''"],
  ["if(view.scene!=='fight')return","if(!model.battle?.units.length)return"]))
scripts.push(patch(input('舆图'),
  ["globalThis.folioMapRoot||new URL('../../../map/',document.baseURI).href","port.mapRoot"],
  ['globalThis.folioMapAssets','port.atlas'],['if(!packed)await','await'],
  ['if(near||ratio>2)','if(port.fullMap&&(near||ratio>2))'],['(p.art?', '(p.art&&(port.fullMap||packed?.[p.art])?']))
scripts.push(patch(input('消息'),['if(save===undefined)({save,story}=newsSample(list,view))','save=model.news;story=model.story']),
  cut(input('山河'),'function quests','function workshop'))
let edit=cut(input('校录'),'const reward','  const read=',"const register=(()=>{")
edit=cut(edit,'  function check','function editForm',[
  '  const sum=a=>a.reduce((n,x)=>n+x,0)',
  '  function current(id){const data=model.people.find(p=>p.id===id);return {seed:data,data}}',
  '  return {read,fields,validate,sum,current}',
  '})()'].join('\n'))
edit=cut(edit,'    if(p.item)','    if(p.time)',[
  "    group='行囊';number('purse','灵石')",
  "    p.bag.forEach(([,name],i)=>{number('bag.'+i+'.2',name+'数量');prose('bag.'+i+'.3',name+'描述',1200)})",
  "    group='随行'",
  "    p.entourage.forEach((u,i)=>{",
  "      const k='entourage.'+i+'.'",
  "      field(k+'别名',u.名称+'称呼');prose(k+'描述',u.名称+'描述',600)",
  "      if(u.类别==='灵兽')field(k+'rank',u.名称+'境界')",
  "    })"].join('\n'))
edit=cut(edit,'      for(const [k,label] of Object.entries({month:', '    return entries',[
  "      number('time.month','月',12,1);number('time.day','日',31,1);number('time.second','秒',7199)",
  "      for(const [k,label] of Object.entries({hour:'时辰',weather:'天气',sect:'所在',where:'具体地点'}))field('time.'+k,label,'text',64)",
  '    }'].join('\n'))
edit=cut(edit,'    register.write(p,f.path,v)',null,[
  '    changes[f.path]=v','  }',
  "  if(!Object.keys(changes).length)return '资料未变。'",
  "  return persist(id,{type:'edit',fields:changes})",'}'].join('\n'))
scripts.push(patch(edit,
  ["=>number('meters.'","=>i%2===0&&number('meters.'"],['if(p.time){','if(p.time&&!model.traveling){'],
  ["if(p.id==='su'||p.story)prose('story'","prose('story'"],
  ["if(p.bodyDesc!=null)","if(p.body)"],["if(p.traitText!=null)","if(p.body)"],
  ['只修改本机试阅。','只修改本楼当前候选。'],['还原样例','撤销编辑'],['function saveChanges','async function saveChanges'],
  ['const data=new FormData(form)','const data=new FormData(form),changes={}'],
  ['if(!register.validate(f,v))',[
    'const old=register.read(p,f.path)',
    "    if(f.kind==='elements'?v.length===old.length&&[...v].every(k=>old.includes(k)):f.kind==='number'?v===old:raw===(old??''))continue",
    '    if(!register.validate(f,v))'].join('\n')],
  ['v=esc(raw)','v=escapeText(raw)'],['+esc(f.label)+','+escapeText(f.label)+']))
scripts.push(patch(input('换画'),["indexedDB.open('山河人物志·立绘',1)","indexedDB.open('山河人物志·立绘/'+port.scope,1)"],
  ['更新本机试阅','更新本机立绘']),input('状态'))
scripts.push(patch(input('根基'),
  ['1000*delta[1]','Math.floor(p.scale*(10+stats[1])/10)-Math.floor(p.scale*(10+p.stats[1])/10)'],
  ['1000*delta[2]','Math.floor(p.scale*(10+stats[2])/10)-Math.floor(p.scale*(10+p.stats[2])/10)'],
  ['p.assigned[i]+n<2','n<p.limits[i]'],['p.assigned[i]+delta[i]<2','delta[i]<p.limits[i]'],['v+p.assigned[j]>2','v>p.limits[j]'],
  ["元婴突破共 '+reward+' 点，每项累计最多加 2 点。","待分配 '+p.unspent+' 点。"],
  ["const val=register.read(seed,f.path)","const val=register.read(seed,f.path)??''"],
  ['dirty=reset=true','dirty=false;reset=true'],
  ['const msg=saveChanges','const msg=await saveChanges'],['还原此人的资料、功法配置和已分配点数，并撤销本次换图？已保存的立绘会保留。点击保存后生效。','撤销本次编辑和未保存的换图？'],
  ['已载入初始样例。保存后生效。','已撤销本次编辑。']))
scripts.push(patch(cut(input('衣装'),'  function initial','  function options',[
  "  function change(p,key){",
  "    if(locked(p))return ''",
  "    const [slot]=p.gear[view.slot],remove=key==='remove'",
  "    persist(p.id,{type:'equipment',slot,remove,id:remove?model.people[0].gear[view.slot][5].id:key.slice(5)})",
  "    return ''","  }"].join('\n')),['initial,restore,project,','']))
scripts.push(patch(input('行囊'),['materials.includes(name)','materials.includes(x[6].id)'],['materials[0]===name','materials[0]===x[6].id']))
let allies=cut(input('随行'),'  // 试阅里的','  const numbers=',"  const rawName=u=>u.名称")
allies=cut(allies,'  function group(p)','  function current(p',[
  '  function group(p){',
  '    const cfg=p.出战配置',
  '    return p.entourage.map((x,index)=>{',
  '      const [health,mana]=numbers(x)',
  '      return {...x,index,name:x.别名,text:x.描述,health,mana,出战:cfg?.类别===x.类别&&cfg.名称===x.名称}',
  '    })',
  '  }'].join('\n'))
scripts.push(patch(cut(allies,'    const data=structuredClone(register.current(p.id).data)','  function repair',[
  "    persist(p.id,{type:'partner',kind:u.出战?'收回':u.类别,beast:model.people[0].entourage[u.index].名称})","    return ''","  }"].join('\n')),['search,available,repair','search,repair'],
  ['qty.max=x[2]','qty.max=Math.min(9999,x[2])'],['disabled=n>=x[2]','disabled=n>=Number(qty.max)']))
let ui=cut(input('试阅'),'// 三个情境','const base=')
ui=cut(ui,'function restore()','function landscape',[
  "let view={...base,...port.previous,scene:model.battle?'fight':'walk',local:port.local,night:RemakeTheme.dark}",
  "if(!people.some(p=>p.id===view.person))Object.assign(view,{person:'su',group:'主角',tab:'详情'})",
  'function reflect(){port.remember(view)}',
  'function historical(){return port.readonly}'].join('\n'))
ui=cut(ui,'  if(battlePreview){','  book.innerHTML=landscape')
ui=cut(ui,'// 沿用酒馆','function pickPerson')
ui=cut(ui,"    case 'archive':","    case 'night':")
ui=cut(ui,"    case 'fold':","    case 'world':","    case 'fold':port.fold();return\n    case 'live':case 'local':port.switchLocal(action==='local');return")
ui=cut(ui,'      const result=register.save(p.id',"    case 'spares':","      persist(p.id,{type:'follow',follow:star});return\n    }")
ui=cut(ui,"  if(battlePreview&&event.target.id===",'  if(battleView.change')
ui=cut(ui,"$('.skip').addEventListener",null,read('folio/ready.js').trimEnd())
scripts.push(patch(ui,["scene==='old'?","port.old?"],['correct=historical()||fold','correct=historical()||model.battle||fold'],
  ['date.month}', 'date.month}月'],['date.day}', 'date.day}日']))
const js=scripts.join('\n;\n')
  .replace(/^\s*\/\/[^\n]*(试阅|样本|样例|示例)[^\n]*/gm,'')
  .replaceAll("icon('snow')", "date.weather?icon('snow'):''")
  .replaceAll(".split(': ')",".split(/[:：]\\s*/)")
  .replaceAll("key.split(':')","key.split(/:(.*)/s)")
new Script(js)
const css=[...page('index.html').matchAll(/href="([^"]+\.css)"/g)].map(m=>page(m[1])).join('\n')
  .replace(/url\("([^"]+)"\)/g,(_,path)=>'var(--art-'+path.split('/').at(-1).split('.')[0]+')')+read('folio/frame.css')
for(const [file,text] of [['volume.js',js],['volume.css',css]]){
  if(process.argv.includes('--check')){
    if(text!==read('cultivation-remake/ui/status/book/'+file))throw Error('请运行 node extension/build-folio.mjs 同步 '+file)
  }else{
    mkdirSync(folder,{recursive:true})
    writeFileSync(new URL(file,folder),text)
  }
}
