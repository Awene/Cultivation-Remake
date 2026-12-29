// 单独读取当时的天气短语。解析结果只影响画面，原文原样显示。
// 先排除未发生、已结束的现象，再按单字识别，避免“雷雨已停”还剩一个“雷”。
const weatherTerm='(?:雷阵雨|雷雨|雨夹雪|雪夹雨|雨雪|风雪|风雨|风沙|沙尘暴?|沙暴|风暴|冰雹|雷声|雷电|闪电|雾霾|[大小暴骤阵微轻强狂细浓薄]?[晴阴雨雪雹雾霜雷风云沙霰霭岚霾])'
const pendingWeather=new RegExp('(?:无|没有|未见|不再|尚未|未|将有|将|欲|可能有|似要)(?:下|起|刮|降|有)?'+weatherTerm,'g')
const inactiveWeather=new RegExp(weatherTerm+'(?:已经|已|刚|渐渐|渐|初|暂|骤|尽)?(?:将至|欲来|将临|未至|未落|停歇|停了|停|歇|止|散去|散|霁|过|后|消|退)','g')
function readWeather(phrase) {
  const s=phrase.trim().split(/转为|转|渐变为|继而|随后|→/).at(-1)
    .replace(/无云|风和日丽|云开日出/g,'晴')
    .replace(/山雨欲来|[雨雪]势(?:已止|已停)|雾凇|积雪|残雪|雪山|雪地|冰雪消融|雨水节气|雨季|雪季|风平浪静|云开|沙[漠丘滩岸洲地沙]/g,'')
    .replace(pendingWeather,'').replace(inactiveWeather,'')
  const effects=[
    [/[雨霖]|淅沥/.test(s),'雨'],
    [/雪/.test(s),'雪'],
    [/[雹霰]|冰粒/.test(s),'雹'],
    [/雷|闪电|电闪/.test(s),'雷电'],
    [/[雾霭岚霾]/.test(s),'雾'],
    [/沙|扬尘|浮尘|尘暴/.test(s),'沙尘'],
    [/风/.test(s),'风'],
    [/[阴云]/.test(s),'云']
  ].filter(([on])=>on).map(([,name])=>name)
  const strength=/暴|狂|骤|倾盆|大雨|大雪|大风|强风|浓雾|大雾|瓢泼/.test(s)?1.65:
    /小雨|细雨|小雪|薄雾|微风|零星|轻风/.test(s) ? .66 : 1
  const clear=/晴|碧空|月朗|星空|星光|天清|朗月|明月/.test(s)
  return {effects,strength,clear,covered:/阴|浓云|乌云|雷雨|暴雨|暴雪|浓雾|沙尘?暴/.test(s)}
}

function linkSky(month,hour,weather,banner) {
  // 以修仙历月份试排季节。日月沿十二时辰移位，暂停阅读不会推进游戏时间。
  const season=Math.floor((month-1)/3)
  const night=hour<3||hour>=10
  const phase=night?(hour+2)%12/4:(hour-3)/6
  const x=28+44*phase, y=35-(13+[1,3,0,-3][season])*Math.sin(phase*Math.PI)
  const low=!night&&(hour===3||hour===9)
  const style=banner.style
  const set=(k,v)=>style.setProperty('--'+k,v)
  set('season',['#9bcba24d','#5599ac38','#d9a14250','#90bce05c'][season])
  set('x',x+'px')
  set('y',y+'px')
  set('sky',night?'#293856':low?'#ebba87':['#c5dccf','#afd9ea','#f1d3a1','#cedee9'][season])
  set('lighting','brightness('+(night ? .56 : low ? .9 : 1)+') saturate('+(weather.covered ? .65 : 1)+')')
  set('tint',night?'#101b42cb':low?'#fa955875':weather.covered?'#3a4d6a8c':'#fbf2cd33')
  banner.querySelector('#moon').style.display=night?'':'none'
  banner.querySelector('#sun').style.display=night?'none':''
  banner.querySelector('#orb').style.opacity=weather.covered?'.23':'1'
  banner.querySelector('.dial').toggleAttribute('data-night',night)
  const motif=['#petal','#firefly','#leaf','#flake'][season]
  for(const mark of banner.querySelectorAll('.mote use')){
    if(mark.getAttribute('href')!==motif)mark.setAttribute('href',motif)
  }
  return {season:'春夏秋冬'[season],night}
}

// 每个在视口中的横卷只占一个画布。由经过的秒数取样，停帧不补播。
function atmosphere(canvas) {
  const ctx=canvas.getContext('2d')
  let w=1,h=1,view=false,pause=false,token=0,t=0,last=0
  let sky={effects:[],strength:1}
  const has=x=>sky.effects.includes(x)
  const wrap=(x,n)=>(x%n+n)%n
  let seed=13
  const rng=()=>((seed=seed*16807%2147483647)/2147483647)
  const layer=Array.from({length:430},()=>({x:rng(),y:rng(),z:.35+rng()*.65,p:rng()*6.28}))
  function cloud(k,color,amount) {
    for(let i=0;i<k;i++){
      const p=layer[200+i]
      const x=(wrap(p.x+t*(.013+.008*p.z),1.8)-.4)*w
      const y=(.14+.86*p.y)*h + 6*Math.sin(.4*t+p.p)
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(w*.33,h*amount)
      const grad=ctx.createRadialGradient(0,0,0,0,0,1)
      grad.addColorStop(0,color)
      grad.addColorStop(1,'transparent')
      ctx.fillStyle=grad
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
  }
  function particles(kind,number,speed,drift){
    const rain=kind==='雨',snow=kind==='雪',hail=kind==='雹',dust=kind==='沙尘',star=kind==='星'
    const wind=has('风')?-31*sky.strength:-4
    const count=Math.min(layer.length,number*(star?1:sky.strength)*Math.min(1,w*h/120000+.26))
    ctx.lineCap='round'
    for(let i=0;i<count;i++){
      const {x,y,z,p}=layer[(i+(snow?64:0))%layer.length]
      const px=wrap(x*w+t*(wind+drift)*z+(snow?Math.sin(p+t*z)*13:0),w)
      const py=wrap(y*h+t*speed*z,h+20)-10
      ctx.globalAlpha=star ? .36+.32*Math.sin(t*z+p) : (.38+.6*z)
      if(rain||kind==='风'){
        ctx.beginPath()
        ctx.moveTo(px,py)
        ctx.lineWidth=rain ? .65+z*.68 : 1
        ctx.strokeStyle=rain?'rgba(248,252,255,.78)':'#fff9'
        if(rain) ctx.lineTo(px+(drift+wind)*z*.032,py+speed*z*.032)
        else ctx.quadraticCurveTo(px+38*z,py+3,px+72*z,py-3)
        ctx.stroke()
      }else{
        ctx.fillStyle=dust?'#f3c784':hail?'#d0edff':'#fff'
        ctx.beginPath()
        ctx.arc(px,py,(star?1.45:dust?1.6:hail?2.6:2.25)*z,0,Math.PI*2)
        ctx.fill()
      }
    }
    ctx.globalAlpha=1
  }
  function draw(){
    ctx.clearRect(0,0,w,h)
    if(has('云')||sky.covered)cloud(11,'#4d586e6e',.49)
    if(has('雾'))cloud(14,'#e5eff9a6',.32*sky.strength)
    if(has('沙尘')){cloud(9,'#dcad678c',.57);particles('沙尘',166,22,-190)}
    if(has('风')&&!has('雨')&&!has('雪'))particles('风',14,7,-148)
    if(has('雨'))particles('雨',174,438,-62)
    if(has('雪'))particles('雪',186,45,-9)
    if(has('雹'))particles('雹',66,294,-23)
    if(has('雷电')){
      // 云层内的微光缓慢起落，避免全屏闪烁。
      const glow=ctx.createRadialGradient(.78*w,.1*h,1,.78*w,.1*h,w*.34)
      glow.addColorStop(0,'rgba(205,219,255,'+(.15+.57*Math.pow((1+Math.cos(t*1.45))/2,9))+')')
      glow.addColorStop(1,'transparent')
      ctx.fillStyle=glow
      ctx.fillRect(0,0,w,h)
    }
    if(sky.clear&&!sky.covered){
      if(sky.night)particles('星',42,0,4)
      else cloud(4,'#fff0b94a',.6)
    }
  }
  function tick(now){
    if(!last||now-last>=32){
      if(last)t+=Math.min(now-last,70)/1000
      last=now
      draw()
    }
    token=requestAnimationFrame(tick)
  }
  function sync(){
    cancelAnimationFrame(token)
    last=0
    draw()
    const active=view&&!document.hidden&&!pause
    canvas.parentElement.classList.toggle('still',!active)
    if(active&&(sky.effects.length||sky.clear))token=requestAnimationFrame(tick)
  }
  new ResizeObserver(([entry])=>{
    const scale=Math.min(devicePixelRatio,2)
    w=Math.max(1,entry.contentRect.width)
    h=Math.max(1,entry.contentRect.height)
    canvas.width=Math.ceil(w*scale)
    canvas.height=Math.ceil(h*scale)
    ctx.setTransform(scale,0,0,scale,0,0)
    draw()
  }).observe(canvas)
  new IntersectionObserver(([entry])=>{view=entry.isIntersecting;sync()}).observe(canvas)
  document.addEventListener('visibilitychange',sync)
  return (state,paused)=>{sky=state;pause=paused;sync()}
}
