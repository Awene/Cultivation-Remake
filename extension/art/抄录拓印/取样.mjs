import {writeFileSync} from 'node:fs'
import {生成人物} from '../../../prototype/character/generate.mjs'
import {取样} from '../../../prototype/crafting/names.mjs'
import {执行典籍} from '../../../prototype/growth/books.mjs'
import {时空面板} from '../../../prototype/growth/scene.mjs'

const who='沈青舟',samples={}
const {人物,物品库,功法库}=生成人物({姓名:who,L:2,生平:[]},{随机:取样('研习')})
人物.持有.灵石=10000
人物.寿元={年龄:20,寿命:180,年内已过秒:0}
const base={人物:{[who]:人物},物品库,功法库,时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0},地点:{世界:'凡界',节点:'水府',节点名:'照水洞',具体地点:'石室'}}
function take(id,quantity,seconds){
  let save=structuredClone(base),nodes={}
  const p=save.人物[who]
  if(seconds)Object.assign(p.寿元,{年龄:179,年内已过秒:365*86400-seconds})
  const args={step:1,quantity}
  const book={realm:'筑基',quality:'凡',name:'寒江阵解',skill:'阵法'}
  if(id==='memory')args.artId=p.持有.功法[0]
  else if(id==='rubbing'){
    args.site='照水残碑'
    nodes={水府:{gm:{studies:[{site:args.site,place:'石室',rubbing:true,book:{...book,name:'潮汐残阵图',quality:'玄',completeness:70}}]}}}
  }else{
    const r=执行典籍(save,who,'generate_book',{step:1,...book})
    save=r.save
    args.bookId=r.书目.bookId
    save.人物[who].持有.物品[args.bookId]=1
  }
  const out=执行典籍(save,who,'scribe_book',args,[],nodes)
  const x=out.抄录,panel=时空面板(out.save,'1',out)
  panel.type='learning'
  panel.data.标题=x.方式+' · '+x.名称
  panel.data.变化.push('完成 '+x.完成册数+' / '+x.计划册数+' 册，现有 '+x.现有+' 册',
    '完整度 '+x.完整度+'%，灵石 −'+x.支出+'，余额 '+x.余额)
  const def=out.save.物品库[x.bookId]
  const visible=def&&Object.fromEntries(['名称','类型','大境界','品质','五行','五行精华'].filter(k=>def[k]!=null).map(k=>[k,def[k]]))
  samples[id]={panel,book:visible}
}
take('copy',3)
take('memory',1)
take('rubbing',1)
take('stop',3,10800)
take('zero',2,3600)
samples.old={panel:{type:'learning',data:{标题:'抄录 · 松风小记',变化:['抄得一册，余页字迹漫漶。']}}}
writeFileSync(new URL('样例.js',import.meta.url),'// 取样.mjs 生成，最后一例模拟旧楼。\nwindow.ScribeSamples='+JSON.stringify(samples,null,2)+'\n')
