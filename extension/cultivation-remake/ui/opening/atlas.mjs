// 只读正式图籍中 window.图名 = {...} 的数据，不执行阅图器脚本。
export function atlasIndexFiles(html) {
  return [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)]
    .map(m => m[1]).filter(path => /(?:\/图籍|^合卷\/旧索引\/[^/]+|^州界\/图层|^地志\/介绍)\.js$/.test(path));
}

// 地图与点选共享同一套世界坐标。静态画面不运行绘制循环。
export function mountAtlas(container, {towns, selected, onPick, resources}) {
  const {image, titles, viewer, bounds:[left,top,w,h], lines, points} = resources;
  const local = towns.filter(p => points[p.id]).map(p => {
    const [x,y] = points[p.id];
    return {...p, x, y};
  });
  const regions = resources.states.map(s => ({
    ...s, count:local.filter(p => p.domain === s.name).length
  }));
  const byId = new Map(local.map(p => [p.id, p]));
  const root = document.createElement('section');
  root.className = 'fj-atlas';
  root.setAttribute('aria-label','凡界舆图');
  const svg = path => '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  root.innerHTML = '<header><strong>凡界舆图</strong><span></span><button class="fj-expand" aria-expanded="false">'+
    svg('M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6')+'<b>展开</b></button><a target="_blank" rel="noopener">完整地图'+
    svg('M13 5h6v6M19 5l-8 8M9 5H5v14h14v-4')+'</a></header>'+
    '<div class="fj-stage" tabindex="0" role="group" aria-label="选择州名查看城镇和宗门，滚轮缩放，拖动或方向键移动">'+
      '<div class="fj-sheet"><img alt="凡界十七州" draggable="false"><svg preserveAspectRatio="none" aria-hidden="true"></svg></div>'+
      '<div class="fj-marks"></div><div class="fj-needle" aria-hidden="true"></div></div>'+
    '<footer><button class="fj-target">'+svg('M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0a8 8 0 1 1 16 0M14 12a2 2 0 1 1-4 0a2 2 0 1 1 4 0')+'<span></span></button>'+
      '<div><button class="fj-return" aria-label="回全图">'+svg('M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6')+'全图</button>'+
      '<button class="fj-minus" aria-label="缩小">'+svg('M5 12h14')+'</button><button class="fj-plus" aria-label="放大">'+svg('M5 12h14M12 5v14')+'</button></div>'+
    '</footer>';
  const find = selector => root.querySelector(selector);
  const stage = find('.fj-stage'), sheet = find('.fj-sheet'), marks = find('.fj-marks');
  const needle = find('.fj-needle'), edges = find('.fj-sheet svg');
  sheet.style.width=w+'px';
  sheet.style.height=h+'px';
  edges.setAttribute('viewBox','0 0 '+w+' '+h);
  for (const d of lines || []) {
    const path = document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',d);
    path.setAttribute('vector-effect','non-scaling-stroke');
    edges.append(path);
  }
  find('img').src = image;
  const abort = new AbortController();
  const listen = (el,name,fn,options={}) => el.addEventListener(name,fn,{...options,signal:abort.signal});
  const clamp = (v,a,b) => Math.max(a,Math.min(v,b));
  let W,H,fit,scale,x,y,frame,mode,lastState,current;
  const cx=left+w/2, cy=top+h/2;
  const minDetail=1.78;
  const maxZoom=() => Math.max(fit*5,4);
  function addMark(p, i, state) {
    const b=document.createElement('button');
    b.className=state?'fj-state':'fj-town';
    b.type='button';
    const title=state?p.name+' · '+p.count+' 处可选':p.name+' · '+p.domain+' · '+p.type;
    b.setAttribute('aria-label',title);
    b.title=title;
    const name=document.createElement('span');
    name.textContent=p.name;
    b.append(name);
    if (state) {
      const count=document.createElement('sup');
      count.textContent=p.count;
      b.append(count);
      listen(b,'click',()=>focusState(p));
    } else {
      listen(b,'click',()=>{
        select(p.id);
        onPick(p.id);
      });
    }
    p.el=b;
    p.order=i;
    marks.append(b);
  }
  regions.forEach((p,i)=>addMark(p,i,true));
  local.forEach((p,i)=>addMark(p,i,false));
  if (titles) {
    const script=new Image();
    script.onload=()=>{
      if (abort.signal.aborted) return;
      marks.style.setProperty('--fj-brush','url("'+titles+'")');
      for (const p of regions) {
        const span=p.el.firstChild;
        span.style.backgroundPosition=(p.order%4*100/3)+'% '+(Math.floor(p.order/4)*25)+'%';
      }
      marks.classList.add('fj-brush');
    };
    script.src=titles;
  }
  // 仅移动标点。州名在窄幅上向外微调，近景地名冲突时只保留圆点。
  function paint() {
    const dx=W/2-(x-left)*scale, dy=H/2-(y-top)*scale;
    sheet.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+scale+')';
    const detail=scale/fit>=minDetail;
    if (mode!==detail) {
      root.classList.toggle('fj-close',detail);
      mode=detail;
    }
    const pinX=W/2+(current?.x-x)*scale, pinY=H/2+(current?.y-y)*scale;
    needle.hidden=detail||!current;
    needle.style.transform='translate3d('+pinX+'px,'+pinY+'px,0)';
    const msg=detail?(lastState?lastState.name+' · '+lastState.count+' 处':'点选出生地'):'点州名看出生地';
    if(find('header span').textContent!==msg) find('header span').textContent=msg;
    const used=[];
    if (detail) {
      // 先排已选，其次为本州、宗门、城市及港口。层级变更不挪动实际落点。
      const visible=[];
      for (const p of townOrder) {
        const u=W/2+(p.x-x)*scale, v=H/2+(p.y-y)*scale;
        const outside=u<0||u>W||v<0||v>H||Boolean(lastState&&p.domain!==lastState.name);
        if (outside!==p.el.hidden) p.el.hidden=outside;
        if (!outside) visible.push({p,u,v});
      }
      for (const {p,u,v} of visible) {
        const half=p.name.length*7.5+8;
        const tx=clamp(u,half+2,W-half-2);
        const room=sy=>sy>13&&sy<H-13&&
          !used.some(([a,b,r])=>Math.abs(a-tx)<r+half&&Math.abs(b-sy)<28)&&
          !visible.some(dot=>Math.abs(dot.u-tx)<half+5&&Math.abs(dot.v-sy)<18);
        const sy=room(v-24)?v-24:room(v+24)?v+24:v+(v<39?24:-24);
        const show=p===current||room(sy);
        if (show) used.push([tx,sy,half]);
        const label=p.el.firstChild;
        label.hidden=!show;
        p.el.style.transform='translate3d('+u+'px,'+v+'px,0)';
        label.style.transform='translate(calc(-50% + '+(tx-u)+'px),calc(-50% + '+(sy-v)+'px))';
      }
    } else {
      const rw=clamp(W*.071,28,60), rh=clamp(W*.089,36,74)*.46;
      for(const p of regions) {
        let u=W/2+(p.x-x)*scale, v=H/2+(p.y-y)*scale;
        if(W<620) {
          // 保持题字居中分布，留出数印的位置。
          u=W/2+(u-W/2)*(1+.18*fit/scale);
          v=H/2+(v-H/2)*(1+.11*fit/scale);
        }
        for (let k=0;k<10;k++) {
          const conflict=used.find(([a,b])=>Math.abs(a-u)<rw+1&&Math.abs(b-v)<rh+13);
          if (!conflict) break;
          const [a,b]=conflict;
          if (rw+1-Math.abs(a-u)<rh+13-Math.abs(b-v)) u=a+(u<a?-1:1)*(rw+1);
          else v=b+(v<b?-1:1)*(rh+13);
        }
        used.push([u,v]);
        p.el.style.transform='translate3d('+u+'px,'+v+'px,0) translate(-50%,-50%)';
      }
    }
  }
  let townOrder=[];
  function sortTowns() {
    const rank=p=>p===current?10:(p.domain===lastState?.name?4:0)+(p.type==='宗门'?3:p.type==='城市'?2:p.type==='港口'?1:0);
    townOrder=local.slice().sort((a,b)=>rank(b)-rank(a));
  }
  function constrain() {
    const rx=Math.max(0,(w-W/scale)/2), ry=Math.max(0,(h-H/scale)/2);
    x=clamp(x,cx-rx,cx+rx);
    y=clamp(y,cy-ry,cy+ry);
  }
  function move(a,b,z,animated=false) {
    cancelAnimationFrame(frame);
    const oldX=x,oldY=y,oldZ=scale,start=performance.now();
    z=clamp(z,fit,maxZoom());
    const animate=animated&&root.closest('[data-motion]')?.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
    function draw(now) {
      const t=animate?1-(1-clamp((now-start)/400,0,1))**3:1;
      x=oldX+(a-oldX)*t;
      y=oldY+(b-oldY)*t;
      scale=oldZ+(z-oldZ)*t;
      constrain();
      paint();
      if (t<1) frame=requestAnimationFrame(draw);
    }
    draw(start);
  }
  function zoom(k,u=W/2,v=H/2) {
    const next=clamp(scale*k,fit,maxZoom());
    if (next/fit<minDetail) lastState=null;
    move(x+(u-W/2)*(1/scale-1/next), y+(v-H/2)*(1/scale-1/next), next);
  }
  function focusState(p) {
    lastState=p;
    sortTowns();
    const [a,b,c,d]=p.box;
    move((a+c)/2,(b+d)/2,Math.max(fit*1.9,Math.min((W-64)/(c-a),(H-74)/(d-b))),true);
  }
  function select(id,focus=true) {
    current?.el.removeAttribute('aria-pressed');
    current=byId.get(id);
    current?.el.setAttribute('aria-pressed','true');
    for (const p of regions) p.el.classList.toggle('fj-chosen',p.name===current?.domain);
    find('.fj-target span').textContent=current?current.name:'未选出生地';
    find('.fj-target').disabled=!current;
    find('.fj-target').title=current?'定位至'+current.domain+' · '+current.name:'';
    find('a').href=viewer+(current?'#'+encodeURIComponent(current.id):'');
    if (focus&&current&&fit) {
      lastState=regions.find(p=>p.name===current.domain);
      sortTowns();
      move(current.x,current.y,Math.max(scale,fit*2.5,Math.min(2,W/220)),true);
    } else {
      sortTowns();
      paint();
    }
  }
  function reset() {lastState=null;move(cx,cy,fit,true)}
  function resize() {
    W=stage.clientWidth;
    H=stage.clientHeight;
    if (!W||!H) return;
    const z=(scale/fit)||1;
    fit=Math.min(W/w,H/h);
    x??=cx;
    y??=cy;
    scale=z*fit;
    move(x,y,scale);
  }
  const wide=find('.fj-expand'), zone=container.parentElement, workspace=zone.parentElement.querySelector('.settings');
  function expand(value){
    zone.classList.toggle('fj-wide',value);
    if(workspace)workspace.inert=value;
    wide.setAttribute('aria-expanded',String(value));
    wide.querySelector('b').textContent=value?'收起':'展开';
  }
  listen(wide,'click',()=>expand(!zone.classList.contains('fj-wide')));
  listen(document,'keydown',e=>{
    if(e.key==='Escape'&&zone.classList.contains('fj-wide')){
      expand(false);
      wide.focus({preventScroll:true});
    }
  });
  listen(find('.fj-target'),'click',()=>select(current?.id));
  listen(find('.fj-minus'),'click',()=>zoom(1/1.5));
  listen(find('.fj-plus'),'click',()=>zoom(1.5));
  listen(find('.fj-return'),'click',reset);
  listen(stage,'keydown',e=>{
    const actions={ArrowLeft:()=>move(x-40/scale,y,scale),ArrowRight:()=>move(x+40/scale,y,scale),
      ArrowUp:()=>move(x,y-40/scale,scale),ArrowDown:()=>move(x,y+40/scale,scale),
      Home:reset,'+':()=>zoom(1.5),'=':()=>zoom(1.5),'-':()=>zoom(1/1.5)};
    if (Object.hasOwn(actions,e.key)) {
      if (e.key.startsWith('Arrow')) lastState=null;
      e.preventDefault();
      actions[e.key]();
    }
  });
  const localXY=e=>{
    const rect=stage.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  };
  listen(stage,'wheel',e=>{
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode?18:1);
    zoom(Math.exp(-clamp(delta*.0025,-.48,.48)),...localXY(e));
  },{passive:false});
  const touches=new Map();
  function gesture() {
    let [[a,b],[c,d]=[a,b]]=touches.values();
    return [(a+c)/2,(b+d)/2,Math.hypot(a-c,b-d)||1];
  }
  let moved=false,anchor;
  listen(stage,'pointerdown',e=>{
    if (e.button!==0) return;
    cancelAnimationFrame(frame);
    if (!touches.size) {moved=false;anchor=localXY(e)}
    touches.set(e.pointerId,localXY(e));
    e.target.setPointerCapture(e.pointerId);
    stage.classList.add('fj-drag');
  });
  listen(stage,'pointermove',e=>{
    if (!touches.has(e.pointerId)) return;
    const [a,b,d]=gesture(),pt=localXY(e);
    if (!moved&&touches.size===1&&Math.hypot(pt[0]-anchor[0],pt[1]-anchor[1])<5) return;
    moved=true;
    touches.set(e.pointerId,pt);
    const [u,v,r]=gesture(),next=clamp(scale*r/d,fit,maxZoom());
    lastState=null;
    move(x+(a-W/2)/scale-(u-W/2)/next,y+(b-H/2)/scale-(v-H/2)/next,next);
  });
  const end=e=>{
    touches.delete(e.pointerId);
    if (!touches.size) stage.classList.remove('fj-drag');
  };
  for (const type of ['pointerup','pointercancel','lostpointercapture']) listen(stage,type,end);
  listen(stage,'click',e=>{if(moved&&e.detail) e.stopPropagation()},{capture:true});
  const observer=new ResizeObserver(resize);
  container.replaceChildren(root);
  observer.observe(stage);
  resize();
  select(selected,false);
  return {select,destroy(){expand(false);abort.abort();observer.disconnect();cancelAnimationFrame(frame);root.remove()}};
}


export function parseAtlasData(files) {
  const items = [], points = {}, gazetteer = {};
  let lore, plate;
  for (const text of files) {
    const book = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    if (book.nodes) lore = book;
    if (book.places) plate = book;
    // 依阅图顺序保留索引空槽，剔除西陆旧地名。connections 只有道路，无需载入。
    for (const i of book.reset || []) items[i] = null;
    for (const item of book.items || []) items[item.i] = item;
  }
  // 图籍的 x/y 为实画中心，不能拿交通图的 coord 或线路端点代替。
  for (const o of items) {
    if (o?.kind !== 'point') continue;
    const id = lore.nodes[o.id]?.id;
    if (id) points[id] = [o.x, o.y];
  }
  // 对齐地志/合卷.js 的增补地点。
  for (const node of Object.values(lore.nodes)) {
    if (!points[node.id] && node.coord) points[node.id] = node.coord;
    if (node.text) gazetteer[node.id] = node.text;
  }
  const {l, t, w, h, places, lines} = plate;
  const states = places.map(([name, x, y]) =>
    ({name, x, y, box: lore.domains.find(d => d.name === name).box}));
  return {bounds:[l,t,w,h], points, states, lines, gazetteer};
}

export async function loadAtlasData() {
  const url = path => new URL('../../../../map/' + path, import.meta.url).href;
  async function read(path) {
    const response = await fetch(url(path));
    if (!response.ok) throw Error('无法读取凡界图籍 ' + path);
    return response.text();
  }
  const files = atlasIndexFiles(await read('凡界舆图.html'));
  return {
    ...parseAtlasData(await Promise.all(files.map(read))),
    image: url('合卷/卷底.webp'), viewer: url('凡界舆图.html'), titles: url('州界/舒体.webp')
  };
}
