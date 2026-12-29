import { createWake } from './water.mjs'

// 《树下听雨》的动作按这张 2264 × 3248 画稿的像素位置绑定。
// 唇口与葫芦共用一个接触点。头、腕、肩分开转动，小腿绕膝盖摆动。
const meshVertex=`
precision highp float;
attribute vec2 rest;
uniform mediump int layer;
uniform vec4 head;
uniform vec3 flow;
uniform vec2 look;
uniform float time;
varying vec2 uv;
vec2 rotate(vec2 p,float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c)*p;
}
float zone(vec2 p,vec2 center,vec2 radius,float inner){
  return 1.-smoothstep(inner,1.,length((p-center)/radius));
}
void main(){
  uv=rest/vec2(2264.,3248.);
  if(layer==0){
    gl_Position=vec4((uv-.5)*vec2(2.,-2.),0.,1.);
    return;
  }
  if(layer==1 || layer==2){
    // 袜口向上延伸到前襟后面。两条小腿各占一张四边形，鞋子与膝关节保持固定距离。
    uv=(rest-vec2(1340.,2390.))/vec2(840.,640.);
    vec2 pivot=layer==1?vec2(1335.,1784.):vec2(1484.,1810.);
    float swing=time*2.06+.16*sin(time*.63);
    float angle=layer==1?.032*sin(swing):.027*sin(swing+2.46);
    angle*=.89+.11*sin(time*.89);
    vec2 leg=pivot+rotate(rest-pivot,angle);
    gl_Position=vec4((leg/vec2(2264.,3248.)-.5)*vec2(2.,-2.),0.,1.);
    return;
  }
  vec2 p=rest;
  float x=p.x,y=p.y;
  vec2 delta=vec2(0.);
  // 肩胛随着吸气提起，靠近腰带的衣料几乎不动。
  float shoulder=zone(p,vec2(947.,1190.),vec2(550.,538.),.34);
  delta=vec2(-4.8,-11.)*shoulder*head.w;
  vec2 lip=vec2(1241.,1082.);
  float face=zone(p,vec2(1152.,864.),vec2(509.,491.),.68);
  face*=1.-smoothstep(1082.,1226.,y);
  vec2 neck=rotate(p-lip,head.z)-(p-lip)+head.xy;
  delta=mix(delta,neck,face);

  // 抬手小酌。腕部随壶身，动作在袖口收束，壶口不离开嘴唇。
  float hand=smoothstep(1120.,1242.,x)*(1.-smoothstep(1480.,1590.,x));
  hand*=smoothstep(1051.,1110.,y)*(1.-smoothstep(1320.,1580.,y));
  delta=mix(delta,rotate(p-lip,flow.x)-(p-lip)+head.xy,hand);
  float knot=zone(p,vec2(1385.,1203.),vec2(22.,35.),.38);
  delta.x+=knot*flow.y*32.;

  // 步摇以红珠为轴。下端的细穗比珠子再迟半拍。
  float tassel=zone(p,vec2(901.,855.),vec2(110.,135.),.60)*smoothstep(776.,850.,y);
  vec2 thread=p-vec2(947.,778.);
  delta+=tassel*(rotate(thread,flow.y)-thread);
  float lock=zone(p,vec2(1430.,933.),vec2(116.,172.),.17);
  delta+=vec2(8.,4.)*lock*sin(time*2.8-.014*y);

  // 从发根到发梢依次承接风力，靠近树干、衣袖处渐弱。
  float lengthwise=clamp((960.-x)/930.,0.,1.);
  float base=1210.-.57*x+.00028*x*x;
  float hair=smoothstep(0.,.74,lengthwise)*smoothstep(base-165.,base-24.,y);
  hair*=1.-smoothstep(1380.-x*.38,1530.-x*.42,y);
  hair*=smoothstep(0.,98.,x);
  float wave=sin(time*2.15-5.4*lengthwise-y*.0025);
  float ripple=sin(time*3.27-7.6*lengthwise-y*.008);
  delta+=hair*vec2(4.*ripple+6.*flow.z,11.*wave+3.6*ripple+5.5*flow.z);
  float ribbon=zone(p,vec2(899.,2649.),vec2(205.,385.),.21);
  delta.x+=ribbon*(10.*sin(time*1.85-y*.004)+6.*flow.z);
  float cord=zone(p,vec2(638.,2840.),vec2(118.,309.),.14);
  delta.x+=cord*flow.y*81.;

  // 固定膝上衣料。不同褶裥接到同一阵风的时间略有差异，裙缘比里衬更轻。
  if(x>1040. && y>2050. && y<2660.){
    float hem=smoothstep(2060.,2580.,y)*smoothstep(1180.,1430.,x)*(1.-.5*smoothstep(1860.,2030.,x));
    float fold=sin(time*2.42-x*.012-(y-2280.)*.004);
    float breeze=sin(time*1.78-.55)+.31*sin(time*3.51-1.55);
    delta+=hem*vec2(-12.*breeze+6.*fold,7.4*fold-4.8*breeze);
    float fringe=zone(p,vec2(1803.,2447.),vec2(56.,137.),.11);
    delta.x+=fringe*flow.y*46.;
  }

  // 微小的扫视只牵动虹膜附近，眼睑和眼角留在脸部坐标系。
  float iris=zone(p,vec2(1202.,950.),vec2(26.,21.),.42)
            +zone(p,vec2(1283.,1018.),vec2(18.,17.),.46);
  delta+=look*iris;
  // 焰根固定在葫芦口，热气越高越容易被山风吹偏。
  float h=clamp((2280.-y)/702.,0.,1.);
  float fire=zone(p,vec2(2020.,1990.),vec2(209.,510.),.52);
  float flicker=sin(9.*time+.038*y)+.6*sin(6.4*time+.023*y+.018*x);
  delta+=fire*vec2(12.*h*flicker+24.*h*flow.z,7.*sin(8.*time+.024*y)*smoothstep(0.,.15,h));
  gl_Position=vec4(((p+delta)/vec2(2264.,3248.)-.5)*vec2(2.,-2.),0.,1.);
}`
const meshFragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D art;
uniform sampler2D backdrop;
uniform sampler2D boots;
uniform sampler2D water;
uniform vec2 pixel;
uniform vec3 impact;
vec3 reflectLight(vec3 rgb,vec3 slope){
  float facing=dot(slope.xy,vec2(-.51,-.86));
  float crest=max(0.,facing);
  float glint=.19*crest+.095*crest*crest+max(0.,slope.z)*.048;
  return rgb*(1.+.22*min(0.,facing))+glint*vec3(.8,.96,1.);
}
uniform mediump int layer;
// 底景的 RGB 是发丝、发髻、手腕等移开后露出的补画。透明度前 26% 用于接缝羽化，
// 余下部分是运动图层的轮廓。第一遍只画固定的山、树、天光，第二遍才按骨骼变形。
void main(){
  vec3 slope=vec3(0.);
  vec2 lens=vec2(0.);
  if(pixel.x>0.){
    vec2 at=gl_FragCoord.xy*pixel;
    slope=(texture2D(water,vec2(at.x,1.-at.y)).rgb*255.-128.)/128.;
    lens=slope.xy*vec2(.0055,.00383);
    // 点击的长波跑在墨色前面。以画宽为单位，保持屏幕上的波峰为正圆。
    if(impact.z>0. && impact.z<.88){
      float t=impact.z;
      vec2 d=(vec2(at.x,1.-at.y)-impact.xy)*vec2(1.,3248./2264.);
      float r=length(d);
      float x=r-t*(.64+1.04*t);
      float arc=sin(x*109.)*exp(-x*x*495.);
      x+=.036+t*.086;
      arc+=.62*sin(x*131.)*exp(-x*x*740.);
      vec2 tilt=d/max(r,.001)*arc*smoothstep(0.,.078,t)*(1.-smoothstep(.35,.88,t));
      lens+=tilt*vec2(.012,.00836);
      slope.xy+=tilt*.54;
    }
  }
  if(layer==1 || layer==2){
    vec4 foot=texture2D(boots,uv+lens*vec2(2264./840.,3248./640.));
    gl_FragColor=vec4(reflectLight(foot.rgb,slope),foot.a);
    return;
  }
  bool moving=layer==3;
  vec4 cover=texture2D(backdrop,uv+lens);
  if(moving && cover.a<=.26)discard;
  vec3 original=texture2D(art,uv+lens).rgb;
  if(moving){
    gl_FragColor=vec4(reflectLight(original,slope),smoothstep(.26,.98,cover.a));
  }else{
    // 束腰处没有被遮住的远景，静止部分始终显示原画，避免衣褶间露出山色。
    float fill=1.-smoothstep(1450.,1530.,uv.y*3248.);
    if(uv.x*2264.>1800. || uv.y*3248.>2110.)fill=1.;
    gl_FragColor=vec4(reflectLight(mix(original,cover.rgb,fill*smoothstep(.0,.26,cover.a)),slope),1.);
  }
}`

// 眼睛和流苏附近加密。其余部分只上传一次静态网格，逐帧传骨骼参数。
function lattice(){
  const sequence=steps=>{
    const a=[0]
    for(const [to,step] of steps)while(a.at(-1)<to)a.push(Math.min(to,a.at(-1)+step))
    return a
  }
  const xs=sequence([[815,19],[991,10],[1158,17],[1324,4],[1480,10],[1830,24],[2220,13],[2264,22]])
  const ys=sequence([[470,38],[744,19],[909,10],[1050,4],[1340,11],[1780,21],[2280,14],[3040,24],[3248,55]])
  const xy=[],indices=[],n=xs.length
  for(let j=0;j<ys.length;j++)for(let i=0;i<n;i++){
    xy.push(xs[i],ys[j])
    const k=j*n+i
    if(i && j)indices.push(k-n-1,k-n,k,k-n-1,k,k-1)
  }
  const legsStart=xy.length/2
  for(const [a,b] of [[1340,1750],[1750,2180]])xy.push(a,2390,b,2390,a,3030,b,3030)
  return {vertices:new Float32Array(xy),elements:new Uint16Array(indices),legsStart}
}

function rig(surface,image,plate,legs){
  const gl=surface.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
  if(!gl)return
  const program=gl.createProgram()
  for(const [kind,source] of [[gl.VERTEX_SHADER,meshVertex],[gl.FRAGMENT_SHADER,meshFragment]]){
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const {vertices,elements,legsStart}=lattice()
  const buffers=[]
  for(const [target,data] of [[gl.ARRAY_BUFFER,vertices],[gl.ELEMENT_ARRAY_BUFFER,elements]]){
    const buffer=gl.createBuffer()
    buffers.push(buffer)
    gl.bindBuffer(target,buffer)
    gl.bufferData(target,data,gl.STATIC_DRAW)
  }
  const pos=gl.getAttribLocation(program,'rest')
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0)
  gl.enableVertexAttribArray(pos)
  // 不常驻另一张原尺寸位图。只给当下显示尺寸留一点抗锯齿余量。
  const tex=document.createElement('canvas')
  tex.width=Math.min(1512,Math.ceil(surface.width*1.28))
  tex.height=Math.round(tex.width*3248/2264)
  const g=tex.getContext('2d')
  g.imageSmoothingQuality='high'
  function upload(source,unit){
    const texture=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(gl.TEXTURE_2D,texture)
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    g.clearRect(0,0,tex.width,tex.height)
    g.drawImage(source,0,0,tex.width,tex.height)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tex)
    return texture
  }
  const texture=upload(image,0),underlay=upload(plate,1)
  tex.width=Math.min(840,Math.round(tex.width*840/2264))
  tex.height=Math.round(tex.width*640/840)
  const stockings=upload(legs,2)
  tex.width=tex.height=1
  const uniform=name=>gl.getUniformLocation(program,name)
  const layer=uniform('layer')
  gl.uniform1i(uniform('art'),0)
  gl.uniform1i(uniform('backdrop'),1)
  gl.uniform1i(uniform('boots'),2)
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  gl.uniform1i(uniform('water'),3)
  const pixel=uniform('pixel'),impact=uniform('impact'),water=gl.createTexture()
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D,water)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  let allocated=false
  const head=uniform('head'),flow=uniform('flow'),look=uniform('look'),time=uniform('time')
  return {
    width:surface.width,
    draw(t,p,field){
      if(field){
        if(!allocated){
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,field.width,field.height,0,gl.RGBA,gl.UNSIGNED_BYTE,field.data)
          allocated=true
        }else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,field.width,field.height,gl.RGBA,gl.UNSIGNED_BYTE,field.data)
        const hit=field.impact
        gl.uniform3f(impact,hit?.x??0,hit?.y??0,hit?.point.time??0)
        gl.uniform2f(pixel,1/gl.drawingBufferWidth,1/gl.drawingBufferHeight)
      }else gl.uniform2f(pixel,0,0)
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
      gl.uniform4f(head,p.x,p.y,p.angle,p.breath)
      gl.uniform3f(flow,p.wrist,p.swing,p.wind)
      gl.uniform2f(look,p.dx,p.dy)
      gl.uniform1f(time,t)
      gl.disable(gl.BLEND)
      gl.uniform1i(layer,0)
      gl.drawElements(gl.TRIANGLES,elements.length,gl.UNSIGNED_SHORT,0)
      gl.enable(gl.BLEND)
      for(let side=0;side<2;side++){
        gl.uniform1i(layer,side+1)
        gl.drawArrays(gl.TRIANGLE_STRIP,legsStart+side*4,4)
      }
      gl.uniform1i(layer,3)
      gl.drawElements(gl.TRIANGLES,elements.length,gl.UNSIGNED_SHORT,0)
    },
    dispose(){
      for(const b of buffers)gl.deleteBuffer(b)
      gl.deleteTexture(texture)
      gl.deleteTexture(underlay)
      gl.deleteTexture(stockings)
      gl.deleteTexture(water)
      gl.useProgram(null)
      gl.deleteProgram(program)
    }
  }
}

// 两眼分别按原画上睑的弧度落下。十二帧合眸画稿共享头部坐标，睁开时反向播放。
function eyes(ctx,sheet,p){
  const closed=sheet.naturalWidth?Math.round(p.blink*12):0
  if(closed<5){
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    ctx.globalAlpha=(.56+.12*p.breath)*(1-closed/5)
    for(const [cx,cy,r] of [[1197,945,3.1],[1280,1016,2.4]]){
      const x=cx+p.dx,y=cy+p.dy
      const halo=ctx.createRadialGradient(x,y,0,x,y,r*6)
      halo.addColorStop(0,'#ffba48')
      halo.addColorStop(1,'#ff790000')
      ctx.fillStyle=halo
      ctx.fillRect(x-6*r,y-6*r,12*r,12*r)
      ctx.fillStyle='#ffffe8'
      ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()
    }
    ctx.restore()
  }
  if(closed){
    const n=closed-1
    ctx.drawImage(sheet,(n%4)*400,Math.floor(n/4)*320,400,320,1150,900,200,160)
  }
}

function envelope(t,start,up,hold,down){
  const v=Math.min(1,(t-start)/up,(start+up+hold+down-t)/down)
  return v<=0?0:v*v*(3-2*v)
}

function pendulum(){
  let offset=0,velocity=0
  return (target,dt)=>{
    velocity+=(target-offset)*49*dt
    velocity*=Math.exp(-5.3*dt)
    offset+=velocity*dt
    return offset
  }
}
function movement(){
  const tassel=pendulum(),followX=pendulum(),followY=pendulum()
  return (t,dt,cursor,rigged)=>{
    const cycle=t%13.7
    const sip=envelope(cycle,.74,1.33,.54,1.85)
    const blink=Math.max(envelope(cycle,1.79,.14,.34,.24),envelope(cycle,5.4,.09,.045,.15),
      envelope(cycle,8.22,.16,.11,.2),envelope(cycle,12.16,.1,.025,.14))
    const wind=.75*Math.sin(t*1.78)+.28*Math.sin(t*3.51-1)
    const breath=.84*Math.sin(t*1.63-.6)+.16*Math.sin(t*3.26)
    const glance=envelope(cycle,3.47,.19,1.8,.23)-envelope(cycle,8.28,.2,2.22,.18)
    const swing=tassel(.095*wind+.046*Math.sin(t*4.5)-.063*sip,dt)
    const dx=followX(cursor.x*3.5+glance*1.85,dt),dy=followY(cursor.y*2.2+glance*1.32,dt)
    const pose={wind,breath,blink,swing,x:0,y:0,angle:0,wrist:0,dx:0,dy:0}
    if(rigged)Object.assign(pose,{dx,dy,
      x:-7*sip+2.6*breath+dx*.72,y:-17*sip-5.8*breath+dy,
      angle:-.046*sip+.011*breath+dx*.0026,
      wrist:-.082*sip+.015*breath})
    return pose
  }
}

// 贴在前景的碎发独立于后方发束。末端更轻，笔锋随风摆动。
function looseHair(ctx,t,p){
  const a=16*Math.sin(2.22*t)+13*p.wind,b=9*Math.sin(2.22*t-1.2)
  ctx.fillStyle='#231e18bc'
  ctx.beginPath()
  ctx.moveTo(1348,804)
  ctx.bezierCurveTo(1422,819,1416+a,969,1482+b,948+a)
  ctx.bezierCurveTo(1410+a,976,1420,823,1346,815)
  ctx.fill()
  ctx.fillStyle='#47372cbd'
  ctx.beginPath()
  ctx.moveTo(1388,869)
  ctx.bezierCurveTo(1409,946,1372+a,1030,1442+b,1043+a)
  ctx.bezierCurveTo(1367+a,1035,1406,953,1388,869)
  ctx.fill()
  ctx.fillStyle='#2d221bef'
  ctx.beginPath()
  ctx.moveTo(1099,910)
  ctx.bezierCurveTo(1099,1138,1022+a,1243,963+a*1.2,1198+b)
  ctx.bezierCurveTo(1032+a,1233,1092,1114,1099,910)
  ctx.fill()
  const tx=947-87*Math.cos(p.swing)-145*Math.sin(p.swing)
  ctx.strokeStyle='#bd9347bf';ctx.lineWidth=2.4
  ctx.beginPath()
  ctx.moveTo(944,789);ctx.quadraticCurveTo(911,911-b,tx-a*.7,921-b);ctx.stroke()
}

function firelight(ctx,t,p){
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  const flicker=1+.21*Math.sin(t*9.3)+.13*Math.sin(t*7.1+1.3)+.09*Math.sin(t*16.3)
  const x=2017+p.wind*17,y=2166+15*Math.sin(t*6.7)
  const light=ctx.createRadialGradient(x,y,10,x,y,354)
  light.addColorStop(0,'#ffb12e79')
  light.addColorStop(.46,'#fc790745')
  light.addColorStop(1,'#ff8b0d00')
  ctx.fillStyle=light
  ctx.globalAlpha=flicker*.68
  ctx.fillRect(x-354,y-354,708,708)
  for(let i=0;i<17;i++){
    const a=(t*(.42+.12*Math.sin(i*7))+.618*i)%1
    const px=2022+76*Math.sin(i*19)+a*(68*Math.sin(i+t*2)+64*p.wind)
    const py=2220-a*(476+153*Math.sin(i*2))
    ctx.globalAlpha=Math.sin(a*Math.PI)*.92
    ctx.fillStyle=i%2?'#ffd986':'#ee7d2a'
    ctx.beginPath()
    ctx.ellipse(px,py,1.6+1.4*Math.sin(i)**2,3.6+i%6,.44*Math.sin(i+t*2),0,Math.PI*2);ctx.fill()
  }
  ctx.restore()
}

export function createActor(surface,image,eyelids,backdrop,footwear){
  const sheet=new Image(),plate=new Image(),legs=new Image()
  const move=movement(),wake=createWake()
  const pointer={x:0,y:0}
  let puppet,unavailable=false
  function release(){
    wake.clear()
    puppet?.dispose()
    puppet=null
    surface.hidden=true
    surface.width=surface.height=1
  }
  surface.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    unavailable=true;puppet=null;surface.hidden=true
  })
  surface.addEventListener('webglcontextrestored',()=>{unavailable=false})
  return {
    pointer,wake,
    release,
    paint(ctx,t,dt){
      if(!sheet.hasAttribute('src'))sheet.src=eyelids
      if(!unavailable && surface.width!==ctx.canvas.width){
        surface.width=ctx.canvas.width;surface.height=ctx.canvas.height
        if(puppet && (surface.width>puppet.width*1.25 || surface.width<puppet.width*.65)){
          puppet.dispose();puppet=null
        }
      }
      if(!plate.hasAttribute('src'))plate.src=backdrop
      if(!legs.hasAttribute('src'))legs.src=footwear
      if(!puppet && !unavailable && plate.naturalWidth && legs.naturalWidth && plate.complete && legs.complete){
        try{puppet=rig(surface,image,plate,legs)}catch{ /* 不支持贴图的嵌入页仍可使用原画与二维动效。 */ }
        unavailable=!puppet
        surface.hidden=unavailable
      }
      const p=move(t,dt,pointer,Boolean(puppet))
      const field=wake.update(dt)
      puppet?.draw(t,p,field)
      if(field && !puppet)wake.paintLight(ctx,field)
      ctx.save()
      ctx.translate(1241+p.x,1082+p.y);ctx.rotate(p.angle);ctx.translate(-1241,-1082)
      eyes(ctx,sheet,p)
      looseHair(ctx,t,p)
      ctx.restore()
      firelight(ctx,t,p)
      if(field)wake.caustics(ctx)
    }
  }
}
