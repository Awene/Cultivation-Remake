import '../item-icons.mjs';

// 候选册只存图案描述，展开下拉时才绘制本次可见的图标。
export function insignia(spec){
  return RemakeIcons.icon(spec,{size:24});
}

export function chip(item,options){
  return '<i class="relic" aria-hidden="true">'+RemakeIcons.icon(item,options)+'</i>';
}
