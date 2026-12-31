// 随扩展单独打包。共享云山底图已由开局收录。
export const prosePaintings={
  li:'../../doc/美术/楼末合卷/厉无常.png',
  crossing:'../../doc/美术/交锋战报/画稿/藏雪与双剑.png',woman:'../../doc/美术/山河人物志/女修剪影.png',
  fox:'../../doc/美术/遭遇妖兽/画稿/青丘狐.webp',crow:'../../doc/美术/遭遇妖兽/画稿/火鸦.webp',
  tiger:'../../doc/美术/遭遇妖兽/画稿/白额虎.webp',companion:'../../doc/美术/山河人物志/随行剪影.png',
  battle:'../../doc/美术/交锋战报/画稿/雪谷.png',
  'craft-pill':'../../doc/美术/生产加工/画稿/金炉.webp','craft-seal':'../../doc/美术/生产加工/画稿/书符.webp',
  'craft-forge':'../../doc/美术/生产加工/画稿/锻台.webp','craft-material':'../../doc/美术/生产加工/画稿/玉臼.webp',
  studio:'../../doc/美术/生产加工/画稿/丹房.webp',forge:'../../doc/美术/生产加工/画稿/铸坊.webp',
  seasons:'楼首时地/四时山水.png',
  contract:'历练委托/画稿/云纹契卷.png',
  root:'散功重修/画稿/换根.png', retrain:'散功重修/画稿/散功.png',
  lotus:'体质变更/画稿/金脉玉莲.png', book:'典籍参悟/画稿/开卷.png',
  news:'坊间传闻/闻录小景.png', atlas:'楼末合卷/卷末图笺.png',
  crane:'雪谷三式/画稿/鹤信.png', silhouette:'山河人物志/男修剪影.png'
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
  const relative=key==='cloud'?'opening/media/cloud.webp':'prose/media/'+proseFile(key)
  const fallback=new URL('../'+relative,import.meta.url).href
  return resolver?.url('ui/'+relative,fallback)??fallback
}
