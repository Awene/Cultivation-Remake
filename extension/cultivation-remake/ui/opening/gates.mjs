// 宗门共用一枚山门记号。保留实画坐标，只有相邻标注相撞时才让开，细线指回原址。
export const gateIcon='<svg viewBox="0 0 32 30" fill="currentColor" aria-hidden="true">'+
  '<path d="M15 1h2l1 3 5 2 4-1-2 4H7L5 5l4 1 5-2zM7 10h18l3 3 3-1-2 5H3l-2-5 3 1zM5 18h22v2h-1v6h2v2h-7v-2h1v-6H10v6h1v2H4v-2h2v-6H5zM13 22h6v2h-6zM12 25h8v2h-8zM11 28h10v1H11z"/>'+
  '<path fill="#ffedaf" d="M13 12h6v3h-6z"/></svg>';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export function gateLayout(sites,W,H,width){
  const font=clamp(Math.round(width/72),13,18);
  const size=clamp(Math.round(width/43),18,30);
  const hit=Math.max(width<300?20:24,size);
  const labels=sites.map(({u,v,name})=>({
    u,v,x:clamp(u,hit/2,W-hit/2),y:clamp(v,hit/2,H-hit/2),half:Math.ceil(name.length*font*.52)+2
  }));
  // 只在图标相撞时沿较短方向错开。每次换屏从实画坐标重排，不累积误差。
  for(let pass=0;pass<48;pass++){
    let moved=false;
    for(let i=0;i<labels.length;i++){
      const a=labels[i];
      for(let j=0;j<i;j++){
        const b=labels[j];
        const dx=a.x-b.x,dy=a.y-b.y;
        const x=hit+2-Math.abs(dx),y=hit+2-Math.abs(dy);
        if(x<=0||y<=0)continue;
        moved=true;
        if(x<y){
          const step=(x+.2)*(dx<0?-.5:.5);
          a.x+=step;b.x-=step;
        }else{
          const step=(y+.2)*(dy<0?-.5:.5);
          a.y+=step;b.y-=step;
        }
      }
    }
    if(!moved)break;
    for(const p of labels){
      p.x=clamp(p.x,hit/2,W-hit/2);
      p.y=clamp(p.y,hit/2,H-hit/2);
    }
  }
  // 先排周围空隙最少的题名。题名可以换边，不为文字挪动山门。
  const blocked=(a,b)=>Math.abs(a.x-b.x)<a.w+b.w-.01&&Math.abs(a.y-b.y)<a.h+b.h-.01;
  const icons=labels.map(p=>({x:p.x,y:p.y,w:hit/2,h:hit/2}));
  const h=font*.62+1,d=hit/2+h;
  const queue=labels.map(p=>{
    const w=p.half,r=hit/2+w+1;
    const slots=[[0,d],[0,-d],[r,0],[-r,0],[w*.58,d],[-w*.58,d],[w*.58,-d],[-w*.58,-d],
      [r,d],[-r,d],[r,-d],[-r,-d]];
    const options=slots.map(([dx,dy])=>({x:p.x+dx,y:p.y+dy,w,h}))
      .filter(a=>a.x>=w&&a.x<=W-w&&a.y>=h&&a.y<=H-h&&!icons.some(b=>blocked(a,b)));
    return {p,options};
  });
  while(queue.length){
    queue.sort((a,b)=>a.options.length-b.options.length);
    const {p,options}=queue.shift();
    if(!options.length)continue;
    const tag=options[0];
    p.caption=[tag.x-p.x,tag.y-p.y];
    for(const entry of queue)entry.options=entry.options.filter(b=>!blocked(tag,b));
  }
  return {labels,font,size,hit};
}

export function mountGates(stage,{sites,gazetteer,art,pick,listen}){
  const group=document.createElement('div');
  group.className='fj-gates';
  const tip=document.createElement('div');
  tip.className='fj-scenery';
  tip.setAttribute('role','tooltip');
  tip.id='fj-scenery';
  tip.hidden=true;
  tip.innerHTML='<img alt="" decoding="async"><div><strong></strong><small></small></div><p></p>';
  stage.append(group,tip);
  const image=tip.querySelector('img');
  let active,timer;
  function hide(){
    clearTimeout(timer);
    active?.removeAttribute('aria-describedby');
    active=null;
    tip.hidden=true;
  }
  function show(b,p){
    hide();
    active=b;
    // 共用一幅临时图，略过快速划过的山门。
    timer=setTimeout(()=>{
      const text=gazetteer?.[p.id]||'';
      const end=text.indexOf('。');
      tip.querySelector('p').textContent=end>=0?text.slice(0,end+1):text;
      tip.querySelector('strong').textContent=p.name;
      tip.querySelector('small').textContent=p.domain;
      image.hidden=!art||stage.clientHeight<205;
      if(!image.hidden)image.src=art(p.id);
      tip.hidden=false;
      b.setAttribute('aria-describedby',tip.id);
      const box=stage.getBoundingClientRect(),pin=b.getBoundingClientRect();
      const tag=b.lastElementChild.hidden?pin:b.lastElementChild.getBoundingClientRect();
      const w=tip.offsetWidth,h=tip.offsetHeight;
      const right=Math.max(pin.right,tag.right)-box.left+10;
      const left=Math.min(pin.left,tag.left)-box.left-10-w;
      const center=pin.y-box.top+pin.height/2;
      let x=right+w<=box.width-4?right:left,y=center-h/2;
      if(x<4){
        x=pin.left-box.left+pin.width/2-w/2;
        y=center<box.height/2?Math.max(pin.bottom,tag.bottom)-box.top+8:Math.min(pin.top,tag.top)-box.top-h-8;
      }
      tip.style.left=clamp(x,4,box.width-w-4)+'px';
      tip.style.top=clamp(y,4,box.height-h-4)+'px';
    },95);
  }
  const gates=sites.map(p=>{
    const b=document.createElement('button');
    b.type='button';
    b.className='fj-gate';
    b.setAttribute('aria-label',p.name+' · '+p.domain+'，选为出生地并放大州域');
    b.innerHTML='<i></i>'+gateIcon+'<span></span>';
    b.lastElementChild.textContent=p.name;
    listen(b,'pointerenter',e=>{if(e.pointerType!=='touch')show(b,p)});
    listen(b,'pointerleave',()=>{if(active===b)hide()});
    listen(b,'focus',()=>{if(b.matches(':focus-visible'))show(b,p)});
    listen(b,'blur',()=>{if(active===b)hide()});
    listen(b,'click',e=>pick(p,e.detail===0));
    group.append(b);
    return b;
  });
  return {
    group,hide,
    dismiss(){if(!active)return false;hide();return true},
    focus(p){gates[sites.indexOf(p)]?.focus({preventScroll:true})},
    paint(visible,current,view){
      hide();
      group.hidden=!visible;
      if(!visible)return;
      const {W,H,x,y,scale,width}=view;
      const {labels,size,font,hit}=gateLayout(sites.map(p=>({
        u:W/2+(p.x-x)*scale,v:H/2+(p.y-y)*scale,name:p.name
      })),W,H,width);
      group.style.setProperty('--gate-size',size+'px');
      group.style.setProperty('--gate-font',font+'px');
      group.style.setProperty('--gate-hit',hit+'px');
      labels.forEach(({u,v,x,y,caption},i)=>{
        const b=gates[i],line=b.firstChild;
        b.setAttribute('aria-pressed',String(sites[i]===current));
        b.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)';
        const name=b.lastElementChild;
        name.hidden=!caption;
        if(caption)name.style.transform='translate('+caption[0]+'px,'+caption[1]+'px) translate(-50%,-50%)';
        const distance=Math.hypot(u-x,v-y);
        line.hidden=distance<size*.60;
        if(!line.hidden){
          line.style.width=distance+'px';
          line.style.transform='rotate('+Math.atan2(v-y,u-x)+'rad)';
        }
      });
    }
  };
}
