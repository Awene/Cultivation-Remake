// 景深由光点的尺寸与速度共同表现，拖动舆图时不占用动画帧。
export function createAtmosphere(book,canvas,control){
  const ctx=canvas.getContext('2d'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active=true,width=1,height=1,page=-1,kind='',raf=0,previous=0,time=0,scale=1;
  let points=[],waves=[],sparks=[];
  const preference='remake-opening-effects';
  try{active=localStorage.getItem(preference)!=='off'}catch{}
  const enabled=()=>active&&!reduced.matches;
  const pointer={x:-500,y:-500};
  const random=(lo=0,hi=1)=>lo+Math.random()*(hi-lo);
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;scale=Math.min(devicePixelRatio||1,1.75);
    canvas.width=Math.max(1,width*scale);canvas.height=Math.max(1,height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
  }
  const dimension=new ResizeObserver(resize);dimension.observe(canvas);
  const dot=(x,y,r,c)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  };
  function leaf(x,y,len,angle,c){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=c;
    ctx.beginPath();ctx.moveTo(-len,0);
    ctx.bezierCurveTo(-len*.2,-len*.66,len*.95,-len*.54,len,0);
    ctx.bezierCurveTo(len*.3,len*.5,-len*.4,len*.54,-len,0);
    ctx.fill();ctx.restore();
  }
  function spawn(){
    const count=kind==='snow'?130:kind==='vista'||kind==='cover'?76:kind==='sky'?32:45;
    points=Array.from({length:count},(_,i)=>({
      x:random(),y:random(),phase:random(0,6.28),z:random(.12,1),leaf:i%6===0,
      theta:random(0,6.28),dx:0,dy:0
    }));
    sparks=[];waves=[];
  }
  function ripple(x,y,strength){
    waves.push({x,y,start:time,strength});
    if(waves.length>10)waves.shift();
  }
  function draw(now){
    raf=0;
    if(!enabled()||page===4||document.hidden)return;
    raf=requestAnimationFrame(draw);
    if(now-previous<22)return;
    const dt=Math.min(.05,(now-previous)/1000);
    time+=dt;previous=now;
    ctx.clearRect(0,0,width,height);
    const cover=page===0,snow=kind==='snow',plum=kind==='sky',maple=kind==='inn'||kind==='ascent';
    const dark=document.documentElement.dataset.theme==='dark';
    const span=cover||width<=760?width:width*.57;
    const high=cover||width>760?height:Math.min(height,width*1.05);
    if(cover){
      const horizon=kind==='vista'?.67:.74;
      if(random()<dt*1.2)ripple(random(0,width),random(horizon*height,height),random(.3,.65));
      waves=waves.filter(w=>time-w.start<3);
      for(const w of waves){
        const age=(time-w.start)/3, radius=(1-(1-age)**2)*Math.min(210,width*.22)*w.strength;
        ctx.globalAlpha=(1-age)*w.strength*.86;
        ctx.lineWidth=1.1;ctx.strokeStyle=dark?'#ffe0a0':'#fff6ce';
        for(let j=0;j<2;j++){
          ctx.beginPath();
          ctx.ellipse(w.x,w.y,Math.max(1,radius*(1-j*.22)),Math.max(1,radius*.12*(1-j*.22)),0,j*.7+age,j*.7+age+5.5);
          ctx.stroke();
        }
      }
      for(let i=0;i<72;i++){
        const x=(Math.sin(i*48.561)+1)*.5*width;
        const y=height*(horizon+(1-horizon)*(.5+.47*Math.sin(i*3.97)));
        ctx.globalAlpha=.7*Math.max(0,Math.sin(i+time*1.8))**8;
        ctx.fillStyle='#fff1ad';
        ctx.fillRect(x+Math.sin(i*.6+time)*8,y,3+4*(i%4),.7+i%2);
      }
    }
    for(const p of points){
      const z=p.z, t=time+p.phase, drift=snow||plum||maple;
      p.y+=dt*(drift?1:-1)*(5+z*(drift?24:16))/high;
      p.x+=dt*(4+z*10+Math.sin(t*.85)*9*z)/span;
      const dx=p.x*span-pointer.x,dy=p.y*high-pointer.y;
      const d=Math.hypot(dx,dy);
      if(d<110&&d>1){p.dx+=dx/d*(110-d)*dt*.65;p.dy+=dy/d*(110-d)*dt*.65}
      p.dx*=.92;p.dy*=.92;
      if(p.y>1.02)p.y=-.02;if(p.y<-.02)p.y=1.02;if(p.x>1.02)p.x=-.02;
      const x=p.x*span+Math.sin(.69*t)*z*14+p.dx,y=p.y*high+p.dy;
      const fade=cover?1:Math.min(1,Math.max(0,(1-p.x)*4));
      ctx.globalAlpha=(.37+.36*Math.sin(t*1.24))*fade;
      if(p.leaf&&!snow){
        const color=plum?'#db7977':maple?'#de7142':dark?'#ffda85':'#e1aa49';
        leaf(x,y,(2.3+5*z)*(.8+.24*Math.cos(t*2)),p.theta+t*.72,color);
      }else{
        dot(x,y,.6+1.75*z*z,snow||plum?'#fff':dark?'#ffdda3':'#fff2c3');
        if(!snow&&z>.68){
          ctx.globalAlpha*=.45;dot(x,y,3*z+1,'#fbc568');
          if(Math.sin(t*1.24)>.96){
            ctx.fillStyle='#fff9cd';ctx.fillRect(x-5,y,10,.8);ctx.fillRect(x,y-5,.8,10);
          }
        }
      }
    }
    sparks=sparks.filter(p=>time-p.at<.65);
    for(const p of sparks){
      const t=time-p.at;ctx.globalAlpha=Math.max(0,1-t/.65);
      dot(p.x+Math.cos(p.a)*t*p.speed,p.y+Math.sin(p.a)*t*p.speed+48*t*t,1.6*(1-t),p.c);
    }
    ctx.globalAlpha=1;
  }
  function queue(){
    if(raf)cancelAnimationFrame(raf);
    raf=0;ctx.clearRect(0,0,width,height);
    book.dataset.motion=enabled()?'on':'off';
    if(enabled()&&page!==4&&!document.hidden)raf=requestAnimationFrame(draw);
    control.title=reduced.matches?'已跟随系统减少动态效果':active?'关闭画面动效':'开启动效';
    control.setAttribute('aria-pressed',String(enabled()));
    control.setAttribute('aria-label',control.title);
    control.disabled=reduced.matches;
    control.innerHTML='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8h13a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 1-2.5 2.5M4 16h6a2.5 2.5 0 1 1-2.5 2.5"/>'+(enabled()?'':'<path d="m3 3 18 18"/>')+'</svg>';
  }
  document.addEventListener('visibilitychange',queue);
  reduced.addEventListener('change',queue);
  book.addEventListener('pointermove',e=>{
    if(!enabled()||page===4)return;
    pointer.x=e.clientX;pointer.y=e.clientY+scrollY;
  },{passive:true});
  book.addEventListener('pointerleave',()=>{pointer.x=pointer.y=-500});
  book.addEventListener('pointerdown',e=>{
    if(!enabled()||page===4)return;
    const x=e.clientX,y=e.clientY+scrollY;
    if(!page&&y>.65*height)ripple(x,y,1);
    if(!e.target.closest('button'))return;
    for(let i=0;i<12;i++)sparks.push({x,y,at:time,a:random(0,6.28),speed:random(26,97),c:i%3?'#d8ac57':'#c54432'});
  },{passive:true});
  return {
    enabled,
    toggle(){active=!active;try{localStorage.setItem(preference,active?'on':'off')}catch{}queue()},
    scene(n,k){
      if(n===page&&k===kind)return;
      page=n;kind=k;resize();spawn();queue();
    },
    turn(from,to){
      if(!enabled()||from===to)return;
      // 只切换雾色和版面，不拉伸静态人物。
      const fog=document.createElement('div');fog.className='silkTransition';fog.setAttribute('aria-hidden','true');
      book.append(fog);
      const animation=fog.animate([{opacity:.9,transform:'translateX(0)'},{opacity:0,transform:'translateX('+(from<to?'-':'')+'18%)'}],{duration:from===0?820:520,easing:'cubic-bezier(.16,.72,.27,1)'});
      animation.onfinish=animation.oncancel=()=>fog.remove();
    }
  };
}
