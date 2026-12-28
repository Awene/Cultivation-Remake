import { 大境界 } from '../../lib/balance/prices.mjs';
import { 境界项 } from '../../lib/character/profile/model.mjs';
import { icon, brush } from './icons.mjs';

// 只从人物工具的有效组合中取值，分期切换时不对境界编号做小数加减。
const levels=大境界.map((name,i)=>({
  name, stages:境界项.filter(([L])=>Math.floor(L)===i)
}));
const phases=levels[1].stages.map(([,name])=>name.slice(levels[1].name.length));
const stageIndex=L=>levels[Math.floor(L)].stages.findIndex(([value])=>value===L);

export function realmTrigger(L){
  const group=levels[Math.floor(L)],i=stageIndex(L);
  return '<button type="button" class="realmPicker" data-a="chooseRealm" aria-haspopup="dialog" aria-label="起始境界，'+group.stages[i][1]+'">'+
    '<span>起始境界</span><i></i><b>'+group.name+'</b>'+(L?'<em>'+phases[i]+'</em>':'')+icon('select')+'</button>';
}

// 弦月、半月、满月。下方云纹保持不动，只在改选时转动外圈。
function lunar(i){
  const shape=['M28 10a18 18 0 1 1 0 36A21 21 0 0 0 28 10Z',
    'M28 10a18 18 0 1 1 0 36Z','M28 10a18 18 0 1 1 0 36 18 18 0 1 1 0-36Z'][i];
  return '<svg viewBox="0 0 56 56" fill="none" aria-hidden="true">'+
    '<g stroke="currentColor" stroke-width=".9" class="lunarRing"><path d="M5 25A23 23 0 0 1 46 14M51 31A23 23 0 0 1 10 42"/>'+
    '<path d="M49 16l1 4 3 1-3 1-1 4-1-4-3-1 3-1ZM7 30l1 4 3 1-3 1-1 4-1-4-3-1 3-1Z" fill="currentColor" stroke="none"/></g>'+
    '<circle cx="28" cy="28" r="18" fill="var(--tint)" stroke="currentColor" stroke-width=".8"/>'+
    '<path d="'+shape+'" fill="currentColor"/>'+
    '<path d="M12 36h14c5 0 4-5 1-5-1.6 0-3 1-3 2H14M7 40h22c6 0 5-5 2-5" stroke="var(--paper)" stroke-width="2.8" stroke-linecap="round"/>'+
    '<path d="M12 36h14c5 0 4-5 1-5-1.6 0-3 1-3 2H14M7 40h22c6 0 5-5 2-5" stroke="var(--etch)" stroke-width=".9" stroke-linecap="round"/></svg>';
}

export function chooseRealm(L,{open,modal,art,commit}){
  let major=Math.floor(L),phase=stageIndex(L);
  const panels=levels.map(({name},i)=>
    '<button type="button" data-major="'+i+'" style="--order:'+i+'" aria-pressed="'+(major===i)+'">'+
    '<span>'+name+'</span><i aria-hidden="true"></i></button>').join('');
  const moons=phases.map((name,i)=>'<button type="button" data-phase="'+i+'" aria-pressed="'+(!!major&&phase===i)+'">'+lunar(i)+'<span>'+name+'</span></button>').join('');
  open('起始境界','<div class="realmPage">'+
    '<div class="realmScreens" role="group" aria-label="大境界">'+panels+'</div>'+
    '<div class="realmSteps" role="group" aria-label="小境界">'+moons+'<p>凡人尚未入道，不分前、中、后期。</p></div>'+
    '<div class="realmEnd"><output aria-live="polite"></output>'+
    '<button type="button" class="commitBody">'+brush+'<span>定下境界</span>'+icon('next')+'</button></div></div>');
  modal.dataset.panel='realm';
  const page=modal.querySelector('.realmPage'),line=page.querySelector('.realmSteps');
  page.style.setProperty('--mountains','url("'+art('ascent')+'")');
  const chosen=()=>levels[major].stages[major?phase:0];
  function sync(){
    for(const button of page.querySelectorAll('[data-major]')){
      button.setAttribute('aria-pressed',Number(button.dataset.major)===major);
    }
    for(const button of line.querySelectorAll('button')){
      button.disabled=!major;
      button.setAttribute('aria-pressed',!!major&&Number(button.dataset.phase)===phase);
    }
    line.classList.toggle('mortalStage',!major);
    page.querySelector('output').textContent=chosen()[1];
  }
  sync();
  page.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled)return;
    if(button.hasAttribute('data-major'))major=Number(button.dataset.major);
    else if(button.hasAttribute('data-phase'))phase=Number(button.dataset.phase);
    else if(button.classList.contains('commitBody'))return commit(chosen()[0]);
    sync();
  });
}
