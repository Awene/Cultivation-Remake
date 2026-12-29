const $=s=>document.querySelector(s),root=document.documentElement;
const hash=new URLSearchParams(location.hash.slice(1));
let index=Math.max(0,pages.findIndex(e=>e.id===hash.get('panel')));
let all=hash.get('view')==='all',narrow=hash.has('slim');
let night=hash.has('theme')?hash.get('theme')==='dark':matchMedia('(prefers-color-scheme:dark)').matches;
const compact=matchMedia('(max-width:840px)');
const htmlButton=(key,text)=>icon(key)+'<span>'+text+'</span>';
const number=n=>String(n).padStart(2,'0');
const views=[];
const choices=new Map();
const variant=hash.get('variant');
if(variant&&Object.hasOwn(pages[index].variants,variant))choices.set(index,variant);

function setTheme(){
  root.dataset.theme=night?'dark':'light';
  $('meta[name=theme-color]').content=night?'#1d2535':'#f9fafc';
  $('#theme').innerHTML=night?htmlButton('day','日间'):htmlButton('night','夜间');
  paintSky();
}
function save(){
  const args=new URLSearchParams({panel:pages[index].id,theme:root.dataset.theme});
  if(all)args.set('view','all');
  if(narrow)args.set('slim','1');
  if(choices.has(index))args.set('variant',choices.get(index));
  history.replaceState(null,'','#'+args);
  document.title=pages[index].title+' · 正文诸卷';
}
function selectExample(i){
  const entry=pages[i],node=views[i],choice=choices.get(i),panel=choice?entry.variants[choice]:entry.panel;
  node.querySelectorAll('[data-option]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.option===(choice||'')));
  node.querySelectorAll('.prose').forEach(el=>el.hidden=!!choice);
  const target=node.querySelector('.mount');
  target.innerHTML=display(entry,panel);
  bindSheet(target,entry,panel);
}
function prepare(){
  $('#toc small').textContent=pages.length+' 篇';
  $('#toc nav').innerHTML=book.map(group=>'<details><summary>'+icon(group.icon)+group.title+icon('down')+'</summary>'+
    group.pages.map(e=>'<button type="button" data-page="'+pages.indexOf(e)+'">'+e.title+'</button>').join('')+'</details>').join('');
  for(const btn of document.querySelectorAll('[data-page]'))btn.onclick=()=>{menu(false);go(+btn.dataset.page);if(compact.matches)$('#reading').focus({preventScroll:true})};
  pages.forEach((e,i)=>{
    const article=document.createElement('article');
    article.className='page';article.hidden=true;
    const options=Object.keys(e.variants);
    article.innerHTML='<div class="sectionHead"><h2>'+icon(e.icon)+e.section+'<i></i>'+e.title+'</h2>'+
      (options.length?'<div class="options" role="group" aria-label="试读情形">'+['',...options].map(v=>'<button type="button" data-option="'+v+'">'+(v||({break:'成功',check:'通过',study:'全本',sit:'修炼',pill:'修炼丹',transfer:'传功',reset:'散功',use:'物品',quest:'接取',practice:'师徒',copy:'抄录',material:'成功',endLife:'战亡'})[e.id])+'</button>').join('')+'</div>':'')+'</div>'+
      (e.before?'<p class="prose">'+esc(e.before)+'</p>':'')+'<div class="mount"></div>'+
      (e.after?'<p class="prose">'+esc(e.after)+'</p>':'');
    article.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>{
      if(b.dataset.option)choices.set(i,b.dataset.option);else choices.delete(i);
      selectExample(i);index=i;status();if(all)article.scrollIntoView({block:'start'});
    });
    views.push(article);
    $('#pages').append(article);
    selectExample(i);
  });
}
function status(){
  const old=$('[aria-current=page]'),active=$('[data-page="'+index+'"]');
  if(old!==active){
    old?.removeAttribute('aria-current');
    active.setAttribute('aria-current','page');
    if(!active.parentNode.open){
      if(old&&old.parentNode!==active.parentNode)old.parentNode.open=false;
      active.parentNode.open=true;
    }
    if(!compact.matches)active.scrollIntoView({block:'nearest',container:'nearest'});
  }
  $('#prev').innerHTML=icon('prev')+esc(pages[(index+pages.length-1)%pages.length].title);
  $('#next').innerHTML=esc(pages[(index+1)%pages.length].title)+icon('next');
  $('#counter').textContent=number(index+1)+' / '+pages.length;
  $('#status').textContent=pages[index].title+'　'+(choices.get(index)||'');
  save();
}
function go(i){
  index=(i+pages.length)%pages.length;
  root.classList.toggle('wide-list',all);
  root.classList.toggle('slim',narrow);
  $('#mode').setAttribute('aria-pressed',all);
  $('#mode').innerHTML=htmlButton(all?'book':'all',all?'逐张':'全览');
  $('#narrow').setAttribute('aria-pressed',narrow);
  $('#narrow').innerHTML=htmlButton('narrow',narrow?'宽屏':'窄屏');
  views.forEach((v,j)=>v.hidden=!all&&j!==index);
  status();
  if(all)views[index].scrollIntoView({block:'start'});else scrollTo(0,0);
}
function menu(open){
  root.classList.toggle('menu',open);
  $('#contents').setAttribute('aria-expanded',open);
  $('#contents').innerHTML=htmlButton(open?'close':'book',open?'收起':'目录');
  $('#reading').inert=open;
  if(open){
    const active=$('[aria-current=page]');
    active.parentNode.open=true;
    active.focus();
  }
}
$('#mode').onclick=()=>{menu(false);all=!all;go(index)};
$('#theme').onclick=()=>{night=!night;setTheme();save()};
$('#narrow').onclick=()=>{narrow=!narrow;go(index)};
$('#prev').onclick=()=>go(index-1);
$('#next').onclick=()=>go(index+1);
$('#contents').onclick=()=>menu(!root.classList.contains('menu'));
compact.addEventListener('change',()=>menu(false));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&root.classList.contains('menu')){menu(false);$('#contents').focus();return}
  if(e.target.closest('input,textarea,select')||e.altKey||e.ctrlKey||e.metaKey||root.classList.contains('menu'))return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(index+(e.key==='ArrowRight'?1:-1))}
});
let tracking;
function trackReading(){
  tracking?.disconnect();
  const top=Math.floor(innerHeight*.36);
  tracking=new IntersectionObserver(entries=>{
    if(!all)return;
    const hit=entries.find(e=>e.isIntersecting);
    if(!hit)return;
    const i=views.indexOf(hit.target);
    if(i>=0&&i!==index){index=i;status()}
  },{rootMargin:'-'+top+'px 0px -'+(innerHeight-top-2)+'px 0px'});
  views.forEach(v=>tracking.observe(v));
}
addEventListener('resize',trackReading);
$('.skip').onclick=e=>{e.preventDefault();menu(false);$('#reading').focus()};
prepare();setTheme();menu(false);go(index);trackReading();

