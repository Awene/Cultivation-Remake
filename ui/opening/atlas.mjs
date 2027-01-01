import { gateIcon, mountGates } from './gates.mjs';

// 只读正式图籍中 window.图名 = {...} 的数据，不执行阅图器脚本。
export function atlasIndexFiles(html) {
  return [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)]
    .map(m => m[1]).filter(path => /(?:\/图籍|^合卷\/旧索引\/[^/]+|^州界\/图层|^地志\/介绍)\.js$/.test(path));
}

// 分域第一层是按州名题字顺序从 1 编号的州域，0 为空白。逐行只保留区间右端和州号。
export function atlasHitRows(grid, [,,w,h]) {
  if (grid.length!==2*w*h) throw Error('凡界州界与卷底尺寸不符');
  return Array.from({length:h},(_,y)=>{
    const row=[], start=y*w;
    for(let i=1;i<=w;i++){
      if(i===w||grid[start+i]!==grid[start+i-1]) row.push(i,grid[start+i-1]);
    }
    return row;
  });
}

export function stateAt(rows, u, v) {
  const row=rows?.[Math.floor(v)];
  if(!row||u<0)return 0;
  for(let i=0;i<row.length;i+=2) if(u<row[i])return row[i+1];
  return 0;
}

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));

// 全图和州域各自完整入框。选点、翻页手势和滚轮都不改变取景。
export function atlasView([left,top,w,h], box, W, H) {
  const cx=left+w/2, cy=top+h/2;
  if(!box)return {x:cx,y:cy,scale:Math.min(W/w,H/h)};
  const [a,b,c,d]=box;
  const scale=Math.min((W-2*Math.min(26,W*.07))/(c-a),(H-2*Math.min(32,H*.11))/(d-b));
  const rx=Math.max(0,(w-W/scale)/2), ry=Math.max(0,(h-H/scale)/2);
  return {x:clamp((a+c)/2,cx-rx,cx+rx),y:clamp((b+d)/2,cy-ry,cy+ry),scale};
}

export function mountAtlas(container, {towns, selected, onPick, resources, art, mode='sects', onMode}) {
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
  root.innerHTML = '<header><strong>凡界舆图</strong><span><i class="fj-modes" role="group" aria-label="全图显示方式">'+
    '<button type="button" data-mode="sects">'+gateIcon+'宗门</button>'+
    '<button type="button" data-mode="states">'+svg('M2 19l7-14 5 9 3-6 5 11H2zm5-10 2 2 2-2')+'州域</button></i>'+
    '<button class="fj-locations" data-a="stateTowns" aria-haspopup="dialog"><b></b>'+svg('M5 9l7 7 7-7')+'</button></span>'+
    '<button class="fj-expand" aria-expanded="false">'+
    svg('M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6')+'<b>展开</b></button><a target="_blank" rel="noopener">完整地图'+
    svg('M13 5h6v6M19 5l-8 8M9 5H5v14h14v-4')+'</a></header>'+
    '<div class="fj-stage" tabindex="0" role="group" aria-label="点选州域查看出生地，左右滑动翻页">'+
      '<div class="fj-sheet"><img alt="凡界十七州" draggable="false"><svg preserveAspectRatio="none" aria-hidden="true"></svg></div>'+
      '<div class="fj-marks"></div><div class="fj-needle" aria-hidden="true"></div></div>'+
    '<footer><button class="fj-target">'+svg('M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0a8 8 0 1 1 16 0M14 12a2 2 0 1 1-4 0a2 2 0 1 1 4 0')+'<span></span></button>'+
      '<div><span class="fj-hint">左右滑动翻页</span><button class="fj-return" hidden>'+svg('M20 12H4m7-7-7 7 7 7')+'返回全图</button></div>'+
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
  const listen = (el,name,fn) => el.addEventListener(name,fn,{signal:abort.signal});
  const back=find('.fj-return'), hint=find('.fj-hint'), locations=find('.fj-locations');
  let W,H,current,activeState=null;
  const modes=[...root.querySelectorAll('[data-mode]')];
  const gates=mountGates(stage,{sites:local.filter(p=>p.type==='宗门'),gazetteer:resources.gazetteer,art,listen,
    pick(p,keyboard){
      select(p.id);
      onPick(p.id);
      if(keyboard)p.el.focus({preventScroll:true});
    }
  });
  for(const button of modes)listen(button,'click',()=>{
    if(mode===button.dataset.mode)return;
    mode=button.dataset.mode;
    onMode?.(mode,false);
    paint();
  });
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
      listen(b,'click',e=>{
        focusState(p);
        if(!e.detail)locations.focus({preventScroll:true});
      });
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
  function paint(animate=false) {
    if (!W||!H) return;
    const {x,y,scale}=atlasView(resources.bounds,activeState?.box,W,H);
    const dx=W/2-(x-left)*scale, dy=H/2-(y-top)*scale;
    const before=animate?getComputedStyle(sheet).transform:null;
    sheet.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+scale+')';
    const detail=!!activeState;
    root.classList.toggle('fj-close',detail);
    back.hidden=!detail;
    hint.hidden=detail;
    const showGates=!detail&&mode==='sects';
    for(const button of modes)button.setAttribute('aria-pressed',String(mode===button.dataset.mode));
    stage.setAttribute('aria-label',detail?activeState.name+' · 选择出生地':showGates?'选择宗门并放大所在州':'点选州域查看出生地');
    root.classList.toggle('fj-schools',showGates);
    marks.hidden=showGates;
    gates.paint(showGates,current,{x,y,scale,W,H,width:w*scale});
    needle.hidden=detail||showGates||!current;
    if(current) needle.style.transform='translate3d('+(W/2+(current.x-x)*scale)+'px,'+(H/2+(current.y-y)*scale)+'px,0)';
    for(const el of [sheet,marks,needle,gates.group]) for(const a of el.getAnimations())a.cancel();
    if(animate&&root.closest('[data-motion]')?.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      sheet.animate([{transform:before},{transform:sheet.style.transform}],{duration:300,easing:'cubic-bezier(.2,.7,.25,1)'});
      for(const el of showGates?[gates.group]:[marks,needle])el.animate([{opacity:0},{opacity:1}],{duration:140,delay:180,fill:'backwards'});
    }
    if(showGates)return;
    const used=[];
    if (detail) {
      // 先排已选，再排宗门、城市及港口。地名避让不挪动实际落点。
      const visible=[];
      for (const p of local) {
        const u=W/2+(p.x-x)*scale, v=H/2+(p.y-y)*scale;
        const outside=p.domain!==activeState.name;
        if (outside!==p.el.hidden) p.el.hidden=outside;
        if (!outside) visible.push({p,u,v});
      }
      const rank=p=>p===current?4:p.type==='宗门'?3:p.type==='城市'?2:p.type==='港口'?1:0;
      visible.sort((a,b)=>rank(b.p)-rank(a.p));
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
      // 横屏手机的图幅受高度限制，题字跟随实际卷宽，避免遮住邻州。
      const width=w*scale, letter=clamp(width*.089,32,74);
      marks.style.setProperty('--letter',letter+'px');
      const rw=letter*.8+1, rh=letter*.46+13;
      const minY=letter*.27+1, maxY=H-letter*.19-18;
      for(const p of regions) {
        let u=W/2+(p.x-x)*scale, v=H/2+(p.y-y)*scale;
        if(width<620) {
          // 保持题字居中分布，留出数印的位置。
          u=W/2+(u-W/2)*1.18;
          v=H/2+(v-H/2)*1.11;
        }
        v=clamp(v,minY,maxY);
        for (let k=0;k<10;k++) {
          const conflict=used.find(([a,b])=>Math.abs(a-u)<rw&&Math.abs(b-v)<rh);
          if (!conflict) break;
          const [a,b]=conflict;
          const nextY=b+(v<b?-rh:rh);
          if (nextY<minY||nextY>maxY||rw-Math.abs(a-u)<rh-Math.abs(b-v)) u=a+(u<a?-rw:rw);
          else v=nextY;
        }
        used.push([u,v]);
        p.el.style.transform='translate3d('+u+'px,'+v+'px,0) translate(-50%,-50%)';
      }
    }
  }
  function focusState(state) {
    const changed=activeState!==state;
    activeState=state;
    if(changed)onMode?.(mode,!!state);
    if(state){
      locations.dataset.v=state.name;
      locations.querySelector('b').textContent=state.name+' · '+state.count+' 处';
      locations.setAttribute('aria-label','查看'+state.name+'全部 '+state.count+' 处出生地');
    }
    paint(changed);
  }
  function select(id,focus=true) {
    current?.el.removeAttribute('aria-pressed');
    current=byId.get(id);
    current?.el.setAttribute('aria-pressed','true');
    for (const p of regions) p.el.classList.toggle('fj-chosen',p.name===current?.domain);
    find('.fj-target span').textContent=current?current.name:'未选出生地';
    find('.fj-target').disabled=!current;
    find('.fj-target').title=current?'定位至'+current.domain+' · '+current.name:'';
    if(!viewer)find('a').style.display='none';
    else find('a').href=viewer+(current?'#'+encodeURIComponent(current.id):'');
    if(focus&&current)focusState(regions.find(p=>p.name===current.domain));
    else paint();
  }
  function reset(){
    const previous=activeState;
    if(!previous)return;
    const refocus=root.contains(document.activeElement);
    focusState(null);
    if(refocus){
      if(mode==='states')previous.el.focus({preventScroll:true});
      else if(current?.type==='宗门')gates.focus(current);
      else modes[0].focus({preventScroll:true});
    }
  }
  function resize() {
    W=stage.clientWidth;
    H=stage.clientHeight;
    paint();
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
    if(e.defaultPrevented||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
    if(e.key==='Escape'&&gates.dismiss()){
      e.preventDefault();
    }else if(activeState&&(e.key==='Escape'||(e.key==='Home'&&root.contains(e.target)))){
      e.preventDefault();
      reset();
    }else if(e.key==='Escape'&&zone.classList.contains('fj-wide')){
      expand(false);
      wide.focus({preventScroll:true});
    }
  });
  listen(find('.fj-target'),'click',()=>select(current?.id));
  listen(back,'click',reset);
  // 只处理单击。题字和数字由各自按钮响应，横拖统一交给翻页器。
  listen(stage,'click',e=>{
    if(mode!=='states'||activeState||e.target!==stage)return;
    // 已选地的实画坐标可能略跨州界，点朱记始终回到其所属州。
    const pin=needle.getBoundingClientRect();
    if(current&&Math.hypot(e.clientX-pin.left-pin.width/2,e.clientY-pin.top-pin.height/2)<10){
      select(current.id);
      return;
    }
    const r=sheet.getBoundingClientRect();
    const id=stateAt(resources.rows,(e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height);
    if(regions[id-1])focusState(regions[id-1]);
  });
  const observer=new ResizeObserver(resize);
  container.replaceChildren(root);
  observer.observe(stage);
  resize();
  select(selected,false);
  return {select,destroy(){gates.hide();expand(false);abort.abort();observer.disconnect();root.remove()}};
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
  async function request(path) {
    const response = await fetch(url(path));
    if (!response.ok) throw Error('无法读取凡界图籍 ' + path);
    return response;
  }
  const read=async path=>(await request(path)).text();
  const files = atlasIndexFiles(await read('凡界舆图.html'));
  const atlas=parseAtlasData(await Promise.all(files.map(read)));
  try {
    let grid=new Uint8Array(await (await request('州界/分域.gz')).arrayBuffer());
    // 有些静态服务已按 Content-Encoding 解压。
    if(grid[0]===31&&grid[1]===139){
      const stream=new Blob([grid]).stream().pipeThrough(new DecompressionStream('gzip'));
      grid=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    atlas.rows=atlasHitRows(grid,atlas.bounds);
  } catch(error) {
    console.warn('州域未加载，仍可点州名选择出生地',error);
  }
  return {...atlas,image:url('合卷/卷底.webp'),viewer:url('凡界舆图.html'),titles:url('州界/舒体.webp')};
}
