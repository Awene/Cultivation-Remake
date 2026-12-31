// 当楼战斗演出，不计算命中、伤害或状态。传入起止点使用画布局部 CSS 像素。
// 每次出手只绘制 800ms。剑尖在 315ms 处抵达，随后留下残锋与碎光。
// controlled 模式只随 at(本招已过毫秒) 绘制，倍速和暂停由外部回放时钟统一推进。
function createSwordFX(canvas,embedded=false) {
  const ctx = canvas.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const duration = 800, contact = 315/duration
  const tau = Math.PI * 2
  const {sin, cos, PI} = Math
  const clamp = x => Math.max(0, Math.min(x, 1))
  const out = x => 1 - (1 - clamp(x)) ** 3
  const fade = (t, start, peak, end) => clamp((t-start)/(peak-start))*clamp((end-t)/(end-peak))
  const jade = ['#124a65','#149fae','#86f6ef']
  const cinnabar = ['#923121','#ec7331','#ffd076']
  const violet = ['#443881','#7466dc','#c4dcff']
  const spring = ['#216452','#33ae7a','#a1ffbf']
  const gold = ['#914d1c','#dda244','#ffeba5']
  const white = '#fffdf1'
  const night = () => window.RemakeTheme?.dark ?? ['night','dark'].includes(document.documentElement.dataset.theme)
  const active = []
  let width = 0, height = 0, unit = 1
  let controlled = false, paused = false, destroyed = false, frame = null
  let dark = false

  function path(color, alpha, stroke = 0) {
    ctx.globalAlpha = clamp(alpha)
    if (stroke) {
      ctx.strokeStyle = color
      ctx.lineWidth = stroke
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.fill()
    }
  }
  function glow(x,y,r,color,a) {
    if (a <= 0 || r <= 0) return
    const g = ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,color+'00')
    ctx.globalAlpha = clamp(a)
    ctx.fillStyle = g
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  function ray(x,y,angle,length,thick,color,alpha) {
    const dx = cos(angle), dy = sin(angle)
    ctx.beginPath()
    ctx.moveTo(x+dx*length,y+dy*length)
    ctx.lineTo(x-dy*thick,y+dx*thick)
    ctx.lineTo(x-dx*length*.32,y-dy*length*.32)
    ctx.lineTo(x+dy*thick,y-dx*thick)
    ctx.closePath()
    path(color,alpha)
  }
  function glint(x,y,angle,r,a,c) {
    for (let i=0; i<4; i++) ray(x,y,angle+i*PI/2,r*(i%2? .56:1),r*.15,c,a)
    glow(x,y,r*.6,white,a)
  }

  // 变化只在起手时生成，逐帧和暂停重绘共用同一组弧线与碎片。
  function noise(seed) {
    let v = seed >>> 0
    return () => ((v=(Math.imul(v,1664525)+1013904223)>>>0) / 4294967296)
  }
  function flecks(list,t,p,kind) {
    const strong = kind === 'crit' || kind === 'thunder'
    const rising = kind === 'summon' || kind === 'heal'
    for (const [u,v,f,w] of list) {
      const age = (t - u*.16) / (.66 + .18*w)
      if (age<=0 || age>=1) continue
      const k = out(age), angle = v*tau
      const dist = (strong?128:86)*(.3 + .7*f)*k
      const alpha = fade(age,0,.09,1)
      const x = rising ? 46*cos(angle)*(.5+f*.6) + 9*sin(t*tau+v) : cos(angle)*dist
      const y = rising ? 32*sin(angle) - 80*k*f : sin(angle)*dist*.81 + 31*age*age
      const color = w<.3 ? gold : p
      const d = (strong?1.25:1) * (.5 + .9*w)
      if (w>.65 && f>.3) {
        glint(x,y,angle+t, d*8*alpha,alpha,color[dark?2:1])
      } else {
        const r = rising ? -PI/2 : angle
        ray(x,y,r, d*(5+14*(1-k)),1.8*d,color[dark?2:0],alpha)
        ray(x,y,r, d*(3+10*(1-k)),.9*d,color[2],alpha)
      }
    }
  }

  // 阴阳两面的剑身、鎏金折枝剑格与双股剑穗。剑尖是局部原点。
  function sword(size,t,a,p) {
    ctx.save()
    ctx.scale(size,size)
    const [ink,paint,light] = p
    const metal = ctx.createLinearGradient(-112,0,0,0)
    metal.addColorStop(0,paint)
    metal.addColorStop(.54,light)
    metal.addColorStop(.93,white)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(-23,4.3)
    ctx.lineTo(-108,6)
    ctx.lineTo(-115,0)
    ctx.lineTo(-108,-6)
    ctx.lineTo(-23,-4.3)
    ctx.closePath()
    path(metal,a)
    path(ink,.92*a,1.4)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(-104,0)
    ctx.lineTo(-109,5)
    ctx.lineTo(-23,3.7)
    path(ink,a*.82)
    ray(-71,-1.8,0,55,1,white,a)
    ctx.fillStyle = ink
    ctx.globalAlpha = a
    ctx.fillRect(-141,-3.2,33,6.4)
    for(let i=0;i<6;i++) {
      ctx.beginPath()
      ctx.moveTo(-140+5*i,-3)
      ctx.lineTo(-137+5*i,3)
      path(gold[2],a,1.6)
    }
    for(const dir of [-1,1]) {
      ctx.beginPath()
      ctx.moveTo(-96,0)
      ctx.quadraticCurveTo(-108,dir*9,-107,dir*17)
      ctx.quadraticCurveTo(-117,dir*13,-115,dir*6)
      ctx.lineTo(-124,0)
      path(gold[1],a)
      path(gold[0],a,1)
      ctx.beginPath()
      ctx.moveTo(-141,0)
      ctx.bezierCurveTo(-159,dir*14,-171,sin(t*10)*18,-213,cos(t*13)*7+dir*3)
      ctx.bezierCurveTo(-169,sin(t*10)*18,-159,dir*3,-141,0)
      path(ink,.77*a)
    }
    for(const x of [-110,-142]) {
      ctx.beginPath()
      ctx.arc(x,0,5,0,tau)
      path(ink,a)
      path(gold[2],a,1.5)
    }
    glint(-110,0,.15,10,a,white)
    glint(-4,0,.25,19,a,white)
    ctx.restore()
  }

  // 二次曲线的局部切线决定飞剑角度，涂层叠加形成笔锋，末端逐丝退去。
  function fly(d,bow,p,t,kind) {
    if (t<0 || t>.71 || d<3) return
    const head = clamp(t/contact)**1.18
    const tail = clamp((t-.18)/.50)**1.36
    const span = head-tail
    if (span<=0) return
    const height = q => 4*bow*q*(1-q)
    const alpha = clamp(t/.16)*clamp((.71-t)/.35)
    const wash = ctx.createLinearGradient(d*tail,0,d*head,0)
    wash.addColorStop(0,p[0]+'00')
    wash.addColorStop(.45,p[1])
    wash.addColorStop(1,p[2])
    for (let i=-4; i<=4; i++) {
      const f = tail+span*(Math.abs(i)*.045)
      const h = head-span*Math.abs(i)*.024
      const mid = (f+h)/2
      const y = height(f)+(i*10+2*sin(i*7))*span
      const bend = 2*height(mid)-(height(f)+height(h))*.5+i*2
      ctx.beginPath()
      ctx.moveTo(d*f,y)
      ctx.quadraticCurveTo(d*mid,bend,d*h,height(h))
      ctx.quadraticCurveTo(d*mid,bend+(i===0?40:2+1.5*cos(i*4)),d*f,y)
      path(i===0?wash:i%2?p[dark?2:0]:p[1],alpha*(i===0? .78:.47))
    }
    ctx.beginPath()
    ctx.moveTo(d*tail,height(tail))
    ctx.quadraticCurveTo(d*(tail+head)/2,2*height((tail+head)/2)-(height(tail)+height(head))/2,d*head,height(head))
    path(wash,alpha,5)
    path(white,alpha*.77,1.6)
    for (let j=0;j<13;j++) {
      const k = (.073*j + t*.64) % 1
      const q = tail + k*span
      const x = d*q
      const y = height(q) + span*(sin(j*34+q)*37*(1-k)+4)
      const a = alpha * sin(k*PI)
      if (j%4===0) glint(x,y,0,4.5,a,gold[dark?2:1])
      else ray(x,y,Math.atan2(4*bow*(1-2*q),d),4+6*k,1.25,p[dark?2:0],a)
    }
    if (t>=.45) return
    const x = d*head, y = height(head)
    const a = clamp(t/.14)*clamp((.45-t)/.086)
    glow(x,y,45,p[1],a*.48)
    ctx.save()
    ctx.translate(x,y)
    // 剑尖在轨迹上，剑脊与剑身跨过的弧段对齐。
    const chord = Math.min(head,105/d)
    ctx.rotate(Math.atan2(4*bow*(1-2*head+chord),d))
    if(kind==='summon' || kind==='heal') {
      glint(0,0,t*6,24,a,p[2])
      glow(0,0,10,white,a)
    } else sword(Math.max(.03, Math.min(1.17,.40+d/530,x/140)),t,a,p)
    ctx.restore()
  }

  // 斩痕由几缕留白的柳叶形曲线组成。重击第二刀延迟交错，格挡只到阵面为止。
  function cut(t,angle,r,p) {
    if (t<=0 || t>=1) return
    const alpha = clamp(t/.14)*clamp((1-t)/.7)
    ctx.save()
    ctx.rotate(angle)
    const k = r*(.19+.81*out(t*2.6))
    ctx.scale(k,k)
    for (let i=0; i<4; i++) {
      const left = -.98 + i*.08
      const right = 1.1-i*.025
      const off = i*.025
      ctx.beginPath()
      ctx.moveTo(left,-.33+off*3)
      ctx.quadraticCurveTo(.1,.31+off,right,-.27+off*3)
      ctx.quadraticCurveTo(-.14,.47+off-(i? .13:0),left,-.33+off*3)
      path(i===0?p[0]:i===1?p[1]:i===2?white:p[2], alpha*(i===0? .83:1))
    }
    ctx.restore()
  }
  function ring(r,angle,squash,p,a,ornate) {
    ctx.save()
    if (squash < .5) ctx.scale(1,squash)
    else ctx.scale(squash,1)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.arc(0,0,r,0,tau)
    path(p[dark?2:0],a*.52,1.3)
    if (ornate) {
      ctx.beginPath()
      ctx.arc(0,0,r*.83,0,tau)
      path(p[1],a,1.5)
      for(let i=0;i<8;i++){
        ctx.rotate(PI/4)
        ctx.beginPath()
        ctx.moveTo(0,-r)
        ctx.lineTo(r*.71,0)
        ctx.lineTo(0,r*.71)
        path(p[dark?2:1],a*.7,1.1)
        ray(0,-r*.92,-PI/2,7,2.2,gold[dark?2:0],a)
      }
    }
    for(const n of [0,PI]){
      ctx.beginPath()
      ctx.arc(0,0,r,n,n+1.1)
      path(p[1],a,3.5)
      path(p[2],a,1.4)
    }
    ctx.restore()
  }
  function blossom(t,p) {
    const a = fade(t,0,.3,1)
    const r = 72*out(t*2.4)
    ctx.save()
    ctx.translate(0,10+r*.25)
    ring(r,1.1*t,.36,p,a,true)
    for(let i=-3;i<=3;i++){
      const h = 1.04*r*(1-Math.abs(i)*.1)
      ctx.save()
      ctx.rotate(i*.36)
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.quadraticCurveTo(-.3*h,-.32*h,0,-h)
      ctx.quadraticCurveTo(.3*h,-.32*h,0,0)
      path(p[1],a*.17)
      path(p[dark?2:0],a*.8,1.3)
      ray(0,-h*.42,-PI/2,h*.47,2.3,white,a)
      glint(0,-h,PI/4,6,a,gold[2])
      ctx.restore()
    }
    ctx.restore()
    glint(0,-r*.6,t*.8,22,a,p[2])
  }
  function wings(t,p) {
    const alpha = fade(t,0,.25,1), lift = out(t*1.8)
    const y = 28-60*lift
    const a = dark?2:0
    ring(70*lift,t,.34,p,alpha,true)
    ctx.save()
    ctx.translate(0,y)
    for (const z of [-1,1]) {
      ctx.save()
      ctx.scale(z,1)
      ctx.rotate((1-lift)*1.3+.09*sin(8*t))
      for (let i=0;i<8;i++) {
        const x = (98-7*i)*lift, h = 45-9*i
        ctx.beginPath()
        ctx.moveTo(0,4)
        ctx.bezierCurveTo(x*.28,15,x*.23,-21,x,-h)
        ctx.quadraticCurveTo(x*.8,5-h*.48,0,4)
        path(p[1],alpha*.44)
        path(i%3===0?gold[1]:p[a],alpha,1.4)
        ray(x,-h,-.58,5,1.5,white,alpha)
      }
      ctx.restore()
    }
    glint(0,4,PI/2,33*lift,alpha,white)
    ctx.restore()
  }
  function lightning(t,y,p,seeds) {
    const a = clamp((t-.18)/.12)*clamp((.68-t)/.23)
    if (!a) return
    const tips = Math.floor(13*clamp((t-.18)/(contact-.18)))
    const x = i => i===0 || i===12 ? 0 : (seeds[i][2]-.5)*46
    ctx.beginPath()
    for(let i=0;i<tips;i++){
      const py = y*(i/12-1)
      ctx.lineTo(x(i),py)
      if(i%3===1) {
        const off = seeds[i][0]>.5?1:-1
        ctx.lineTo(x(i)+off*32,py+8)
        ctx.lineTo(x(i)+off*26,py+22)
        ctx.lineTo(x(i)+off*54,py+29)
        ctx.moveTo(x(i),py)
      }
    }
    path(p[1],a*.14,14)
    path(p[dark?2:0],a*.78,4.5)
    path(white,a,1.8)
    for(let i=3;i<tips;i+=4)glow(x(i),y*(i/12-1),28,p[1],a*.56)
  }
  function paint(f) {
    const t = f.time/duration
    const {kind,side,seeds} = f
    const p = kind==='thunder' ? violet : kind==='heal' ? spring : side?cinnabar:jade
    const x = f.x*width, y = f.y*height
    const tx = f.tx*width, ty = f.ty*height
    const angle = Math.atan2(ty-y,tx-x)
    const distance = Math.hypot(tx-x,ty-y)/unit
    const dir = tx>=x ? 1:-1
    const miss = kind==='miss', magic = kind==='heal' || kind==='summon'
    const critical = kind==='crit'
    const guard = kind==='guard'
    const upstream = guard ? Math.min(distance*.42,54) : 0
    const wind = fade(t,0,.15,.38)
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(unit,unit)
    if (kind!=='thunder') {
      if(wind>0) {
        glow(0,0,42,p[1],.45*wind)
        glint(0,0,t*.8,24,wind,white)
        ring(out(t/.38)*36,t*2,.8,p,wind,false)
      }
      const dx = (tx-x)/unit - cos(angle)*upstream
      const evade = miss ? (ty>=height*.5 ? -1 : 1) * Math.min(51,height*.26/unit) : 0
      const dy = (ty-y)/unit - sin(angle)*upstream + evade
      const bow = Math.min(distance*.093,height*.19/unit,44) * dir * (y+ty>=height ? -1 : 1)
      ctx.save()
      ctx.rotate(Math.atan2(dy,dx))
      fly(Math.hypot(dx,dy), miss ? bow*.12 : bow,p,t,kind)
      ctx.restore()
    }
    ctx.restore()

    ctx.save()
    ctx.translate(tx,ty)
    ctx.scale(unit,unit)
    if(kind==='thunder')lightning(t,ty/unit,p,seeds)
    if (guard && t>.2) {
      const a = fade(t,.2,.38,1)
      ring(64*out((t-.2)/.22),t*.82,.84,gold,a,true)
      ctx.translate(-cos(angle)*upstream,-sin(angle)*upstream)
    }
    const age = clamp((t-contact)/(1-contact))
    if (age>0 && miss) {
      ctx.rotate(angle)
      for(const i of [-1,0,1]){
        ctx.beginPath()
        ctx.ellipse(0,0,63*out(age),46+6*i,-.22,PI+.09+i*.2,tau-.18+i*.2)
        path(i===0?p[1]:p[dark?2:0],fade(age,0,.16,1),i===0?2.5:1)
      }
    } else if (age>0) {
      const hit = fade(age,0,.12,.78)
      const r = out(age)*(critical?116:78)
      glow(0,0,r*1.24,p[1],hit*.58)
      if (kind==='summon') wings(age,p)
      else if (magic) blossom(age,p)
      else {
        if (kind!=='thunder')ctx.rotate(angle)
        ring(r,-age*2,1,p,hit,false)
        if (critical)cut((age-.11)*1.18,PI/3,96,gold)
        if (!guard && kind!=='thunder')cut(age,-PI/3,critical?108:88,p)
        if (kind==='thunder')ring(1.35*r,age*2,.32,p,fade(age,0,.17,1),true)
        glint(0,0,.75*age,hit*(critical?65:44),hit,white)
        glow(0,0,25,white,hit)
      }
      flecks(seeds,age,p,kind)
    }
    ctx.restore()
  }

  function redraw() {
    ctx.clearRect(0,0,width,height)
    dark = night()
    for (const f of active) if (f.time < duration) paint(f)
  }
  function at(elapsed) {
    if (!controlled || paused || destroyed || !active.length || !Number.isFinite(elapsed)) return
    const time = Math.max(0,Math.min(elapsed,duration))
    // 余韵散尽时只清一次屏，保留起手参数使向前拖回时仍能逐帧复现。
    if (active.every(f=>f.time===time)) return
    for (const f of active) f.time = time
    redraw()
  }
  function tick(now) {
    frame = null
    if (controlled || destroyed || paused) return
    for (let i=active.length-1;i>=0;i--) {
      const effect = active[i]
      effect.time += Math.max(0,now-effect.last)
      effect.last = Math.max(effect.last,now)
      if (effect.time>=duration) active.splice(i,1)
    }
    redraw()
    schedule()
  }
  function schedule() {
    if (frame===null && !controlled && !paused && !destroyed && active.length) frame = requestAnimationFrame(tick)
  }
  function clear() {
    if (frame!==null) cancelAnimationFrame(frame)
    frame = null
    controlled = false
    active.length = 0
    ctx.clearRect(0,0,width,height)
  }
  function resize(w,h) {
    if (destroyed) return
    if (w<=0 || h<=0) { clear(); width = height = 0; return }
    const dpr = Math.min(window.devicePixelRatio||1,2.5,Math.sqrt(2700000/(w*h)))
    const backingWidth = Math.max(1,Math.round(w*dpr)), backingHeight = Math.max(1,Math.round(h*dpr))
    if (w===width && h===height && canvas.width===backingWidth && canvas.height===backingHeight) return
    width = w
    height = h
    const grid=canvas.parentElement?.dataset.shape==='siege'
    unit = Math.min(grid ? .66 : 1.23,Math.max(.45,Math.min(width/630,height/185)))
    canvas.width = backingWidth
    canvas.height = backingHeight
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
    ctx.lineJoin = ctx.lineCap = 'round'
    redraw()
  }
  function strike({from,to,kind='hit',side=0,controlled:external=false}) {
    if (destroyed || paused || reduced.matches || !from || !to) return
    const [x,y] = from, [tx,ty] = to
    if (![x,y,tx,ty].every(Number.isFinite)) return
    if (!width || !height) resize(canvas.clientWidth,canvas.clientHeight)
    if (!width || !height) return
    if (controlled !== external) clear()
    controlled = external
    const random = noise(x*31+y*197+tx*919+ty*1703+kind.length)
    const count = kind==='crit' || kind==='thunder' ? 30 : 18
    const seeds = Array.from({length:count},()=>[random(),random(),random(),random()])
    if (active.length>=6) active.shift()
    active.push({x:x/width,y:y/height,tx:tx/width,ty:ty/height,kind,side,seeds,time:0,last:controlled?0:performance.now()})
    schedule()
  }
  function pause(value) {
    if (destroyed || !!value===paused) return
    paused = !!value
    if (paused) {
      if (frame!==null) cancelAnimationFrame(frame)
      frame = null
    } else if (!controlled) {
      const now = performance.now()
      for(const f of active) f.last = now
      schedule()
    }
  }
  function onResize() { resize(canvas.clientWidth,canvas.clientHeight) }
  const observer = new ResizeObserver(([entry])=>resize(entry.contentRect.width,entry.contentRect.height))
  observer.observe(canvas)
  // 正文组件可能随楼层滚动被移除，由元素观察器处理尺寸，不让全局监听保留旧楼。
  if(!embedded){
    reduced.addEventListener('change',clear)
    window.addEventListener('resize',onResize)
  }
  function destroy() {
    if (destroyed) return
    destroyed = true
    clear()
    observer.disconnect()
    reduced.removeEventListener('change',clear)
    window.removeEventListener('resize',onResize)
  }
  return {strike,at,pause,clear,destroy}
}
