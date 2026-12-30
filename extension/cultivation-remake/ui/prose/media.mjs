// 随扩展单独打包。共享云山底图已由开局收录。
export const prosePaintings={
  seasons:'楼首时地/四时山水.png',
  contract:'历练委托/画稿/云纹契卷.png',
  root:'散功重修/画稿/换根.png', retrain:'散功重修/画稿/散功.png',
  lotus:'体质变更/画稿/金脉玉莲.png', book:'典籍参悟/画稿/开卷.png',
  news:'坊间传闻/闻录小景.png', atlas:'楼末合卷/卷末图笺.png',
  crane:'雪谷三式/画稿/鹤信.png', silhouette:'山河人物志/男修剪影.png'
}
let resolver
export function setProseArt(art){resolver=art}
export function art(key){
  const relative=key==='cloud'?'opening/media/cloud.webp':'prose/media/'+key+'.png'
  const fallback=new URL('../'+relative,import.meta.url).href
  return resolver?.url('ui/'+relative,fallback)??fallback
}
