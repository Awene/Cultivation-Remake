// 仅在离线战况试阅导出时生成。人物修行看回执，战况按同一门功法的实际效果选人。
import {生成装备,装备回执} from '../../../prototype/equipment/generate.mjs'
import {生成功法,功法回执} from '../../../prototype/arts/generate.mjs'
import {取样} from '../../../prototype/crafting/names.mjs'
import {品质表} from '../../../prototype/economy/value.mjs'
import example from '../../../prototype/combat/example.json' with {type:'json'}

// 战技演练穿上百工坊的同款高跟鞋。只支持近身，不占手持武器槽。
const shoes=生成装备({L:3,Q:品质表.indexOf('地'),名称:'踏雪穿云',位置:'足部',子类:'刀剑',
  描述:'黑缎高跟鞋，玄铁细跟，跟尖磨出三道锋棱。',倾向:'进攻',关键词:['穿透','暴击倍率'],攻击动作:{近身:'以鞋跟踢刺'}},
  {随机:取样(['战况试招','踏雪穿云'])})
export const 足部试样={...装备回执(shoes),五行精华:shoes.装备.五行精华}

export const 辅助试样=[
  ['回春诀','木','恢复气血'],['凝泉引','水','恢复灵气'],['金钟诀','金','获得护盾'],
  ['净尘诀','土','弱驱散'],['燃灯诀','火','获得蓄力']
].map(([名称,五行,效果])=>{
  const result=生成功法({类型:'辅助',名称,五行,L:4,Q:品质表.indexOf('玄'),关键词:[效果]},
    {随机:取样(['战况辅助',名称])})
  if(result.未匹配?.length)throw Error(名称+'未匹配 '+效果)
  return {id:'试阅/辅助/'+五行,...功法回执(result),特殊效果:result.功法.特殊效果}
})

// 战况专用的作战功法。保留实际特效，不能用描述或幻术名称判断能否命中。
export const 战技试样=[
  ['御物','飞雪引','水'],['咒法','引雷诀','木'],['神识','照心镜','金'],
  ['幻术','镜花水月','水'],['阵法','飞雪剑阵','水']
].map(([类型,名称,五行])=>{
  const result=生成功法({类型,名称,五行,L:4,Q:品质表.indexOf('玄')},{随机:取样(['战况试招',名称])})
  return {id:'试阅/战技/'+类型,...功法回执(result),特殊效果:result.功法.特殊效果}
})
战技试样.push({id:'试阅/战技/易容术',...example.战况.功法库.art_007,词条:[]})
