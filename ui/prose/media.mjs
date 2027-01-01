import '../companion-art.js'
import {原型库} from '../../lib/companions/catalog.mjs'
RemakeCompanionArt.setMedia(art,new Map(原型库.flatMap(p=>p.名.map(name=>[p.类别+'/'+name,p.形]))))

// 随扩展单独打包。共享云山底图已由开局收录。
export const prosePaintings={
  li:'楼末合卷/厉无常.png',han:'雪谷三式/画稿/韩映雪.png',
  crossing:'交锋战报/画稿/藏雪与双剑.png',woman:'山河人物志/女修剪影.png',
  fox:'遭遇妖兽/画稿/青丘狐.webp',crow:'遭遇妖兽/画稿/火鸦.webp',
  tiger:'遭遇妖兽/画稿/白额虎.webp',companion:'山河人物志/随行剪影.png',
  battle:'交锋战报/画稿/雪谷.png',
  'craft-pill':'生产加工/画稿/金炉.webp','craft-seal':'生产加工/画稿/书符.webp',
  'craft-forge':'生产加工/画稿/锻台.webp','craft-material':'生产加工/画稿/玉臼.webp',
  studio:'生产加工/画稿/丹房.webp',forge:'生产加工/画稿/铸坊.webp',
  seasons:'楼首时地/四时山水.png',
  contract:'历练委托/画稿/云纹契卷.png',
  root:'散功重修/画稿/换根.png', retrain:'散功重修/画稿/散功.png',
  lotus:'体质变更/画稿/金脉玉莲.png', book:'典籍参悟/画稿/开卷.png',
  news:'坊间传闻/闻录小景.png', atlas:'楼末合卷/卷末图笺.png',
  scroll:'雪谷三式/画稿/松雪.png',crane:'雪谷三式/画稿/鹤信.png', silhouette:'山河人物志/男修剪影.png'
}
let resolver
export const proseFile=id=>id+(prosePaintings[id].endsWith('.webp')?'.webp':'.png')
export function setProseArt(art){resolver=art}
export function openingArt(id){
  const path='ui/opening/media/'+id+'.webp'
  const fallback=new URL('../../'+path,import.meta.url).href
  return resolver?.url(path,fallback)??fallback
}
export function art(key){
  if(key==='mechanism'){
    const path='ui/status/book/media/机关与蛟龙剪影.png'
    const fallback=new URL('../../'+path,import.meta.url).href
    return resolver?.url(path,fallback)??fallback
  }
  const relative=key==='cloud'?'opening/media/cloud.webp':'prose/media/'+proseFile(key)
  const fallback=new URL('../'+relative,import.meta.url).href
  return resolver?.url('ui/'+relative,fallback)??fallback
}
