// 横幅使用独立的固定种子。画面和人物生成相互独立。
export function 绘山水(canvas) {
  const g=canvas.getContext('2d');
  if (!g) return;
  const w=1050,h=250,tau=2*Math.PI;
  g.scale(canvas.width/w,canvas.height/h);
  let seed=519;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const grad=(y1,y2,...colors)=>{
    const f=g.createLinearGradient(0,y1,0,y2);
    colors.forEach((c,i)=>f.addColorStop(i/(colors.length-1),c));
    return f;
  };
  function path(points,fill,stroke,width=1) {
    g.beginPath(); g.moveTo(...points[0]);
    for(let i=1;i<points.length;i++) g.lineTo(...points[i]);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke()}
  }
  function circle(x,y,r,fill,stroke) {
    g.beginPath();g.arc(x,y,r,0,tau);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=.7;g.stroke()}
  }
  g.fillStyle=grad(0,201,'#24524f','#6c9081','#d2c698');g.fillRect(0,0,w,h);
  const glow=g.createRadialGradient(728,92,5,728,92,231);
  glow.addColorStop(0,'#f6d496b8');glow.addColorStop(1,'#f5dcb000');
  g.fillStyle=glow; g.fillRect(0,0,w,h);
  for(let i=0;i<200;i++){
    const x=rand()*w,y=rand()*130;
    circle(x,y,rand()*.85,'#ffefd080');
  }
  circle(728,92,49,grad(45,132,'#ffe9b2','#e6b977'));
  for(const radius of [54,69,71,108,154]) circle(728,92,radius,null,'#f9df9e8c');
  for(let i=0;i<60;i++){
    const t=tau*i/60;
    path([71,i%5?73:77].map(r=>[728+Math.cos(t)*r,92+Math.sin(t)*r]),null,'#ffe3b094',.75);
  }
  function mist(y,n) {
    for(let i=0;i<n;i++) {
      const x=360+rand()*750,dy=y+(rand()-.5)*34;
      g.fillStyle='rgba(255,238,193,'+(.015+.075*rand())+')';
      g.beginPath();g.ellipse(x,dy,rand()*118,.25+rand()*2.3,0,0,tau);g.fill();
    }
  }
  mist(84,56);
  function pine(x,y,size,c) {
    g.save();g.translate(x,y);g.scale(size,size);
    const k=rand()-.5;
    path([[-.026,0],[k*.2,-1],[.026,0]],c);
    for(let j=1;j<=6;j++){
      const t=j*.115;
      const wide=(.02+t*.25)*(.75+rand()*.5);
      const u=k*.2*(1-t);
      path([[u,-1+t-.17],[u-wide*.7,-1+t],[u-wide,-.94+t],[u,-.98+t],[u+wide*.9,-.96+t],[u+wide*.4,-1+t-.05]],c);
    }
    g.restore();
  }
  function ridge(nodes,c,d,rough,trees=0){
    const line=[];
    function divide(a,b) {
      if(b[0]-a[0]<1.8){line.push(a);return}
      const m=[(a[0]+b[0])/2,(a[1]+b[1])/2+(rand()-.5)*rough*Math.pow(b[0]-a[0],.69)];
      divide(a,m);divide(m,b);
    }
    nodes.slice(1).forEach((b,i)=>divide(nodes[i],b));
    line.push(nodes.at(-1));
    path([...line,[w,h],[0,h]],grad(Math.min(...nodes.map(p=>p[1])),h,c,d));
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i],s=(.25+rand())*rough*40;
      if(line[i-1][1]>y) path([line[i-1],[x,y],[x-s*.44,y+s]],'#e7d39616');
      if(trees && rand()<.42)pine(x,y,trees*(.18+rand()*.76),c);
    }
    path(line,null,'#e9d69a77',.65);
  }
  ridge([[0,64],[270,84],[377,27],[459,112],[529,42],[561,77],[578,67],[641,123],[690,105],[728,134],[808,66],[839,81],[902,23],[936,51],[1000,25],[1050,39]],'#386661','#c9c79e',1.22);
  mist(125,66);
  ridge([[0,91],[294,132],[420,86],[443,96],[469,75],[509,112],[548,79],[568,111],[609,99],[673,151],[753,124],[778,147],[878,72],[887,91],[948,50],[1050,115]],'#2a5b55','#95ac94',1,6);
  mist(154,84);
  ridge([[0,112],[370,45],[514,165],[547,150],[625,184],[738,154],[775,166],[820,134],[899,111],[946,123],[1050,27]],'#204c47','#8b9984',.9,11);
  mist(193,99);
  // 远山栈道与三重檐楼阁。
  function tower(x,y,size) {
    g.save();g.translate(x,y);g.scale(size,size);
    const deep='#123831',metal='#c7aa69';
    g.fillStyle=deep;g.fillRect(-14,-57,28,57);g.fillRect(-21,-5,42,6);
    for(let i=0;i<3;i++){
      const t=-15-i*17,b=26-3*i;
      g.fillStyle=deep;g.fillRect(-b+9,t,2,17);g.fillRect(b-11,t,2,17);
      g.fillStyle='#ffc973';
      for(let j=-2;j<=2;j++)g.fillRect(j*4.4-1,t+3,1.8,6.5);
      g.fillStyle=deep;g.fillRect(-b+5,t+12,2*b-10,2);
      g.beginPath();g.moveTo(-b-2,t-5);
      g.quadraticCurveTo(-b*.58,t+2,0,t-(i===2?19:11));
      g.quadraticCurveTo(b*.58,t+2,b+2,t-5);
      g.lineTo(b-4,t+1);g.lineTo(-b+4,t+1);g.closePath();g.fill();
      g.strokeStyle=metal;g.lineWidth=.65;g.stroke();
    }
    path([[0,-79],[1.3,-65],[-1.3,-65]],deep);circle(0,-72,1.3,metal);
    g.restore();
  }
  tower(864,153,1.13); tower(912,158,.57);
  ridge([[0,85],[340,116],[473,166],[517,167],[609,219],[700,235],[795,165],[838,155],[864,151],[891,155],[936,150],[988,101],[1050,75]],'#113b37','#326057',1.05,12);
  for(let i=0;i<57;i++) {
    const x=812+rand()*215;
    if(x>837 && x<894) continue;
    pine(x,x<936?164:159-(x-936)*.66,12+rand()*33,'#123d36');
  }
  mist(220,32);
  ridge([[0,148],[395,155],[542,210],[597,248],[721,260],[891,193],[931,172],[960,190],[1050,136]],'#102f2e','#102f2e',1,22);
  for(const [x,y,s] of [[622,60,.94],[650,80,.62],[599,80,.48],[765,45,.45],[783,37,.35]]){
    g.save();g.translate(x,y);g.scale(s,s);
    path([[-14,-6],[-7,-5],[0,-1],[5,-7],[14,-9],[5,-5],[0,2],[-6,-3]],'#123e3d');g.restore();
  }
  const shade=g.createLinearGradient(0,0,w,0);
  for(const [stop,c] of [[0,'#0c3632'],[.25,'#0e3835f5'],[.41,'#0e3a36b8'],[.6,'#0f353019'],[1,'#143c3412']])shade.addColorStop(stop,c);
  g.fillStyle=shade;g.fillRect(0,0,w,h);
  for(let i=0;i<1300;i++) {
    const x=rand()*w, y=rand()*h;
    circle(x,y,rand()*.72,'#ffdea334');
  }
  // 金线山纹。
  for(let i=0;i<16;i++){
    const line=[];
    for(let x=-1;x<550;x+=5) line.push([x,201+3*i-12*Math.sin(x/62+i/12)+.14*x-7*Math.cos(x/24-i/6)]);
    path(line,null,'#c7b17835',.6);
  }
  const grain=g.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<grain.data.length;i+=4){
    const a=(rand()-.5)*12;
    for(let j=0;j<3;j++)grain.data[i+j]+=a;
  }
  g.putImageData(grain,0,0);
}
