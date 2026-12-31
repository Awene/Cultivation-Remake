import { grantRelic, officialRelics } from '../../lib/character/relics.mjs';
import { icon } from './icons.mjs';
import '../item-icons.mjs';

export const relics=officialRelics;
// 仅借用共享图鉴的纹样，不给主角生成物品或装备。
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

export function renderRelics(s){
  const selected=chosenRelic(s);
  const option=item=>{
    const active=item===selected;
    return '<button type="button" class="relicChoice" data-a="relic" data-v="'+(item?.id??'')+'" aria-pressed="'+active+'">'+
      '<i aria-hidden="true">'+(item?RemakeIcons.icon({kind:'天地灵宝',name:item.名称,type:motifs[item.id]}):icon('飞羽'))+'</i><span><b>'+(item?.名称??'不携带')+'</b>'+
      (item?'<em>'+item.idea+'</em>':'')+'<small>'+(item?.intro??'只携所学与行囊，凭自身入道。')+'</small></span>'+
      '<i class="relicTick" aria-hidden="true">'+(active?icon('check'):'')+'</i></button>';
  };
  return '<section class="relicPage" aria-label="选择天地灵器"><p>可选一件与你相伴，不耗开局点数。</p>'+
    [null,...relics].map(option).join('')+
    '<p class="relicNote">灵宝与你相连，不可穿脱、丢弃或关闭。</p></section>';
}

// 云山前的器物图以同一圈金线刻度作衬，换器时只替换中心纹样。
const repeat=(count,draw)=>Array.from({length:count},(_,i)=>
  '<g transform="rotate('+i*360/count+')">'+draw(i)+'</g>').join('');
export function relicArt(s){
  const kind=chosenRelic(s)?.id??'none';
  const colors={
    none:['#f1f7e9','#88c5ae','#295b66'],
    gu:['#ffe2aa','#b74940','#431730'],furnace:['#8ae0cb','#386f6d','#1f3341'],
    ring:['#ffdc91','#933322','#311e2a'],field:['#fff8ca','#97ced4','#486595']
  }[kind];
  const band='<circle r="122" fill="none" stroke="url(#metal)" stroke-width="4"/>'+
    '<circle r="112" fill="none" stroke="#ffdc94" stroke-width="1.5"/>'+
    repeat(16,()=>'<path d="M0 -113Q8 -96 20 -98Q10 -91 0 -99Q-10 -91 -20 -98Q-8 -96 0 -113Z" fill="url(#metal)"/>');
  const none='<g fill="url(#stone)" stroke="url(#metal)" stroke-width="4" stroke-linejoin="round">'+
    '<path d="M-73 71Q-98 -69 105 -116L89 -49L42 -30L81 -34Q67 3 42 23L-1 29L31 35Q0 62 -73 71Z"/>'+
    '<path d="M-112 119Q-50 45 55 -57M-45 42L-56 -6M-20 17L-19 -48M8 -11L44 -13" fill="none" stroke-linecap="round"/></g>';
  // 左幅器物画沿用卷中金线与石色。右幅的纹样统一走 RemakeIcons。
  const gu=[1,-1].map(sign=>'<g transform="scale('+sign+' 1)" fill="url(#stone)" stroke="url(#metal)" stroke-width="3">'+
    '<path d="M-6 -10Q-48 -102 -139 -75Q-125 -20 -18 8Q-99 19 -87 67Q-44 73 -6 10Z"/>'+
    '<path d="M-20 -8L-117 -62M-62 -30L-81 -68M-64 -30L-97 -29M-24 18L-71 55" opacity=".8"/></g>').join('')+
    '<path d="M-49 -111Q-16 -101 -6 -64M49 -111Q16 -101 6 -64" fill="none" stroke="url(#metal)" stroke-width="4"/>'+
    '<path d="M0 -65C-50 -32 -26 58 0 114C26 58 50 -32 0 -65Z" stroke="url(#metal)" stroke-width="5" fill="url(#stone)"/>'+
    '<path d="M0 -23L11 0L0 42L-11 0Z" fill="url(#metal)"/><circle cy="-55" r="12" fill="url(#metal)"/>';
  const furnace='<g stroke="url(#metal)" stroke-width="5" fill="url(#stone)">'+
    '<path d="M-68 46L-80 104H-60L-37 64M68 46L80 104H60L37 64"/>'+
    '<path d="M-85 -43C-183 -101 -137 16 -87 5M85 -43C183 -101 137 16 87 5" stroke-width="12" fill="none"/>'+
    '<path d="M-82 -47C-157 117 157 117 82 -47Z"/><path d="M-95 -49Q-88 -99 -11 -100L0 -115L11 -100Q88 -99 95 -49Z"/>'+
    '<path d="M-93 -37H93M-75 -71H75M-55 63H55"/><circle cy="12" r="31"/></g>'+
    '<path fill="url(#metal)" d="M0 -18A30 30 0 0 0 0 42A15 15 0 0 0 0 12A15 15 0 0 1 0 -18"/>'+
    '<circle cy="-3" r="4" fill="url(#metal)"/><circle cy="27" r="4" fill="#244447"/><circle cy="-113" r="13" fill="url(#metal)"/>';
  const ring='<g transform="rotate(-29)" fill="none" stroke="url(#metal)">'+
    '<ellipse rx="117" ry="69" stroke-width="32"/><ellipse rx="117" ry="69" stroke="#814921" stroke-width="15"/>'+
    '<ellipse rx="117" ry="69" stroke-width="6" stroke-dasharray="3 10"/>'+
    '<path d="M-110 7Q0 100 110 7Q92 96 0 96Q-92 96 -110 7Z" fill="url(#metal)" stroke-width="3"/>'+
    '<path d="M-32 76L0 52L32 76L0 108Z" fill="url(#stone)" stroke-width="4"/><path d="M-12 76H12M0 63V89" stroke-width="3"/></g>';
  const field='<circle r="122" fill="url(#stone)" opacity=".92"/>'+band+
    repeat(8,()=>'<path d="M0 -90Q18 -44 53 -52Q20 -27 0 -38Q-20 -27 -53 -52Q-18 -44 0 -90Z" stroke="#fff1bd" fill="none" stroke-width="2"/>')+
    '<path d="M-71 0Q0 -64 71 0Q0 64 -71 0Z" fill="#314568" stroke="url(#metal)" stroke-width="4"/>'+
    '<circle r="27" fill="url(#metal)"/><circle r="18" fill="url(#stone)"/><circle r="9" fill="#273756"/><circle cx="-6" cy="-7" r="5" fill="#fff"/>';
  return '<svg class="relicArt" viewBox="-240 -228 480 475" aria-hidden="true"><defs>'+
    '<radialGradient id="stone" cx=".34" cy=".24" r=".82">'+colors.map((c,i)=>'<stop offset="'+[0,.52,1][i]+'" stop-color="'+c+'"/>').join('')+'</radialGradient>'+
    '<linearGradient id="metal" x2=".42" y2="1"><stop stop-color="#8c5826"/><stop offset=".28" stop-color="#fff1b9"/><stop offset=".6" stop-color="#c78939"/><stop offset=".82" stop-color="#f9e8ac"/><stop offset="1" stop-color="#8e572b"/></linearGradient>'+
    '<radialGradient id="shine"><stop stop-color="#fffbe7"/><stop offset="1" stop-color="#fff5cf" stop-opacity="0"/></radialGradient></defs>'+
    '<circle r="217" fill="url(#shine)"/><g stroke="var(--etch)" fill="none">'+
    '<circle r="197" stroke-dasharray="2 7"/><circle r="174"/><circle r="167" stroke-width=".65"/>'+
    repeat(24,i=>'<path d="M0 -171v-'+(i%3?9:22)+'"/>'+(i%3?'':'<path d="M0 -196L5 -180 0 -169 -5 -180Z" fill="url(#metal)"/>'))+
    '</g><g class="treasure">'+({none,gu,furnace,ring,field})[kind]+'</g></svg>';
}
