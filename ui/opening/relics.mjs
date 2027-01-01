import { grantRelic, officialRelics } from '../../lib/character/relics.mjs';
import { icon } from './icons.mjs';
import '../icons/relics.mjs';

export const relics=officialRelics;
// 图鉴按名显示专属画心，类型只供回退，不生成物品或装备。
const motifs={gu:'蛊虫',furnace:'器具',ring:'戒指',field:'神识'};

export function chosenRelic(s){
  if(s.relic==='')return null;
  const item=relics.find(x=>x.id===s.relic);
  if(!item)throw Error('请选择图录内的天地灵器，或不携带。');
  return item;
}
export const relicLabel=s=>chosenRelic(s)?.名称??'不携带';

export function applyRelic(s,save){
  const item=chosenRelic(s);
  if(item)return grantRelic(save,save.玩家名,item.id);
}

const relicIcon=item=>RemakeIcons.icon(item?{kind:'天地灵宝',name:item.名称,type:motifs[item.id]}:
  {kind:'开局选项',name:'不携带'});

export function renderRelics(s){
  const selected=chosenRelic(s);
  const option=item=>{
    const active=item===selected;
    return '<button type="button" class="relicChoice" data-a="relic" data-v="'+(item?.id??'')+'" aria-pressed="'+active+'">'+
      '<i aria-hidden="true">'+relicIcon(item)+'</i><span><b>'+(item?.名称??'不携带')+'</b>'+
      (item?'<em>'+item.idea+'</em>':'')+'<small>'+(item?.intro??'只携所学与行囊，凭自身入道。')+'</small></span>'+
      '<i class="relicTick" aria-hidden="true">'+(active?icon('check'):'')+'</i></button>';
  };
  return '<section class="relicPage" aria-label="选择天地灵器"><p>可选一件与你相伴，不耗开局点数。</p>'+
    [null,...relics].map(option).join('')+
    '<p class="relicNote">灵宝与你相连，不可穿脱、丢弃或关闭。</p></section>';
}

// 竖幅同时用于查看原画。魔戒保留湿石、竹叶与落梅，窄屏直接裁取原图。
export const relicArt=s=>'relic-'+(chosenRelic(s)?.id??'none');

export function renderRelicScene(s,node,art,brand){
  const key=relicArt(s),name=relicLabel(s),portrait=art(key);
  const wide=key==='relic-ring'?null:art(key+'-wide');
  const book=node.closest('#book');
  const zoom=book.querySelector('#relicZoom');
  zoom.disabled=false;
  zoom.innerHTML=icon('search')+'<span>原画</span>';
  zoom.setAttribute('aria-label','查看'+name+'原画');
  node.className='imagezone landscape relicScene';
  node.dataset.image=key;
  // 打包、离线导出和源码各有独立的资源解析方式。样式表中的相对 URL 需以当前文档为基准。
  const wash=src=>book.style.setProperty('--scene-source','url("'+new URL(src,document.baseURI).href+'")');
  wash(portrait);
  node.innerHTML='<div class="relicPicture"><div class="relicMist"></div><picture class="relicLeaf">'+
    (wide?'<source media="(max-width:760px)" width="1672" height="941">':'')+
    '<img width="1122" height="1402" alt=""></picture></div>'+brand+
    '<div class="identity caption"><strong>'+name+'</strong><span>'+(chosenRelic(s)?.idea??'万物有灵，静候有缘人')+'</span></div>'+
    '<button type="button" data-a="relicZoom" class="relicEnlarge" aria-haspopup="dialog" aria-label="查看'+name+'原画"></button>';
  const img=node.querySelector('.relicLeaf img');
  function fallback(){
    if(!node.contains(img))return;
    // 未安装分包时 media 可能是 1 × 1 占位图。选项与开局仍能正常使用。
    wash(art('cloud'));
    node.querySelector('.relicPicture').innerHTML='<div class="relicFallback">'+relicIcon(chosenRelic(s))+'</div>';
    node.querySelector('.relicEnlarge').hidden=zoom.disabled=true;
  }
  img.onerror=fallback;
  img.onload=()=>{if(img.naturalWidth<=1)fallback()};
  if(wide)node.querySelector('source').srcset=wide;
  img.src=portrait;
}

export function viewRelic(s,art){
  const viewer=document.getElementById('relicViewer');
  const img=viewer.querySelector('img');
  img.src=art(relicArt(s));
  img.alt=relicLabel(s)+'原画';
  viewer.querySelector('button').innerHTML=icon('close');
  viewer.onclick=()=>viewer.close();
  // 内框里的模态层不会遮住宿主的退出开局按钮，查看原画时只保留原画自己的关闭入口。
  const frame=window.frameElement;
  viewer.onclose=()=>frame?.removeAttribute('data-relic-viewer');
  viewer.showModal();
  if(frame?.remakeOpening)frame.setAttribute('data-relic-viewer','');
}

export function bindRelicKeys(fields){
  fields.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!e.target.matches('.relicChoice'))return;
    const options=[...fields.querySelectorAll('.relicChoice')],i=options.indexOf(e.target);
    const next={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:options.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    const button=options[(next+options.length)%options.length];
    button.focus();
    button.click();
  });
}
