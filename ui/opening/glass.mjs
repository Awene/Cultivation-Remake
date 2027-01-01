import { icon } from './icons.mjs';

// 以现有画稿的山巅作窗楣，日夜模式共用星轨和远雁。
const arc='<svg viewBox="0 0 208 132" aria-hidden="true" class="dial" fill="none" stroke="currentColor">'+
  '<circle cx="104" cy="66" r="56" stroke-width=".65"/><circle cx="104" cy="66" r="52" stroke-dasharray=".5 4.04" stroke-width="2"/>'+
  '<ellipse cx="104" cy="66" rx="103" ry="19" transform="rotate(-21 104 66)" stroke-width=".7"/>'+
  '<path d="M32 66h26m92 0h25M104 3V22m0 91v17" stroke-width=".7"/>'+
  '<path d="M104 4l3 6-3 6-3-6zM156 66l4-3 5 3-5 3zM48 61l3 5-3 5-3-5zM104 118l3 4-3 5-3-5z" fill="currentColor"/>'+
  '<g class="satellites" fill="currentColor"><circle cx="58" cy="34" r="2.4"/><circle cx="141" cy="24" r="1.6"/><circle cx="150" cy="98" r="2"/>'+
  '<path d="M69 18q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5z"/></g></svg>';
const birds='<svg class="wildGeese" viewBox="0 0 124 54" fill="currentColor" aria-hidden="true">'+
  '<path d="M1 18q8-2 14 4 5-12 20-13-13 4-18 17l-3 1Q9 20 1 18M39 34q6-1 10 2 4-8 13-9-8 3-12 12l-2 1q-4-5-9-6M70 7q6-1 9 2 3-6 10-7-6 2-9 10h-2zM90 46q6-1 10 3 4-8 11-10-6 3-10 12h-2z"/></svg>';
const echo='<svg class="echo" viewBox="0 0 94 16" stroke="currentColor" fill="none" stroke-width=".8" aria-hidden="true">'+
  '<path d="M1 8h61Q85 8 83 2q-1-3-5 1-3 5 10 5H94M3 11h32q10 0 13-6T36 9M51 8q7 0 9 3 4 7 9 1M5 8l4-3 4 3-4 3z"/><circle cx="75" cy="8" r="1.6" fill="currentColor"/></svg>';
const landscapes={'开局目录':'ascent','开局预设':'sky','开局预算':'ascent','凡人技艺':'sky','调整头像':'sky','自选出生地':'ascent','性征设置':'sky','年岁与寿命':'sky'};
export function openGlass(modal,art,title,html,stamp=''){
  const same=modal.open&&modal.querySelector('h3')?.innerHTML===title;
  const content=modal.querySelector('.glassBody');
  const pos=same?content.scrollTop:0;
  const landscape=landscapes[title]||'snow';
  modal.dataset.panel='';
  modal.dataset.ridge=landscape;
  if(!same){
    modal.style.setProperty('--ridge','url("'+art(landscape)+'")');
    modal.style.setProperty('--shore','url("'+art('cloud')+'")');
    modal.innerHTML='<div class="glassHead"><div class="horizon" aria-hidden="true"><span class="lunarDisc"></span>'+arc+birds+'</div>'+
      '<div class="modalHead"><h3 id="dialog-title">'+title+'</h3>'+(stamp?'<b class="stamp">'+stamp+'</b>':'')+echo+
      '<button class="dismiss" data-a="close" aria-label="关闭">'+icon('close')+'</button></div></div><div class="glassBody"></div>';
  }
  const body=modal.querySelector('.glassBody');
  body.innerHTML=html;
  if(!modal.open)modal.showModal();
  body.scrollTop=pos;
}
