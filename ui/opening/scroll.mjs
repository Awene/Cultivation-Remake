// 朱印可按下或向左拖。用一张临时封皮遮住已排好的第二页，拖动只移动卷轴边和裁切线。
export function seal(){
  return '<button class="unroll" data-a="next" aria-label="开启仙途，点击或向左滑动入卷">'+
    '<span class="pullText">左滑入卷<svg aria-hidden="true" viewBox="0 0 180 16"><path d="M179 8H5l15-6M5 8l15 6M38 8l4-3 4 3-4 3Z"/><path class="trace" d="M25 8l10-5M25 8l10 5M16 8l10-5M16 8l10 5"/></svg></span>'+
    '<svg class="seal" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" stroke-width=".9"/>'+
    '<circle cx="32" cy="32" r="26" fill="currentColor"/><g stroke="#fff3ce" fill="none" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">'+
    '<circle cx="32" cy="32" r="23" stroke-width=".65"/><circle cx="39" cy="22" r="4"/>'+
    '<path d="M14 41 28 19l8 16 5-7 9 12M22 40l6-13 4 10M29 44l7-6 3 2 3-3 4 5M22 45h19M28 49h9"/></g></svg></button>';
}

export function bindScroll(book,motion,show,first){
  let drag,layer,animation,reveal,ignoreClick=false;
  const behind=t=>'translate3d('+(86*(1-t))+'%,0,0)';
  function prepare(){
    const skin=book.cloneNode(true);
    skin.removeAttribute('id');
    for(const e of skin.querySelectorAll('[id]'))e.removeAttribute('id');
    for(const e of skin.querySelectorAll('[data-a]'))e.removeAttribute('data-a');
    skin.dataset.motion='off';
    skin.classList.add('coverCopy');
    skin.querySelector('canvas').getContext('2d').drawImage(book.querySelector('canvas'),0,0);
    layer=document.createElement('div');
    layer.className='scrollSkin';
    layer.inert=true;
    layer.setAttribute('aria-hidden','true');
    layer.append(skin);
    document.body.append(layer);
    show(first());
    window.scrollTo(0,0);
  }
  function settle(commit,from){
    const current=layer;
    const duration=motion.enabled()?(commit?Math.max(260,780*(1-from)):265):0;
    const frame=t=>({transform:'translate3d('+(-101*t)+'%,0,0)'});
    const inside=t=>({transform:'translate3d('+(87*t)+'%,0,0)'});
    const end=commit?1:0, options={duration,easing:commit?'cubic-bezier(.24,.66,.19,1)':'ease-out',fill:'forwards'};
    current.firstChild.animate([inside(from),inside(end)],options);
    reveal=book.animate([{transform:behind(from)},{transform:behind(end)}],options);
    animation=current.animate([frame(from),frame(end)],options);
    animation.onfinish=animation.oncancel=()=>{
      if(layer===current){
        reveal?.cancel();
        book.style.removeProperty('transform');
      }
      if(!commit&&layer===current){
        show(0);
        for(const anim of book.getAnimations({subtree:true})){
          if(anim.effect.getTiming().iterations!==Infinity)anim.finish();
        }
      }
      current.remove();
      if(layer===current){layer=null;animation=null}
    };
  }
  function start(){
    if(layer||book.dataset.step!=='0')return;
    if(!motion.enabled()){show(first());window.scrollTo(0,0);return}
    prepare();
    settle(true,0);
  }
  book.addEventListener('pointerdown',e=>{
    if(book.dataset.step!=='0'||!e.isPrimary||e.button!==0||layer||e.target.closest('.tools'))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:e.timeStamp,progress:0};
  });
  window.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const x=drag.x-e.clientX,y=Math.abs(e.clientY-drag.y);
    if(!drag.active){
      if(Math.max(Math.abs(x),y)<7)return;
      if(x<y||book.dataset.step!=='0'){drag=null;ignoreClick=true;return}
      drag.active=true;
      book.setPointerCapture(e.pointerId);
      if(motion.enabled())prepare();
    }
    drag.progress=Math.max(0,Math.min(1,x/(book.clientWidth*.72)));
    if(layer){
      book.style.transform=behind(drag.progress);
      layer.style.transform='translate3d('+(-101*drag.progress)+'%,0,0)';
      layer.firstChild.style.transform='translate3d('+(87*drag.progress)+'%,0,0)';
    }
  });
  function finish(e){
    if(!drag||e.pointerId!==drag.id)return;
    // 触屏从朱印移交捕获时，原按钮也会冒泡一次 lostpointercapture。
    if(e.type==='lostpointercapture'&&e.target!==book)return;
    const p=drag;
    drag=null;
    if(!p.active)return;
    ignoreClick=true;
    const commit=e.type==='pointerup'&&(p.progress>.22||(p.x-e.clientX>38&&e.timeStamp-p.start<290));
    if(layer)settle(commit,p.progress);
    else if(commit)start();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,finish);
  window.addEventListener('pointerdown',()=>{ignoreClick=false},true);
  document.addEventListener('click',e=>{
    if(ignoreClick&&e.detail){e.preventDefault();e.stopImmediatePropagation();ignoreClick=false}
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&drag?.active)finish({pointerId:drag.id});
    if(['ArrowLeft','ArrowRight'].includes(e.key)&&book.dataset.step==='0'&&!document.querySelector('dialog[open]')&&!drag&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault();start();
    }
  });
  return {start,clear(){
    if(!layer)return;
    layer.remove();layer=null;
    book.style.removeProperty('transform');
    reveal?.cancel();
    animation?.cancel();
    drag=null;
  }};
}

// 正文翻页只在松手并通过校验后换页。短拖和误触不重新创建地图或表单。
export function bindPaging(book,motion,names,canTurn,show,adjacent){
  const html=document.documentElement;
  const page=()=>Number(book.dataset.step);
  const blocked=()=>document.querySelector('dialog[open],.scrollSkin');
  const interactive='input,select,textarea,[contenteditable],.tools,a,[role="combobox"],[role="slider"]';
  const rail=document.createElement('div');
  rail.className='pageEdge';
  rail.setAttribute('aria-hidden','true');
  document.body.append(rail);
  let drag,suppress=false,pending=false,transition,rebound;
  const translate=x=>'translate3d('+x+'px,0,0)';
  function clear(){
    book.style.removeProperty('transform');
    rail.hidden=true;
    delete html.dataset.pulling;
  }
  clear();
  function restore(){
    const last=book.style.transform;
    clear();
    if(last&&motion.enabled())rebound=book.animate([{transform:last},{transform:'none'}],{duration:205,easing:'ease-out'});
  }
  function turn(dir){
    const next=adjacent(page(),dir);
    if(pending||blocked()||!page()||!canTurn(next)){restore();return}
    const draw=()=>{clear();show(next)};
    transition?.skipTransition();
    if(!motion.enabled()){draw();return}
    if(!document.startViewTransition){
      draw();
      book.animate([{transform:'translateX('+dir*30+'%)',opacity:.5},{transform:'none',opacity:1}],{duration:330,easing:'ease-out'});
      return;
    }
    pending=true;
    html.dataset.leaf=dir>0?'forward':'back';
    transition=document.startViewTransition(draw);
    const current=transition;
    current.updateCallbackDone.finally(()=>{pending=false});
    current.finished.finally(()=>{
      if(current===transition){delete html.dataset.leaf;transition=null}
    });
  }
  function cancel(){
    if(drag?.dir)restore();
    drag=null;
  }
  window.addEventListener('pointerdown',e=>{
    suppress=false;
    if(drag)cancel();
    if(!page()||blocked()||pending||!e.isPrimary||e.button!==0||!book.contains(e.target)||e.target.closest(interactive))return;
    drag={x:e.clientX,y:e.clientY,t:e.timeStamp,id:e.pointerId,page:page(),map:!!e.target.closest('.fj-stage')};
  },true);
  book.addEventListener('dragstart',e=>{if(!e.target.closest('a'))e.preventDefault()});
  window.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const dx=drag.x-e.clientX,dy=Math.abs(drag.y-e.clientY);
    if(page()!==drag.page||blocked())return cancel();
    if(!drag.dir){
      if(Math.max(Math.abs(dx),dy)<9)return;
      if(Math.abs(dx)<dy*1.35){
        if(drag.map)suppress=true; // 纵拖后松手也不能误点州域。
        return cancel();
      }
      suppress=true;
      const dir=Math.sign(dx);
      if(!names[adjacent(page(),dir)])return cancel();
      if(!book.isConnected||!e.buttons)return cancel();
      drag.dir=dir;
      book.setPointerCapture(e.pointerId);
      rebound?.cancel();
      transition?.skipTransition();
      if(motion.enabled()){
        html.dataset.pulling=dir>0?'forward':'back';
        rail.textContent=names[adjacent(page(),dir)];
        rail.hidden=false;
      }
    }
    if(rail.hidden)return;
    const w=book.clientWidth;
    const delta=Math.max(0,dx*drag.dir);
    const pull=w*.28*(1-Math.exp(-delta/(w*.46)));
    book.style.transform=translate(-drag.dir*pull);
    rail.style.width=pull+'px';
    rail.style.opacity=Math.min(1,pull/55);
  });
  function end(e){
    if(!drag||drag.id!==e.pointerId||(e.type==='lostpointercapture'&&e.target!==book))return;
    const p=drag;drag=null;
    if(!p.dir)return;
    const distance=(p.x-e.clientX)*p.dir;
    const fast=e.timeStamp-p.t<290&&distance>38;
    if(e.type==='pointerup'&&page()===p.page&&(fast||distance>Math.min(110,book.clientWidth*.16)))turn(p.dir);
    else restore();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,end);
  window.addEventListener('blur',cancel);
  document.addEventListener('click',e=>{
    if(suppress&&e.detail){e.preventDefault();e.stopImmediatePropagation();suppress=false}
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&drag){cancel();return}
    if(!page()||blocked()||drag||e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||
       e.target.closest(interactive))return;
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    if(!e.repeat)turn(e.key==='ArrowRight'?1:-1);
  });
  return {turn};
}
