// 生产演出的单帧绘制。入参为 CSS 像素、累计秒数 t 和当前段进度 p。
// 不持有时钟，也不改动结算。按同一进度重画可用于暂停、拖动进度和逐炉回看。
;(() => {
  'use strict'
  const {sin,cos,PI}=Math
  const TAU=2*PI, gold='#ffcb70', hot='#ff7e2d', ivory='#fff5cb', jade='#98ede4'
  const fract=x=>x-Math.floor(x)
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ease=x=>1-(1-clamp(x))**3
  const fade=(x,a,b)=>clamp((x-a)/(b-a))
  const wave=(x,attack=.15,release=.62)=>fade(x,0,attack)*fade(x,1,release)
  // 每颗粒子的方向、初速、寿命与色相固定，反向拖动时仍走同一条轨迹。
  const seeds=Array.from({length:84},(_,i)=>[1,2,3,4].map(n=>fract(sin((i+1)*n*32.624+n*17.841)*7357.714)))

  function ink(c,color,opacity,width=0){
    c.globalAlpha=clamp(opacity)
    if(width){
      c.strokeStyle=color
      c.lineWidth=width
      c.stroke()
    }else{
      c.fillStyle=color
      c.fill()
    }
  }
  function glow(c,x,y,r,col,a){
    if(a<=0||r<=0)return
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,col)
    g.addColorStop(.27,col+'9c')
    g.addColorStop(1,col+'00')
    c.fillStyle=g
    c.globalAlpha=clamp(a)
    c.fillRect(x-r,y-r,2*r,2*r)
  }
  function dot(c,x,y,r,col,a){
    if(r<=0||a<=0)return
    c.beginPath()
    c.arc(x,y,r,0,TAU)
    ink(c,col,a)
  }
  function shard(c,x,y,dx,dy,width,color,a){
    const k=width/(Math.hypot(dx,dy)||1),u=k*dy,v=k*dx
    c.beginPath()
    c.moveTo(x+dx,y+dy)
    c.lineTo(x+u,y-v)
    c.lineTo(x-dx*.68,y-dy*.68)
    c.lineTo(x-u,y+v)
    c.closePath()
    ink(c,color,a)
  }
  function star(c,x,y,r,col,a){
    glow(c,x,y,r*1.9,col,a*.51)
    shard(c,x,y,r,.08*r,r*.13,ivory,a)
    shard(c,x,y,-r*.1,r*1.42,r*.14,ivory,a)
    dot(c,x,y,r*.22,ivory,a)
  }
  function silk(c,col,a,w=1){
    ink(c,col,a*.09,w*8)
    ink(c,col,a*.28,w*3)
    ink(c,col,a,w)
  }
  function dust(c,t,span,opacity){
    for(const [u,v,f,k] of seeds){
      const q=fract(t*(.05+k*.095)+u)
      const x=(2*v-1)*span+5*sin(q*8+k*TAU),y=125-q*250
      const a=opacity*wave(q)*(.69+.31*cos(t*3+f*21))
      if(f>.93)star(c,x,y,2.7,gold,a)
      else dot(c,x,y,.46+f*.94,k<.36?hot:ivory,a)
    }
  }

  // 两侧的五行气脉先绕开炉腹，再一齐落入炉心。
  function feed(c,p,t,span,palette){
    for(const side of [-1,1]){
      for(let i=0;i<3;i++){
        const color=palette[(i*2+Number(side>0))%palette.length]
        const head=clamp((p-i*.074)*1.22),alpha=fade(p,0,.14)*fade(p,1,.75)
        const point=q=>{
          const a=TAU*q-.53+i*.46+side*.3
          return [side*(span*(1-q)+16*sin(PI*q)),(1-q)*(-31+27*i)+sin(PI*q)*(51*sin(a)+8*side)]
        }
        if(head<=0)continue
        c.beginPath()
        for(let j=0;j<=28;j++)c.lineTo(...point(head*(.08+.92*j/28)))
        silk(c,color,alpha*.79,i===1?1.7:.84)
        const [x,y]=point(head)
        glow(c,x,y,19,color,.53*alpha)
        star(c,x,y,4.2,ivory,alpha)
        for(let j=0;j<13;j++){
          const [u,v,f,k]=seeds[i*13+j]
          const q=fract(u+t*.56)
          const [px,py]=point(q*head)
          dot(c,px+(f-.5)*8,py+(v-.5)*13,.55+k*1.2,k>.48?color:ivory,alpha*wave(q))
        }
      }
    }
    glow(c,0,0,46,gold,.56*wave(p,.85,.89))
  }

  // 半透明焰舌由两条不同曲率的弧线组成，根部贴合炉膛，顶部随热流偏转。
  function furnace(c,p,t,a){
    const pulse=.93+.07*sin(12*t)
    glow(c,0,41,74,hot,.5*a*pulse)
    c.save()
    c.scale(1,.33)
    glow(c,0,146,65,hot,.59*a*pulse)
    c.restore()
    for(let i=0;i<17;i++){
      const [u,v,f,k]=seeds[i]
      const q=fract(t*(.48+u*.54)+v)
      const x=(i-8)*5.3,y=56-11*(x/43)**2-q*13+sin(t*3+u*4)*4
      const height=(23+f*54)*(1-Math.abs(x)*.008)*(.54+.8*q)
      const tip=x*1.2+12*sin(t*4.1+u*TAU)+5*sin(17*q)
      const r=(1-q*.68)*(4+k*7)
      const light=wave(q,.26,.55)*a
      c.beginPath()
      c.moveTo(x-r,y)
      c.bezierCurveTo(x-r*1.64,y-height*.52,tip+13,y-height*.64,tip,y-height)
      c.bezierCurveTo(tip+18,y-height*.67,x+r*.71,y-height*.42,x+r,y)
      c.quadraticCurveTo(x,y+r,x-r,y)
      ink(c,i%3?hot:gold,light*.31)
      ink(c,gold,light*.46,.69)
      glow(c,x,y-6,13,hot,.28*light)
    }
    for(const [u,v,f,k] of seeds){
      const q=fract(t*(.34+.73*f)+u)
      const x=(v-.5)*(98+31*q)+sin(q*7+u*4)*10
      const y=54-q*(68+k*98)
      shard(c,x,y,1.3*sin(q*9),1+2*q,.5+f*.48,f>.57?ivory:hot,a*wave(q))
    }
    // 斜切炉身的旋流，朝前一面更亮，入炉末段收束。
    for(let i=0;i<4;i++){
      const r=(76+i*9)*(1-.29*p),tilt=i%2?.22:-.21
      const end=t*2.75+i*PI*.96
      c.save()
      c.rotate(tilt)
      c.beginPath()
      c.ellipse(0,0,r,r*.25,0,end-2.72,end)
      silk(c,i%2?hot:gold,a*.72,i%2?.68:1.12)
      star(c,r*cos(end),.25*r*sin(end),4,gold,a)
      c.restore()
    }
  }

  // 朱砂符纹。每点记录笔锋宽度，沿弧长推进，折笔处压粗、收笔处抽细。
  const strokes=[
    [[-30,-48,.24],[-19,-62,2],[-5,-52,1.5],[1,-68,3],[9,-54,1.2],[21,-63,2],[30,-47,.25]],
    [[-35,-34,.32],[-20,-40,2.3],[19,-44,2.6],[35,-42,.08]],
    [[-17,-36,.65],[-10,-33,2.3],[-13,-19,2.5],[-29,-6,.21]],
    [[17,-40,.58],[11,-33,2.7],[14,-22,2.1],[30,-11,.19]],
    [[0,-51,.4],[3,-38,1.6],[-2,-12,2.5],[3,8,2.4],[1,27,.26]],
    [[-24,1,.35],[23,-5,2.8],[11,7,1.7],[-11,16,1.3],[-20,23,2.4],[19,16,.5]],
    [[-30,32,.14],[-13,29,2.4],[26,25,2.8],[18,38,1.5],[-11,54,2.3],[-20,65,.1]],
    [[-12,34,.25],[-7,43,2.1],[13,58,1.7],[23,60,2.4],[31,53,.15]]
  ]
  const marks=[]
  let length=0
  for(const path of strokes){
    for(let i=1;i<path.length;i++){
      const [x,y,r]=path[i-1],[u,v,s]=path[i]
      const d=Math.hypot(u-x,v-y)
      marks.push({x,y,r,dx:u-x,dy:v-y,dr:s-r,start:length,d})
      length+=d
    }
    length+=14
  }
  function script(c,p,t,a){
    const written=length*clamp(p*1.15)
    let tip
    c.save()
    c.globalCompositeOperation='source-over'
    for(const {x,y,r,dx,dy,dr,start,d} of marks){
      if(written<start)break
      const k=clamp((written-start)/d)
      const tx=x+dx*k,ty=y+dy*k,pressure=r+dr*k
      const nx=dy/d,ny=-dx/d
      c.beginPath()
      c.moveTo(x+nx*r,y+ny*r)
      c.lineTo(tx+nx*pressure,ty+ny*pressure)
      c.lineTo(tx-nx*pressure,ty-ny*pressure)
      c.lineTo(x-nx*r,y-ny*r)
      c.closePath()
      ink(c,'#ca2414',a)
      ink(c,'#ff763d',.82*a,.72)
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(tx,ty)
      ink(c,'#ffe292',a*(.34+.48*fade(written-start,120,0)),.7)
      tip=[tx,ty]
    }
    c.restore()
    const active=wave(p,.04,.85)*a
    if(tip){
      const [x,y]=tip
      glow(c,x,y,25,hot,active*.64)
      star(c,x,y,5.4,gold,active)
      for(let i=0;i<18;i++){
        const [u,v,f,k]=seeds[i]
        const q=fract(u+2*t)
        dot(c,x+(v-.5)*q*26,y-(10+20*k)*q,.5+f*.8,gold,active*wave(q))
      }
    }
    for(const side of [-1,1]){
      c.beginPath()
      c.moveTo(45*side,-73)
      c.lineTo(45*side,-73+146*ease(p))
      ink(c,gold,a*.62,.8)
      shard(c,45*side,-73+146*ease(p),0,5,2,gold,.85*a)
    }
  }

  // 锻打的落点沿刃口偏移。每一锤都有独立的飞屑初速和抛物线。
  // 锤面落在剑脊上，从柄端起落，锤头和飞屑共用三个接触时刻。
  const strikes=[.12,.43,.74]
  function hammer(c,p,a){
    const i=p<.275?0:p<.585?1:2
    const u=p-strikes[i]
    const start=[-31,20,-3][i],end=[20,-3,-3][i]
    const x=start+(end-start)*ease((u-.044)/.11)
    const alpha=fade(p,0,.08)*fade(p,.97,.84)*a
    const lift=u<0?1-clamp(1+u/.12)**2:ease(u/.15)
    c.save()
    c.translate(x,-16)
    c.translate(115,-14)
    c.rotate(lift*.50)
    c.translate(-115,14)
    c.globalCompositeOperation='source-over'
    function poly(points,color,outline){
      c.beginPath()
      for(const [x,y] of points)c.lineTo(x,y)
      c.closePath()
      ink(c,color,alpha)
      if(outline)ink(c,outline,alpha,.85)
    }
    const steel=c.createLinearGradient(0,-50,0,-4)
    ;['#766047','#302f30','#141a21','#292324','#834a27'].forEach((v,j)=>steel.addColorStop(j/4,v))
    const grip=c.createLinearGradient(0,-31,0,-21)
    ;['#b88452','#73422e','#281314','#553122'].forEach((v,j)=>grip.addColorStop(j/3,v))
    const brass=c.createLinearGradient(-25,0,25,0)
    ;['#a95d19','#fff3b6','#8a421d','#d6a353','#ffdf87'].forEach((v,j)=>brass.addColorStop(j/4,v))
    poly([[8,-30],[134,-31],[134,-22],[7,-22]],'#4b2821','#cb9356')
    for(let k=27;k<134;k+=7)poly([[k,-30],[k+3,-22],[k+6,-22],[k+3,-30]],k>120?'#c89947':grip)
    poly([[122,-34],[137,-34],[142,-27],[137,-19],[122,-19]],grip,'#fcc368')
    poly([[-24,-49],[-15,-52],[23,-50],[21,-5],[14,-1],[-22,-1]],steel,'#cb9356')
    poly([[-22,-47],[-13,-49],[-13,-6],[-22,-5]],'#536370','#efd499')
    poly([[-12,-44],[15,-44],[14,-8],[-12,-8]],steel,'#9b6b30')
    for(const y of [-46,-11])poly([[-24,y-3],[23,y-3],[23,y+1],[-24,y+2]],brass)
    for(const x of [-19,19])for(const y of [-17,-27,-37])dot(c,x,y,1.3,brass,alpha*.8)
    poly([[1,-40],[12,-27],[1,-14],[-10,-27]],brass)
    poly([[1,-36],[9,-27],[1,-18],[-7,-27]],'#642a19')
    poly([[1,-32],[5,-27],[1,-23],[-3,-27]],'#ffc968')
    poly([[-23,-7],[22,-8],[21,-2],[-23,-1]],'#72321e','#fbb14d')
    glow(c,1,-26,12,gold,.21*alpha)
    glow(c,0,-1,36,hot,.34*alpha*(1-lift))
    c.restore()
  }
  function forge(c,p,a){
    hammer(c,p,a)
    const heat=wave(p,.09,.76)*a
    shard(c,0,-16,89,-1,4,hot,heat*.32)
    shard(c,0,-16,73,1,1.2,gold,heat*.62)
    glow(c,0,-16,34,hot,heat*.31)
    for(let i=0;i<3;i++){
      const age=(p-strikes[i])*2.47
      if(age<0||age>=1)continue
      const x0=[-31,20,-3][i],y0=-16
      const pulse=wave(age,.055,.065)*(1-age)**3*a
      glow(c,x0,y0,60,hot,pulse*.77)
      shard(c,x0,y0,105,-1,4.7,hot,.58*pulse)
      shard(c,x0,y0,65,-1,1.7,ivory,pulse)
      star(c,x0,y0,18,gold,pulse)
      for(const [u,v,k,f] of seeds){
        const q=(age-u*.055)/(.41+.6*v)
        if(q<=0||q>=1)continue
        const dx=Math.sign(k-.5)*(37+147*Math.abs(k-.5)*2)
        const dy=-(17+194*f*f)
        const x=x0+dx*q*(1-.18*q),y=y0+dy*q+129*q*q
        const tail=.051*(1-.72*q)*(.33+v)
        const light=a*wave(q,.05,.49)
        shard(c,x,y,dx*(1-.36*q)*tail,(dy+258*q)*tail,.62+v*.62,hot,light)
        dot(c,x,y,.63+k*.79,q<.5?ivory:gold,light)
      }
    }
  }

  // 五行精华绕轴分离。升起的晶屑先分色，随后随旋涡聚成一束。
  function distill(c,p,t,a,palette){
    const taper=1-.58*ease(p)
    const point=(q,i)=>{
      const r=(26+72*(1-q)**2)*taper
      const angle=TAU*q*1.47+t*2.68+i*TAU/3
      return [cos(angle)*r,63-q*131+sin(angle)*r*.24]
    }
    for(let i=0;i<3;i++){
      const col=palette[i%palette.length]
      c.beginPath()
      for(let k=0;k<=52;k++)c.lineTo(...point(k/52,i))
      silk(c,col,a*.67,1.35)
      for(let k=0;k<20;k++){
        const [u,v,f,l]=seeds[k+20*i]
        const q=fract(t*(.27+.25*v)+u),[x,y]=point(q,i)
        const alpha=a*wave(q)
        if(k%7===0)star(c,x,y,4.6,col,alpha)
        else shard(c,x+16*(f-.5),y+16*(l-.5),0,1.5+3*l,1.3,col,alpha)
      }
    }
    glow(c,0,-61,24,jade,a*.42)
  }

  // 成品出现后，金箔与回纹只绕外缘游走，中央留给共用图鉴。
  function coronet(c,t,a,down,scale){
    const col=down?'#ee9e60':gold
    c.save()
    c.scale(scale,scale)
    c.rotate(t*.31)
    const count=down?6:8
    for(let j=0;j<count;j++){
      c.rotate(TAU/count)
      if(down&&(j===1||j===4))continue
      const arc=PI/count
      for(let i=0;i<2;i++){
        c.beginPath()
        c.arc(0,0,65+4*i,-arc+.036,arc-.036)
        ink(c,col,a*(i?.74:.47),i?.85:.58)
      }
      c.beginPath()
      c.moveTo(68,-13)
      c.quadraticCurveTo(69,-4,76,0)
      c.quadraticCurveTo(69,4,68,13)
      ink(c,col,a*.82,.86)
      shard(c,70,0,3.2,0,1.45,ivory,a)
      for(const side of [-1,1])dot(c,68,side*8,1,col,a*.82)
      if(j%2===0)star(c,77,0,4+sin(5*t+j),col,a)
    }
    c.restore()
  }
  function release(c,p,t,kind,outcome,a){
    const lost=outcome==='fail'||outcome==='stop',down=outcome==='down'
    const col=lost?'#f17447':down?'#efaa62':kind==='material'?jade:gold
    const burst=wave(p,.21,.24)*fade(p,.55,.23)
    glow(c,0,0,69,col,(lost?.32:.72)*burst*a)
    if(!lost){
      const k=ease((p-.12)/.69)
      c.beginPath()
      c.arc(0,0,12+100*k,0,TAU)
      silk(c,col,a*.8*wave(k,.3,.39),1.4-k)
      coronet(c,t,a*fade(p,.18,.56),down,.67+.33*ease((p-.15)/.4))
    }
    for(const [u,v,f,k] of seeds){
      const age=(p-.12-.16*u)/(.55+.17*k)
      if(age<0||age>=1)continue
      const q=ease(age),angle=TAU*v
      const d=lost?12+64*q:20+q*(48+f*77)
      const x=cos(angle)*d
      const y=sin(angle)*d*(lost?.52:.88)+(lost?age*age*94:0)
      const alpha=a*wave(age,.09,.43)
      if(lost){
        if(k>.75)glow(c,x,y,14,col,.21*alpha)
        shard(c,x,y,2*cos(angle),1+5*age,1.1,col,alpha)
      }else if(k>.79)star(c,x,y,2+f*4,col,alpha)
      else shard(c,x,y,cos(angle)*(2+8*(1-q)),sin(angle)*(2+8*(1-q)),.9,col,alpha)
    }
  }
  function paint(c,{w,h,t=0,phase,p=0,kind='pill',colors=[],outcome='ok',cx=w/2,cy=h/2,scale=1}){
    const unit=Math.min(h/260,w/340)*scale
    if(!(unit>0))return
    const span=Math.min(296,w*.46/unit)
    const palette=colors.length?colors.map(col=>/^#[\da-f]{3}$/i.test(col)
      ?'#'+col.slice(1).split('').map(n=>n+n).join(''):col):[gold,jade,hot]
    p=clamp(p)
    const lost=outcome==='fail'||outcome==='stop'
    c.save()
    c.translate(cx,cy)
    c.scale(unit,unit)
    c.globalCompositeOperation='lighter'
    c.lineCap='round'
    c.lineJoin='round'
    const tail=phase==='gain'?fade(p,1,.68):1
    dust(c,t,span,.45*tail)
    if(phase==='feed')feed(c,p,t,span,palette)
    if(phase==='work'||phase==='finish'){
      const work=phase==='work'
      const intensity=work?fade(p,0,.13):fade(p,.35,0)
      if(intensity>0){
        const q=work?p:1
        if(kind==='seal'){
        c.save();c.scale(.8,.94);c.translate(0,-5);script(c,q,t,intensity);c.restore()
      }
        else if(kind==='forge')forge(c,q,intensity)
        else if(kind==='material')distill(c,q,t,intensity,palette)
        else furnace(c,q,t,intensity)
      }
    }
    if(phase==='finish')release(c,p,t,kind,outcome,1)
    if(phase==='gain'&&!lost)coronet(c,t,tail,outcome==='down',1)
    c.restore()
  }
  globalThis.RemakeCraftFX=Object.freeze({paint})
})()
