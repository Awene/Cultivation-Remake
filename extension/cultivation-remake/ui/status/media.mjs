// 开发时直接沿用画稿。装包时复制这些文件，地图沿用开局的卷底与州名。
export const images=Object.fromEntries([
  '山河人物志/男修剪影.png','山河人物志/女修剪影.png','山河人物志/功法四景.png',
  '山河人物志/随行剪影.png','山河人物志/随行四景.png','山河人物志/机关与蛟龙剪影.png',
  '坊间传闻/闻录小景.png','楼末合卷/卷末图笺.png','朱砂开局/画稿/云山.webp','月下问道/画稿/雪谷巡山.webp'
].map(path=>[path.split('/').at(-1),path]))
export const fullMap=true
