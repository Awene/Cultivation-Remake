// 画面独立于战斗种子。远山、树线、云海与山石用固定序列排布。
export function draw(canvas) {
  const g=canvas.getContext('2d');
  if(!g)return;
  let s=116;
  const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
  const w=1000,h=232;
  g.scale(canvas.width/w,canvas.height/h);
  function grad(x0,y0,x1,y1,colors){
    const p=g.createLinearGradient(x0,y0,x1,y1);
    colors.forEach((c,i)=>p.addColorStop(i/(colors.length-1),c));
    return p;
  }
  function path(a,c,stroke,width=1){
    g.beginPath();
    for(const [x,y] of a)g.lineTo(x,y);
    if(c){g.fillStyle=c;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
  }
  function dot(x,y,r,c,stroke) {
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);
    if(c){g.fillStyle=c;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=.8;g.stroke();}
  }
  g.fillStyle=grad(0,0,w,0,['#345f5c','#77978b','#f2d49b','#ab7860','#603f3c']);
  g.fillRect(0,0,w,h);
  g.fillStyle=grad(0,0,0,h,['#233c457e','#fdd69940','#efe3bdad']);g.fillRect(0,0,w,h);
  const glow=g.createRadialGradient(500,100,6,500,100,230);
  glow.addColorStop(0,'#fff1b6d9');glow.addColorStop(1,'#ffd48900');
  g.fillStyle=glow;g.fillRect(0,0,w,h);
  dot(500,93,56,grad(0,34,0,148,['#fff8d3','#f7ca77']));
  for (const r of [61,64,89,121,123])dot(500,93,r,null,'#ffe7a986');
  for(let j=0;j<60;j++){
    const angle=j*Math.PI/30;
    path([64,j%5?67:72].map(r=>[500+r*Math.cos(angle),93+r*Math.sin(angle)]),null,'#fff3c988',1);
  }
  function cloud(y) {
    for(let j=0;j<115;j++) {
      const x=90+rand()*820;
      g.fillStyle='rgba(255,244,206,'+(.03+rand()*.13)+')';
      g.beginPath();g.ellipse(x,y+rand()*32,3+rand()*114,rand()**2*2.5,0,0,2*Math.PI);g.fill();
    }
  }
  function pine(x,y,size,ink){
    const k=(rand()-.5)*size*.3;
    path([[x-.8,y],[x+k,y-size],[x+.8,y]],ink);
    for(let j=0;j<6;j++){
      const cy=y-size*(.98-.125*j),cx=x+k*(1-.12*j);
      const a=(1.5+j)*size*.034*(.76+rand()*.42);
      path([[cx,cy-size*.04],[cx-a,cy+.52*a],[cx-a*.6,cy+.62*a],[cx,cy+.42*a],[cx+a,cy+.65*a],[cx+a*.6,cy+.29*a]],ink);
    }
  }
  function ridge(nodes,colors,rough,tree=0){
    const pts=[], tint=grad(80,0,920,0,colors);
    function split(a,b){
      if(b[0]-a[0]<1.4){pts.push(a);return;}
      const m=[(a[0]+b[0])/2,(a[1]+b[1])/2+rough*(rand()-.5)*(b[0]-a[0])**.72];
      split(a,m);split(m,b);
    }
    for(let i=1;i<nodes.length;i++)split(nodes[i-1],nodes[i]);
    path([...pts,nodes.at(-1),[nodes.at(-1)[0],h],[nodes[0][0],h]],tint);
    for(const [x,y] of pts){
      if(tree&&rand()<.22)pine(x,y+2,tree*(.13+rand()**2),tint);
      const n=rand()*65;
      path([[x,y],[x+(x-500)*.0007*n,y+n],[x+rand()*3,y+2]],rand()<.52?'#ffebc010':'#10272712');
    }
  }
  cloud(47);
  ridge([[0,11],[140,46],[230,21],[290,84],[316,52],[381,99],[425,80],[505,142],[590,69],[620,87],[681,26],[745,66],[820,25],[920,55],[1000,4]],['#272f3d80','#38595e60','#c6936666','#49332b80'],1.45);
  cloud(88);
  ridge([[0,1],[210,63],[244,45],[319,129],[355,90],[445,161],[505,172],[553,142],[628,114],[658,75],[700,125],[747,98],[850,38],[1000,30]],['#203f48','#44707399','#9d7e5f99','#5e3b37'],1.55,10);
  cloud(124);
  ridge([[0,24],[173,67],[218,84],[243,114],[291,107],[364,172],[420,175],[522,213],[625,167],[669,160],[758,105],[792,131],[879,64],[1000,16]],['#172f34','#26494cbb','#755143bc','#402e2e'],1,17);
  cloud(161);
  for(let i=0;i<8;i++){
    const x=389+rand()*205,y=39+rand()*64,r=1+rand()*4;
    path([[x-r*1.3,y-r*.45],[x-r*.35,y-r*.35],[x,y],[x+r*.6,y-r*.84],[x+r*1.4,y-r],[x,y+r*.31]],'#493c31a8');
  }
  function side(right){
    g.save();
    if(right){g.translate(w,0);g.scale(-1,1);}
    const ink=right?'#352727':'#102f31',lit=right?'#c28159':'#699b87';
    ridge([[0,48],[110,105],[200,158],[272,173],[335,161],[392,178],[417,181],[395+42,219],[468,238]],[ink,ink],.58);
    for(let j=0;j<36;j++)pine(110+rand()*198,169+rand()*30,10+rand()*64,ink);
    path([[290,181],[347,158],[392,169],[409,167],[408,175],[434,183],[409,191],[428,199],[388,199],[401,217],[419,228],[349,225]],ink);
    path([[306,178],[347,158],[392,169],[409,167],[383,173],[347,162]],lit);
    for(let j=0;j<60;j++){
      const x=293+rand()*100, y=177+rand()*34;
      path([[x,y],[x+rand()*38,y+rand()*4]],null,'#e1c47c22');
    }
    g.translate(362,163);g.scale(1.12,1.12);
    function shape(d,color=ink){g.fillStyle=color;g.fill(new Path2D(d));}
    // 衣袍、披帛、发髻与迎面交错的长剑
    shape('M-5 -52 Q-15 -49 -18 -42 L-30 -36 Q-38 -38 -52 -25 Q-31 -34 -24 -31 L-12 -33 Q-16 -21 -33 -16 L-46 -15 L-23 -13 L-39 -6 Q-12 -9 0 -21 L10 -16 L12 -26 L7 -34 Q10 -43 2 -50Z');
    shape('M-10 -34 Q-17 -13 -36 -5 L-20 -7 L-26 -1 L-6 -5 L-10 1 L-4 1 L3 -11 L16 2 L21 1 L16 -3 L11 -19 L7 -33Z');
    shape('M-2 -45 L16 -31 L28 -35 L32 -30 L17 -24 L13 -12 L5 -18 L-6 -35Z');
    dot(-1,-55,6.3,ink);dot(-3,-62,3,ink);
    shape(right?'M-4 -61 L-22 -54 L-6 -55 L5 -53 L12 -51 L10 -54Z':'M-4 -59 Q-29 -48 -55 -65 Q-34 -48 -20 -52 Q-45 -38 -50 -47 Q-33 -31 -1 -54Z');
    shape('M1 -60 L8 -54 L5 -54 L4 -50 L0 -50Z');
    shape('M-7 -49 Q-22 -57 -32 -51 Q-48 -43 -64 -49 Q-48 -40 -34 -46 Q-21 -53 -7 -46Z',right?'#b5442e':'#24625b');
    shape('M-12 -34L7 -33L5 -30L-11 -32Z',lit);
    shape('M-7 -49L1 -35L-3 -38ZM-14 -27L-31 -10L-17 -20Z',lit);
    path([[20,-29],[78,-44],[72,-40],[23,-27]],ink);
    path([[32,-37],[36,-25]],null,ink,2);
    path([[32,-33],[77,-44]],null,'#f7d797',.9);
    g.restore();
  }
  side(false);side(true);
  g.fillStyle=grad(0,0,w,0,['#0a252bfa','#102d32b5','#102d3200','#68332d00','#432624c7','#301c1bf7']);
  g.fillRect(0,0,w,h);
  for(let i=0;i<340;i++){
    const x=rand()*w,y=rand()*h;
    dot(x,y,rand()**3*1.5,rand()<.55?'#fed58c80':'#fffbd465');
  }
}

export function portrait(u) {
  const female = u.p.体质?.元阴 != null && u.p.体质?.元阳 == null;
  const hair = u.index%3===1 || female;
  const bun=hair?'M44 24C39 18 53 12 54 20C55 26 47 26 44 24ZM49 23Q31 9 26 32Q23 43 12 42Q22 50 31 41T49 23Z':
    'M42 22Q39 7 50 12L54 20L70 11L53 24Z';
  return `<svg class="portrait" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="currentColor"/>
  <circle cx="56" cy="43" r="38" fill="#fff3cf" opacity=".24"/><circle cx="57" cy="43" r="32" fill="#f4d9a0"/>
  <path fill="#fff6d5" opacity=".5" d="M0 42L49 39 27 44ZM70 51L100 45V52ZM54 28L92 23 90 27Z"/>
  <g fill="#192f32"><path d="${bun}"/><path d="M30 57Q19 63 11 58Q26 60 33 38Q35 20 54 21Q73 21 73 37L67 39L72 48L68 49L65 57Q64 61 58 60L57 66L83 79L95 100H2L15 74L35 64L41 55L33 59L23 72L13 76Z"/>
  <path d="M30 41L9 16L8 11L15 15L35 34ZM23 26L12 38L14 39L26 28Z"/>
  </g><path d="M45 57L58 66L65 70L69 90L60 78L50 72Z" fill="#e7d6aa"/>
  <path d="M34 59L56 72L65 97L37 76L12 80Z" fill="currentColor"/><path d="M33 57L56 72L65 97M41 22L56 22M61 72L80 78" stroke="#f5cb80" stroke-width="2" fill="none"/>
  ${female?'<path d="M43 30Q32 38 36 55Q39 75 12 80Q30 67 24 50Q25 35 43 30Z" fill="#192f32"/><circle cx="54" cy="50" r="2" fill="#fff0ce"/><path d="M54 50L56 60" stroke="#fdd595"/>':''}</svg>`;
}
