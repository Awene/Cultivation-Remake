import {writeFileSync} from 'node:fs'
import {生成人物} from '../../../prototype/character/generate.mjs'
import {取样} from '../../../prototype/crafting/names.mjs'
import {执行生产} from '../../../prototype/crafting/tools.mjs'
import {执行典籍} from '../../../prototype/growth/books.mjs'
import {时空面板} from '../../../prototype/growth/scene.mjs'

const who='沈青舟',samples={}
const {人物,物品库,功法库}=生成人物({姓名:who,L:4,生平:[]},{随机:取样('读书')})
人物.属性.悟性=20
人物.技艺.战斗类.阵法=0
人物.技艺.战斗类.神识=0
人物.技艺.生产类.炼丹=0
人物.战斗配装.装备栏={}
人物.运转功法={}
const base={人物:{[who]:人物},物品库,功法库,地点:{世界:'凡界',节点:'水府',节点名:'照水洞',具体地点:'石室'},时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}}
function take(key,config){
  let source=structuredClone(base),args={step:1},nodes={}
  if(config.site){
    args.site=config.site
    nodes={水府:{gm:{studies:[{...config,place:'石室'}]}}}
  }else{
    const r=config.form?执行生产(source,who,'generate_recipe',{step:1,...config}):执行典籍(source,who,'generate_book',{step:1,...config})
    source=r.save
    args.bookId=(r.生产??r.书目).bookId
    source.人物[who].持有.物品[args.bookId]=1
  }
  if(key==='stop'){
    const life=source.人物[who].寿元
    Object.assign(life,{年龄:life.寿命-1,年内已过秒:365*86400-7200})
  }
  const out=执行典籍(source,who,'study_book',args,[],nodes)
  const x=out.研读
  // 按 slice-session 的 study 分支整理本楼回执，时钟产生的变化可能排在书名之前。
  const panel=时空面板(out.save,'1',out),d=panel.data
  panel.type='study'
  d.标题=x.现场?'现场参悟 · '+(x.已读?'完成':'中断'):'研读 · '+x.结果
  d.变化.push((x.现场??x.名称)+' · '+x.境界+x.品质+'品',
    '技艺分 '+x.综合分+'，悟性修正 '+x.悟性修正+'，研读分 '+x.研读分+' ≥ 门槛 '+x.门槛+
    (x.参悟减难?'（原 '+x.原门槛+'，降低 '+x.参悟减难+'）':''))
  if(x.已读)d.变化.push('熟练度递减后保留 '+Number((x.效率*100).toFixed(2))+'%'+
    (x.所得倍率>1?'，参悟所得 +'+Number(((x.所得倍率-1)*100).toFixed(2))+'%':''))
  if(x.完整度<100)d.变化.push('完整度 '+x.完整度+'%，技艺收益保留 '+x.完整度**2/100+'%'+(x.仅感悟?'，残方未解锁':''))
  if(x.解锁)d.变化.push('掌握'+x.类别+'「'+x.解锁+'」')
  if(x.实得)d.变化.push(x.技艺+' +'+x.实得+'（'+x.原值+' → '+(x.原值+x.实得)+'）')
  const book=source.物品库[x.bookId]
  const art=x.类别==='功法'&&x.解锁?out.save.功法库[book?.内容?.功法ID??x.bookId]:null
  const visible=def=>def&&Object.fromEntries(['名称','大境界','品质','五行','五行精华','类型','形式'].filter(k=>def[k]!=null).map(k=>[k,def[k]]))
  samples[key]={panel,book:visible(book),reward:x.解锁?visible(art??{名称:x.解锁,大境界:x.境界,品质:x.品质}):undefined}
}
const art={name:'明心真诀',realm:'筑基',quality:'地',artType:'心法',element:'水',keywords:['参悟减难','参悟所得']}
const skill={name:'星斗阵解',realm:'元婴',quality:'凡',skill:'阵法'}
take('art',art)
take('recipe',{form:'丹药',keywords:['筑基丹方']})
take('study',skill)
take('partial',{form:'丹药',realm:'筑基',quality:'玄',completeness:65})
take('site',{site:'照水石壁',book:{...art,name:'照水心诀'}})
take('insight',{site:'北斗七星残阵',book:skill})
take('stop',art)
samples.old={panel:{type:'study',data:{标题:'研读',变化:['读罢半卷，略有所悟。']}}}
writeFileSync(new URL('样例.js',import.meta.url),'// 取样.mjs 生成，最后一例模拟旧楼。\nwindow.StudySamples='+JSON.stringify(samples,null,2)+'\n')
