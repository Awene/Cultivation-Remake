export const painting={
  footwear:'月下问道/画稿/树下听雨·双履.webp',
  backdrop:'月下问道/画稿/树下听雨·遮挡底景.webp',
  eyelids:'月下问道/画稿/树下听雨·合眸.webp',
  rain:'月下问道/画稿/树下听雨.webp',
  vista:'月下问道/画稿/镜湖问月.webp',snow:'月下问道/画稿/雪谷巡山.webp',inn:'月下问道/画稿/萍水仙缘.webp',
  cover:'朱砂开局/画稿/封面.webp',meeting:'月下问道/画稿/山门相逢.webp',jade:'雪谷三式/画稿/玉阙.png',
  ascent:'月下问道/画稿/问道路.webp',sky:'月下问道/画稿/观星台.webp',
  'chapter-embers':'月下问道/画稿/开局故事/劫后余途.webp',
  'chapter-dream':'月下问道/画稿/开局故事/旧梦问道.webp',
  'chapter-keys':'月下问道/画稿/开局故事/笼中奇货.webp',
  'chapter-errand':'月下问道/画稿/开局故事/尘世一隅.webp',
  'chapter-disc':'月下问道/画稿/开局故事/问道之始.webp',
  'chapter-needles':'月下问道/画稿/开局故事/续根机缘.webp',
  'chapter-cakes':'月下问道/画稿/开局故事/仙子诱宠.webp',
  'chapter-spring':'月下问道/画稿/开局故事/守兽相候.webp',
  'chapter-grotto':'月下问道/画稿/开局故事/洞府遗珍.webp',
  'chapter-covenant':'月下问道/画稿/开局故事/精血养灵.webp',
  'relic-none':'月下问道/画稿/天地灵器/不携带.webp',
  'relic-none-wide':'月下问道/画稿/天地灵器/不携带·横幅.webp',
  'relic-gu':'月下问道/画稿/天地灵器/问心蛊.webp',
  'relic-gu-wide':'月下问道/画稿/天地灵器/问心蛊·横幅.webp',
  'relic-furnace':'月下问道/画稿/天地灵器/两仪合道炉.webp',
  'relic-furnace-wide':'月下问道/画稿/天地灵器/两仪合道炉·横幅.webp',
  'relic-ring':'月下问道/画稿/天地灵器/魔戒.webp',
  'relic-field':'月下问道/画稿/天地灵器/平然立场.webp',
  'relic-field-wide':'月下问道/画稿/天地灵器/平然立场·横幅.webp',
  cloud:'朱砂开局/画稿/云山.webp'
};

// 每族先男后女。双眼中点占原图宽、高的百分比，末项是圆头像中原图宽度与圆直径之比。
const portraits={};
function pair(race,key,male,female){
  portraits[race]=[male,female].map(([x,y,zoom],sex)=>{
    const id='hero-'+key+(sex?'-f':'-m');
    painting[id]='月下问道/画稿/九族主角/'+race+'_'+(sex?'女':'男')+'.webp';
    return {id,x,y,zoom};
  });
}
pair('人族','human',    [57,15.8,3.7],  [54.6,18.5,3.2]);
pair('神族','divine',   [55.4,20,3.4],  [55,24.3,3]);
pair('巫族','shaman',   [53.6,15.8,3.6],[46.6,19,3]);
pair('妖族','fox',      [54.6,18.7,3.6],[56.6,22.6,2.9]);
pair('灵族','spirit',   [51.6,23,3.1],  [57.4,21.1,2.9]);
pair('冥族','nether',   [42.6,16.5,3.5],[49.8,17.1,3.1]);
pair('物化生灵','vessel',[57,21.1,3.2],  [54.8,22.9,3.1]);
pair('魔族','demon',    [57.8,20.2,3.8],[51.6,23.5,3]);
pair('域外异类','astral',[55.2,19.8,4],  [57.6,21.6,3.4]);

export function portrait(race,sex){
  return portraits[race][sex];
}
