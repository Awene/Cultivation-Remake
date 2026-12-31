// 固定的卷底。远峰、松针和舟影随窗口重绘，与人物、剧情及存档无关。
function paintSky() {
  const canvas=document.querySelector('#land'),g=canvas.getContext('2d');
  const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2);
  const dark=document.documentElement.dataset.theme==='dark';
  canvas.width=w*dpr;
  canvas.height=h*dpr;
  g.scale(dpr,dpr);
  let seed=3581;
  const rnd=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  function fade(y,z,...colors){
    const f=g.createLinearGradient(0,y,0,z);
    colors.forEach((c,i)=>f.addColorStop(i/(colors.length-1),c));
    return f;
  }
  function line(x,y,X,Y,ink,size=1){
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.lineWidth=size;g.strokeStyle=ink;g.stroke();
  }
  function spot(x,y,r,color){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill();
  }
  const base=dark?'#1d2535':'#f9fafc', blue=dark?'#152238':'#647b98';
  g.fillStyle=fade(0,h,dark?'#151e30':'#e7eef8',base,base,dark?'#25354e':'#e9eff7');
  g.fillRect(0,0,w,h);
  if(dark) for(let i=0;i<128;i++)spot(rnd()*w,rnd()*h*.48,rnd()*.88,'#f7f3dc88');
  const scale=Math.min(w/1300,h/780), horizon=h*.906, sun=w*.95;
  spot(sun,h*.19,Math.min(54,w*.034),dark?'#ede6ce48':'#e6a99076');
  function pine(x,y,H,color){
    const lean=(rnd()-.45)*.28*H;
    line(x,y,x+lean,y-H,color,H/42);
    for(let j=0;j<12;j++){
      const q=.22+.065*j, X=x+lean*q, Y=y-H*q;
      for(const side of [-1,1]){
        const L=H*(.27-.21*q)*(.6+rnd()*.54)*side;
        line(X,Y,X+L,Y+H*.04,color,H*.015);
        for(let k=0;k<11;k++){
          const f=rnd();
          line(X+L*f,Y+H*.04*f,X+L*f+L*.19,Y+H*(.04*f-rnd()*.09),color,H/55);
        }
      }
    }
  }
  function peak(layer,side){
    const count=Math.ceil(w/2);
    const a=new Float32Array(count+1);
    for(let span=256;span>=2;span/=2){
      let from=0,to=rnd()-.5;
      for(let i=0;i<count;i++){
        if(i%span===0){from=to;to=rnd()-.5}
        a[i]+=(from+(to-from)*(i%span/span))*Math.pow(span,.75)*2.5;
      }
    }
    const ridge=x=> {
      const distance=x/w, f=Math.max(0,1-distance/(.78-layer*.106));
      const crag=a[Math.floor(x/2)]*1.9+32*Math.sin(27*distance+layer*3)+28*Math.sin(67*distance+layer);
      return horizon-Math.max(0,Math.pow(f,1.45)*(350-layer*57)+(crag+57)*f)*scale*(side===1?.66:1);
    };
    g.save();
    if(side<0){g.translate(w,0);g.scale(-1,1)}
    const tint=dark?['#526484','#4b6180','#425975','#1c304c','#101b30'][layer]:['#c8d5e7','#b4c4d9','#90a6c1','#738ba9','#536c8b'][layer];
    const mask=fade(horizon-(510-layer*68)*scale,horizon,tint,tint+'a0',tint+(layer>2?'62':'01'));
    g.beginPath();g.moveTo(0,horizon);
    for(let i=0;i<count;i++)g.lineTo(i*2,ridge(i*2));
    g.lineTo(w,horizon);g.fillStyle=mask;g.fill();g.closePath();
    g.save();g.clip();
    for(let j=0;j<w*1.1;j++){
      const x=rnd()*w*.65,y=ridge(x)+Math.pow(rnd(),2)*h*.14;
      const l=scale*(5+rnd()*90);
      line(x,y,x+l*(.06+rnd()*.18),y+l,rnd()>.44?'#f9fbff0c':'#1b2b4b0c',rnd()*3);
    }
    g.restore();
    if(layer>=2){
      for(let i=0;i<95;i++){
        const x=rnd()*w*(.18-(layer-2)*.028);
        pine(x,ridge(x)+3,scale*(4+Math.pow(rnd(),3)*5*(layer-1)**2),tint+'a0');
      }
    }
    g.restore();
  }
  for(let layer=0;layer<5;layer++){
    peak(layer,1);peak(layer,-1);
    g.fillStyle=fade(horizon-h*.15,horizon,base+'00',base+'6a',base+'08');
    g.fillRect(0,horizon-h*.15,w,h*.15);
  }
  for(let i=0;i<w*.46;i++){
    const x=rnd()*w,y=horizon+(h-horizon)*rnd();
    line(x,y,x+rnd()*w*.09,y,dark?'#bbcee212':'#788aa320',rnd()*1.3);
  }
  g.fillStyle=fade(0,h,base+'47',base+'00',base+'55',base+'18');g.fillRect(0,0,w,h);
  for(let i=0;i<7;i++){
    const x=sun-(i*13+20)*scale, y=h*.249+Math.sin(i*.62)*h*.023+rnd()*12;
    const r=(6+rnd()*6)*scale;
    g.beginPath();g.moveTo(x-r,y-r*.26);g.quadraticCurveTo(x-r*.25,y-r*.43,x,y);
    g.quadraticCurveTo(x+r*.3,y-r*.59,x+r,y-r*.7);
    g.lineTo(x,y+r*.2);g.closePath();g.fillStyle=dark?'#a5b4ca65':'#62718788';g.fill();
  }
  g.save();g.translate(w*.72,h*.952);g.scale(scale,scale);
  g.beginPath();g.moveTo(-32,-3);g.quadraticCurveTo(-8,2,34,-3);g.lineTo(25,2);g.lineTo(-22,2);
  g.fillStyle=dark?'#94abc7':blue;g.fill();
  line(0,0,0,-47,g.fillStyle);
  g.beginPath();g.moveTo(1,-46);g.lineTo(1,-7);g.lineTo(22,-9);g.quadraticCurveTo(20,-29,1,-46);
  g.fillStyle=dark?'#a3b4caaf':'#889cb7bb';g.fill();
  g.restore();
}
let resizing;
addEventListener('resize',()=>{cancelAnimationFrame(resizing);resizing=requestAnimationFrame(paintSky)});

