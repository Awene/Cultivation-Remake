// 供主线研习和离场自练共用。这里只算工作量，不触发时钟。
import { 技艺参考 } from './scales.mjs';
import { 境界标尺 } from './cultivation.mjs';

export const 专精占比=.08;
export const 工作量=x=>x+x*x/2;
export const 专精年数=阶段=>(阶段.标准年数??境界标尺({大境界:'炼气',小境界:'前期'}).标准年数)*专精占比;

// x=T/K。自练消耗的标准工作量是 (1+x)dx，写成增量以免短时练习丢失精度。
export function 自练增量(x,w){
  return 2*w/(Math.sqrt((1+x)**2+2*w)+1+x);
}
export function 自练后(原值,K,年数,年限){
  return 原值+K*自练增量(原值/K,工作量(技艺参考.专精)*年数/年限);
}
