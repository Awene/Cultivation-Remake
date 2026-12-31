// 按凡界舆图.html 的顺序读实画图籍，不启动正式阅图页，也不改地图和存档。
const worldAtlas=(()=>{
  const layers=[
    ['YUNLIANG','05_梁州'],['GUANHAI','合卷/04+11_辰州与青州'],['XINGYUAN','06_星州'],
    ['DONGXI','14_旸洲'],['ZELING','合卷/12-13_苍州与泽州'],['CANGHAI','合卷/07-08_沧洲与临洲'],
    ['NANJING','合卷/15-17_丹琼梵'],['BIHAI','合卷/08-09_临洲与霜洲'],['MINGLIAN','17_梵洲'],
    ['HUANGZHOU','合卷/10+17_荒洲与梵洲'],['SIZHOU','合卷/01-04_西陆']
  ]
  const base=globalThis.folioMapRoot||new URL('../../../map/',document.baseURI).href
  const packed=globalThis.folioMapAssets
  const asset=path=>packed?.[path]||base+path
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
  let loading,atlas,time,small,full
  function load(key,path){
    if(globalThis[key])return
    return new Promise((done,fail)=>{
      const script=document.createElement('script')
      script.src=base+path+'.js'
      script.onload=()=>{script.remove();done()}
      script.onerror=()=>{script.remove();fail(Error('无法加载'+path))}
      document.head.append(script)
    })
  }
  async function read(){
    if(!packed)await Promise.all([
      load('FANJIE','全图/图籍'),...layers.map(([id,dir])=>load(id,dir+'/图籍')),
      load('ZHOU_ATLAS','州界/图层'),load('HAITU','潮海/海图'),load('FANJIE_LORE','地志/介绍')
    ])
    const {FANJIE:sheet,FANJIE_LORE:lore,ZHOU_ATLAS:plate,HAITU:tides}=globalThis
    const volumes=layers.map(([key,dir])=>[globalThis[key],dir])
    const items=new Map()
    // 舍弃旧西陆题名，按实画中心而非道路端点定位。两处地志补点沿用合卷.js 的坐标。
    for(const book of [sheet,...volumes.map(([book])=>book)]){
      for(const i of book.reset||[])items.delete(i)
      for(const o of book.items)items.set(o.i,o)
    }
    const drawn=new Map([...items.values()].filter(o=>o.kind==='point').map(o=>[o.id,o]))
    const regions=plate.places.map(([name,x,y],i)=>{
      const {box,code}=lore.domains.find(d=>d.name===name)
      return {name,x,y,box,id:'dom_fj_'+code,i}
    })
    const places=[]
    for(const [key,node] of Object.entries(lore.nodes)){
      const plot=drawn.get(key)
      if(!plot&&!node.coord)continue
      const [x,y]=plot?[plot.x,plot.y]:node.coord
      const province=regions.find(d=>d.id==='dom_fj_'+node.id.split('_')[2])
      places.push({...node,x,y,domain:province?.name,type:node.type||plot?.type,major:plot?.major,
        aliases:[node.alias,plot?.alias,plot?.name].filter(Boolean).join(' ')})
    }
    const all=[...regions,...places]
    const byId=new Map(all.map(p=>[p.id,p]))
    const search=text=>{
      const q=text.trim().toLowerCase()
      if(!q)return regions
      const exact=[],matches=[],more=[]
      for(const p of all){
        if(p.name===q||p.id===q)exact.push(p)
        else if(p.name.includes(q))matches.push(p)
        else if(p.domain===q||p.aliases?.toLowerCase().includes(q))more.push(p)
      }
      return [...exact,...matches,...more]
    }
    return {sheet,volumes,tides,regions,places,byId,search,borders:plate.lines.map(d=>new Path2D(d))}
  }
  function ready(){
    return loading??=read().then(data=>atlas=data).catch(error=>{loading=null;throw error})
  }
  function here(){
    const node=atlas.byId.get(time?.node)
    if(node&&(!time.sect||node.name===time.sect))return node
    const matches=atlas.places.filter(p=>p.name===(time?.sect||time?.where))
    if(matches.length===1)return matches[0]
    const local=matches.filter(p=>p.domain===time?.domain)
    return local.length===1?local[0]:null
  }
  // 每个视口只缓存当前和刚刚划过的瓦片。题名独立于底图，瓦片到达不重建按钮。
  function painting(canvas,camera,near){
    const ctx=canvas.getContext('2d'),cache=new Map(),{sheet,volumes,tides,borders}=atlas
    let raf=0,disposed=false,frame=0
    function refresh(){
      if(!disposed&&!raf)raf=requestAnimationFrame(draw)
    }
    function image(path){
      let im=cache.get(path)
      if(!im){
        im=new Image()
        im.onload=refresh
        im.src=asset(path)
      }else cache.delete(path)
      cache.set(path,im)
      return im.naturalWidth?im:null
    }
    function draw(){
      raf=0
      const {x,y,s,W,H,dpr}=camera
      if(!W||!H)return
      const dx=W/2-x*s,dy=H/2-y*s,ratio=s*dpr
      const round=n=>Math.round(n*dpr)/dpr
      ctx.setTransform(dpr,0,0,dpr,0,0)
      ctx.clearRect(0,0,W,H)
      frame=0
      function visible({l,t,w,h}){
        return dx+l*s<W&&dy+t*s<H&&dx+(l+w)*s>0&&dy+(t+h)*s>0
      }
      function place(path,{l,t,w,h}){
        const im=image(path)
        frame++
        if(im)ctx.drawImage(im,dx+l*s,dy+t*s,w*s,h*s)
      }
      function tiles(book,dir,z){
        if(!visible(book))return
        const left=dx+book.l*s,top=dy+book.t*s,size=sheet.tile*s/z,bleed=4*s/z
        const endX=Math.ceil(Math.min(W-left,book.w*s)/size),endY=Math.ceil(Math.min(H-top,book.h*s)/size)
        ctx.save()
        ctx.beginPath()
        ctx.rect(left,top,book.w*s,book.h*s)
        ctx.clip()
        for(let j=Math.max(0,Math.floor(-top/size));j<endY;j++)for(let i=Math.max(0,Math.floor(-left/size));i<endX;i++){
          const im=image(dir+'/凡界瓦片/'+z+'-'+i+'-'+j+'.webp')
          frame++
          if(!im)continue
          const a=left+i*size,b=top+j*size
          ctx.save()
          ctx.beginPath()
          ctx.rect(round(a),round(b),round(a+size)-round(a),round(b+size)-round(b))
          ctx.clip()
          ctx.drawImage(im,a-bleed,b-bleed,size+2*bleed,size+2*bleed)
          ctx.restore()
        }
        ctx.restore()
      }
      ctx.save()
      ctx.beginPath()
      ctx.rect(dx+sheet.l*s,dy+sheet.t*s,sheet.w*s,sheet.h*s)
      ctx.clip()
      place('合卷/卷底.webp',sheet)
      // 卷底是现行各卷 2 px/G 的合成。近景按正式发布顺序从同一组带出血瓦片合卷。
      if(near||ratio>2){
        const z=sheet.scales.find(n=>n>=ratio*.94)||sheet.scales.at(-1)
        ctx.save()
        ctx.beginPath()
        ctx.rect(0,0,W,H)
        for(const [i,[a,b]] of volumes.at(-1)[0].interior.entries()){
          if(!i)ctx.moveTo(dx+a*s,dy+b*s)
          else ctx.lineTo(dx+a*s,dy+b*s)
        }
        ctx.closePath()
        ctx.clip('evenodd')
        tiles(sheet,'全图',z)
        ctx.restore()
        for(const [book,dir] of volumes){
          tiles(book,dir,near?book.mid:ratio>17?book.z:ratio>8.5?book.mid:z)
          if(book.wash)tiles(book.wash,book.wash.dir,z)
        }
        for(const before of [true,false]){
          if(!before)tiles(sheet,'潮海',z)
          for(const part of tides.patches)if(!!part.before===before&&visible(part))place('潮海/'+part.id+'.webp',part)
        }
      }
      if(camera.borders){
        ctx.translate(dx+sheet.l*s,dy+sheet.t*s)
        ctx.scale(s,s)
        for(const [i,path] of borders.entries()){
          if(i)ctx.setLineDash([4/s,4/s])
          ctx.lineWidth=3/s;ctx.strokeStyle='#633d2c85';ctx.stroke(path)
          ctx.lineWidth=1.4/s;ctx.strokeStyle='#fff1cc';ctx.stroke(path)
        }
      }
      ctx.restore()
      while(cache.size>Math.max(near?12:40,frame))cache.delete(cache.keys().next().value)
    }
    return {refresh,destroy(){
      disposed=true;cancelAnimationFrame(raf)
      for(const im of cache.values())im.onload=null
      cache.clear()
    }}
  }
  const stageHTML=near=>'<div class="faStage" '+(near?'':'tabindex="0" ')+
    'role="group" aria-label="'+(near?'当前位置附近':'拖动或用方向键平移，双指或正负号缩放，0 全览，斜杠查地名')+'">'+
    '<canvas width="1" height="1" aria-hidden="true"></canvas><div class="faMarks"></div></div>'
  function markPlaces(host,c,home,selected,near){
    const {s,W,H}=c
    const labels=[],used=[]
    const pos=p=>[W/2+(p.x-c.x)*s,H/2+(p.y-c.y)*s]
    // 窄屏整州入框时倍率仍不足 1，选州后也应能直接点到州内城镇。
    const crowded=c.overview||s<.65
    if(c.names&&crowded){
      const width=clamp(s*117,33,96)
      host.style.setProperty('--title-width',width+'px')
      host.style.setProperty('--province-ink','url("'+asset('州界/舒体.webp')+'")')
      const pins=[home,selected].filter(Boolean).map(pos)
      for(const p of atlas.regions){
        let [a,b]=pos(p)
        if(a<0||b<0||a>W||b>H)continue
        // 缩至全图时，州名让开所在地朱点。落点仍是原图坐标。
        for(const [u,v] of pins){
          if(Math.abs(a-u)<width*.43+11&&Math.abs(b-v)<width*.24+10)
            a=clamp(u+Math.sign(a-u||1)*(width*.43+11),width/2,W-width/2)
        }
        labels.push('<button type="button" data-map-id="'+p.id+'" class="faProvince" style="left:'+a+'px;top:'+b+
          'px"><i style="background-position:'+(p.i%4*100/3)+'% '+Math.floor(p.i/4)*25+'%"></i><span class="assist">'+esc(p.name)+'</span></button>')
      }
    }
    const candidates=[]
    for(const p of atlas.places){
      if(p!==home&&p!==selected&&(!c.names||crowded||s<3&&!p.major))continue
      const [a,b]=pos(p)
      if(a<8||b<8||a>W-8||b>H-8)continue
      const rank=p===selected?0:p===home?1:p.major?2:p.type==='聚落'?3:4
      candidates.push({a,b,p,rank})
    }
    const within=(x,y,w,h)=>x>=w+3&&x<=W-w-3&&y>h+2&&y<H-h-2&&
      !(near&&y<h+57&&(x<w+47||x>W-w-57))&&
      !used.some(([u,v,r,t])=>Math.abs(x-u)<w+r+4&&Math.abs(y-v)<h+t+4)
    for(const {a,b,p,rank} of candidates.sort((a,b)=>a.rank-b.rank)){
      const flag=rank<2
      if(!flag&&!within(a,b,6,6))continue
      let tag=''
      if(!crowded&&c.names){
        const w=p.name.length*(flag?10:8.5)+4,h=flag?14:12
        const gap=flag?29:23
        const offsets=[[0,-gap],[0,gap],[w+13,0],[-w-13,0]]
        for(const [u,v] of offsets){
          const x=clamp(a+u,w+4,W-w-4),y=b+v
          if(!within(x,y,w,h)||Math.abs(y-b)<h&&Math.abs(x-a)<w+5)continue
          if(!flag&&candidates.some(q=>q.p!==p&&Math.abs(x-q.a)<w+6&&Math.abs(y-q.b)<h+5))continue
          used.push([x,y,w,h])
          tag='<span style="left:calc(50% + '+(x-a)+'px);top:calc(50% + '+(y-b)+'px)">'+esc(p.name)+'</span>'
          break
        }
      }
      if(!tag&&!flag&&s<4)continue
      used.push([a,b,flag?12:7,flag?12:7])
      const own=p===home
      labels.push('<button type="button" data-map-id="'+p.id+'" class="faMark'+(own?' faHere':flag?' faChosen':'')+
        '" style="left:'+a+'px;top:'+b+'px" aria-label="'+(own?'当前位置，':'')+esc(p.name)+'"'+(own?' aria-current="location"':'')+
        (near?' aria-controls="nearLore" aria-expanded="'+(p===selected)+'"':'')+'>'+tag+'</button>')
    }
    host.innerHTML=labels.join('')
  }
  function viewport(stage,home,near,select,updated,blank){
    const canvas=stage.querySelector('canvas'),marks=stage.querySelector('.faMarks')
    const sheet=atlas.sheet
    const c={W:0,H:0,dpr:1,x:0,y:0,s:1,borders:false,names:true}
    const painter=painting(canvas,c,near)
    let focus=near?home:null,free=false,active=null,tick=0
    const fit=()=>Math.min((c.W-10)/sheet.w,(c.H-10)/sheet.h)
    function update(){
      tick=0
      if(!c.W||!c.H)return
      const min=fit()
      if(!free){
        if(!focus||focus.box){
          const [l,t,r,b]=focus?.box||[sheet.l,sheet.t,sheet.l+sheet.w,sheet.t+sheet.h]
          c.x=(l+r)/2;c.y=(t+b)/2
          c.s=focus?Math.max(min,Math.min(c.W/(r-l),c.H/(b-t))*.92):min
        }else{
          c.x=focus.x;c.y=focus.y
          c.s=near?clamp(c.W/81,9,12):clamp(c.W/81,9.5,19)
          // 地志占去部分画幅后，保留当前位置和选中地点，收起时复原近景。
          if(near&&active&&active!==home){
            const dx=active.x-home.x,dy=active.y-home.y
            c.x=home.x+dx/2;c.y=home.y+dy/2
            if(dx)c.s=Math.min(c.s,Math.max(1,c.W-100)/Math.abs(dx))
            if(dy)c.s=Math.min(c.s,Math.max(1,c.H-116)/Math.abs(dy))
          }
        }
      }
      c.s=clamp(c.s,min,48)
      c.overview=!near&&c.s<=min*1.0001
      if(!near){
        const u=Math.min(sheet.w/2,c.W*.4/c.s),v=Math.min(sheet.h/2,c.H*.4/c.s)
        c.x=clamp(c.x,sheet.l+u,sheet.l+sheet.w-u)
        c.y=clamp(c.y,sheet.t+v,sheet.t+sheet.h-v)
      }
      painter.refresh()
      markPlaces(marks,c,home,active,near)
      updated?.(c.s/min,c.s>=48)
    }
    function schedule(){
      if(!tick)tick=requestAnimationFrame(update)
    }
    const observer=new ResizeObserver(([entry])=>{
      if(!stage.isConnected)return
      const {width,height}=entry.contentRect
      c.W=width;c.H=height;c.dpr=Math.min(devicePixelRatio||1,2)
      canvas.width=Math.round(width*c.dpr)
      canvas.height=Math.round(height*c.dpr)
      schedule()
    })
    observer.observe(stage)
    function center(p,detail=false){
      focus=p;active=detail?p:null;free=false
      // 切屏和收起地志可能连续发生。取消旧尺寸的待绘帧，等 ResizeObserver 按新画幅恢复焦点。
      if(near&&(Math.round(c.W)!==stage.clientWidth||Math.round(c.H)!==stage.clientHeight)){
        cancelAnimationFrame(tick)
        tick=0
        return
      }
      schedule()
    }
    function zoom(factor,[x,y]=[c.W/2,c.H/2],[u,v]=[x,y]){
      free=true
      const s=clamp(c.s*factor,fit(),48)
      c.x+=(x-c.W/2)/c.s-(u-c.W/2)/s
      c.y+=(y-c.H/2)/c.s-(v-c.H/2)/s
      c.s=s
      schedule()
    }
    let drag=false
    stage.onclick=e=>{
      if(drag&&e.detail)return
      const id=e.target.closest('[data-map-id]')?.dataset.mapId
      if(id)select(atlas.byId.get(id))
      else blank()
    }
    if(!near){
      const pointers=new Map()
      let rect
      const xy=e=>[e.clientX-rect.left,e.clientY-rect.top]
      const span=()=>{
        const [[a,b],[x,y]]=[...pointers.values()]
        return {mid:[(a+x)/2,(b+y)/2],size:Math.max(1,Math.hypot(a-x,b-y))}
      }
      stage.onpointerdown=e=>{
        if(e.button!==0||pointers.size>=2)return
        if(!pointers.size){
          drag=false
          rect=stage.getBoundingClientRect()
        }
        pointers.set(e.pointerId,xy(e))
        if(pointers.size===2)drag=true
      }
      stage.onpointermove=e=>{
        if(!pointers.has(e.pointerId))return
        if(!e.buttons&&e.pointerType==='mouse'){pointers.clear();return}
        const prev=pointers.get(e.pointerId),next=xy(e)
        if(!drag&&Math.hypot(next[0]-prev[0],next[1]-prev[1])<5)return
        drag=true
        stage.setPointerCapture(e.pointerId)
        stage.classList.add('faDrag')
        const from=pointers.size===2&&span()
        pointers.set(e.pointerId,next)
        if(from){
          const to=span()
          zoom(to.size/from.size,from.mid,to.mid)
        }else zoom(1,prev,next)
      }
      stage.onpointercancel=stage.onpointerup=e=>{
        pointers.delete(e.pointerId)
        if(!pointers.size)stage.classList.remove('faDrag')
      }
      // 手指从题名开始拖动时，原按钮会先丢失隐式捕获，勿中断画布的新捕获。
      stage.onlostpointercapture=e=>{if(e.target===stage)stage.onpointerup(e)}
      stage.addEventListener('wheel',e=>{
        e.preventDefault()
        const r=stage.getBoundingClientRect()
        zoom(Math.exp(-clamp(e.deltaY,-350,350)*.0021),[e.clientX-r.left,e.clientY-r.top])
      },{passive:false})
      stage.ondblclick=e=>{
        if(e.target.closest('button'))return
        const r=stage.getBoundingClientRect()
        zoom(2,[e.clientX-r.left,e.clientY-r.top])
      }
    }
    return {center,zoom,toggle(key){c[key]=!c[key];schedule();return c[key]},
      destroy(){observer.disconnect();cancelAnimationFrame(tick);painter.destroy()}}
  }
  function page(){
    return '<div class="nearAtlas"><div class="nearSheet">'+stageHTML(true)+
      '<span class="faNorth" aria-hidden="true">北<i></i></span>'+
      '<button type="button" data-map-open aria-label="展开全图" title="展开全图" aria-haspopup="dialog">'+icon('zoom')+'</button>'+
      '<p role="status" class="faWait">山川入卷…</p></div>'+
      '<aside id="nearLore" class="nearLore" hidden aria-label="地志" tabindex="-1"></aside></div>'
  }
  function mount(hero){
    const previous=small?.place,origin=small?.home
    small?.destroy();small=null
    time=hero?.time
    const root=document.querySelector('.nearAtlas')
    if(!root)return
    const wait=root.querySelector('.faWait')
    root.querySelector('[data-map-open]').onclick=()=>open()
    ready().then(()=>{
      if(!root.isConnected)return
      const home=here()
      if(!home){wait.textContent='此地尚未标入舆图，可在全图中查找。';return}
      wait.hidden=true
      const stage=root.querySelector('.faStage'),aside=root.querySelector('.nearLore')
      let returnTo=''
      const map=viewport(stage,home,true,choose,()=>{
        if(!returnTo)return
        const mark=stage.querySelector('[data-map-id="'+returnTo+'"]')||root.querySelector('[data-map-open]')
        mark.focus({preventScroll:true})
        returnTo=''
      },closeLore)
      const local=small={home,destroy:map.destroy,closeLore}
      function choose(place,restore=false){
        local.place=place
        showLore(aside,place)
        map.center(place,true)
        if(!restore)aside.focus({preventScroll:true})
      }
      function closeLore(){
        if(aside.hidden)return false
        returnTo=local.place.id
        local.place=null
        aside.hidden=true
        map.center(home)
        return true
      }
      aside.onclick=e=>{if(e.target.closest('[data-ma="less"]'))closeLore()}
      if(previous&&origin===home)choose(previous,true)
    }).catch(()=>{wait.textContent='图籍未能展开，请检查地图目录后重试。'})
  }
  function tool(action,symbol,text,title){
    return '<button type="button" data-ma="'+action+'" aria-label="'+title+'" title="'+title+'">'+icon(symbol)+'<span>'+text+'</span></button>'
  }
  function showLore(aside,p){
    aside.hidden=false
    aside.innerHTML='<div>'+tool('less','close','','收起地志')+'<span>'+esc([p.domain,p.type].filter(Boolean).join(' · '))+'</span>'+
      '<h3>'+esc(p.name)+'</h3></div>'+
      (p.art?'<img src="'+esc(asset(p.art))+'" width="600" height="360" alt="'+esc(p.name)+'风物">':'')+
      '<p>'+esc(p.text||'此处暂未收录地志。')+'</p>'
    const img=aside.querySelector('img')
    if(img)img.onerror=()=>img.remove()
    aside.scrollTop=0
  }
  function open(target=''){
    if(full){full.jump?.(target);return}
    const previous=document.activeElement
    const dialog=document.createElement('dialog')
    dialog.className='folioAtlas'
    dialog.setAttribute('aria-label','凡界舆图')
    dialog.innerHTML='<header><h2>凡界舆图</h2>'+
      '<div class="faSearch">'+icon('search')+
      '<input type="search" name="map-location" autocomplete="off" spellcheck="false" aria-label="查地名或州域" placeholder="查地名、州域…" aria-controls="faResults">'+
      '<div id="faResults" hidden></div></div>'+tool('close','close','收起','收起全图')+'</header>'+
      '<div class="faScene">'+stageHTML(false)+'<p role="status" class="faWait">山川入卷…</p>'+
      '<aside class="faLore" hidden aria-label="地志"></aside><div class="faIndex" hidden></div></div>'+
      '<footer>'+tool('here','pin','此地','定位至当前位置')+tool('fit','舆图','全览','返回全览')+
      tool('edges','hill','州界','显示或隐藏州界')+tool('titles','背景','地名','显示或隐藏地名')+
      '<div class="faScale">'+tool('minus','minus','','缩小')+'<output aria-label="缩放比例"></output>'+tool('plus','plus','','放大')+
      '</div></footer>'
    const find=k=>dialog.querySelector(k)
    const control=k=>find('[data-ma="'+k+'"]')
    const stage=find('.faStage'),input=find('input'),results=find('#faResults'),index=find('.faIndex'),aside=find('.faLore')
    const wait=find('.faWait')
    const active=full={dialog}
    let map,home
    function close(){dialog.close()}
    function closeLore(){
      if(aside.hidden||!results.hidden)return
      aside.hidden=true
      stage.focus({preventScroll:true})
    }
    function clear(){
      results.hidden=true
      input.setAttribute('aria-expanded','false')
    }
    function choose(p){
      clear()
      input.value=''
      if(p&&!p.box)showLore(aside,p)
      else aside.hidden=true
      map.center(p,!!p&&!p.box)
      stage.focus({preventScroll:true})
    }
    function suggest(q){
      const choices=atlas.search(q).slice(0,30)
      results.innerHTML=choices.length?choices.map(p=>'<button type="button" data-to="'+p.id+'">'+
        esc(p.name)+'<small>'+esc(p.domain?[p.domain,p.type].filter(Boolean).join(' · '):'州域')+'</small></button>').join(''):
        '<p role="status">未找到此地，请换个地名。</p>'
      results.scrollTop=0
      results.hidden=false
      input.setAttribute('aria-expanded','true')
    }
    function jump(value){
      if(!value){choose(null);return}
      const match=atlas.byId.get(value)||atlas.search(value).find(p=>p.name===value)
      if(match)choose(match)
      else{input.value=value;input.focus();suggest(value)}
    }
    control('close').onclick=close
    dialog.onclose=()=>{
      map?.destroy()
      dialog.remove()
      full=null
      if(previous?.isConnected)previous.focus({preventScroll:true})
      else document.querySelector('[data-map-open]')?.focus({preventScroll:true})
    }
    dialog.onkeydown=e=>e.stopPropagation()
    input.disabled=true
    document.body.append(dialog)
    dialog.showModal()
    stage.focus({preventScroll:true})
    ready().then(()=>{
      if(!dialog.open)return
      home=here()
      active.jump=jump
      wait.hidden=true
      input.disabled=false
      control('here').disabled=!home
      control('edges').setAttribute('aria-pressed','false')
      control('titles').setAttribute('aria-pressed','true')
      index.innerHTML=atlas.regions.map(p=>'<button type="button" data-to="'+p.id+'">'+esc(p.name)+'</button>').join('')
      map=viewport(stage,home,false,choose,(factor,max)=>{
        control('plus').disabled=max
        control('minus').disabled=factor<=1.0001
        find('output').textContent=Math.round(factor*100)+'%'
        index.hidden=factor>1.0001||!aside.hidden
      },closeLore)
      dialog.onclick=e=>{
        const b=e.target.closest('button')
        if(!e.target.closest('.faSearch'))clear()
        if(b?.dataset.to)choose(atlas.byId.get(b.dataset.to))
        switch(b?.dataset.ma){
          case 'fit':choose(null);break
          case 'here':choose(home);break
          case 'less':closeLore();break
          case 'plus':map.zoom(1.5);break
          case 'minus':map.zoom(1/1.5);break
          case 'edges':b.setAttribute('aria-pressed',String(map.toggle('borders')));break
          case 'titles':b.setAttribute('aria-pressed',String(map.toggle('names')));break
        }
      }
      input.oninput=input.onfocus=input.onclick=()=>suggest(input.value)
      dialog.onfocusin=e=>{if(!e.target.closest('.faSearch'))clear()}
      dialog.onkeydown=e=>{
        e.stopPropagation()
        if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
        if(e.key==='Escape'){
          e.preventDefault()
          if(results.hidden)close()
          else{clear();stage.focus({preventScroll:true})}
          return
        }
        if(e.target.closest('.faSearch')){
          if(e.key==='Enter'&&e.target===input){e.preventDefault();results.querySelector('button')?.click()}
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            const list=[input,...results.querySelectorAll('button')]
            list[(list.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus()
          }
          return
        }
        if(e.key==='/'){e.preventDefault();input.focus();return}
        if(e.target.closest('.faLore'))return
        const arrows={ArrowLeft:[74,0],ArrowRight:[-74,0],ArrowUp:[0,74],ArrowDown:[0,-74]}
        if(arrows[e.key])map.zoom(1,[0,0],arrows[e.key])
        else if(['+','='].includes(e.key))map.zoom(1.5)
        else if(e.key==='-')map.zoom(1/1.5)
        else if(['0','Home'].includes(e.key))choose(null)
        else return
        e.preventDefault()
      }
      jump(target)
    }).catch(()=>{wait.textContent='图籍未能展开，请检查地图目录后重试。'})
  }
  return {page,mount,open,back:()=>small?.closeLore()}
})()
