import { 装备类型, 物品定义 } from '../../lib/combat/items.mjs';
import { 登记装备 } from '../../lib/equipment/generate.mjs';
import { icon } from './icons.mjs';
import '../item-icons.mjs';

// 只允许作者指定的物品定义。未启用的构想仅在试选页展示，不进入物品描述或叙事上下文。
export const relics=[
  {id:'mirror',idea:'入梦演武',intro:'梦里与自己的影子交手，醒时仍记得那一招。',
    def:{类型:'饰品',子类:'项链',名称:'照心璧',描述:'一方青玉古璧，背面有极细的剑痕。灵性尚未苏醒。',大境界:'凡人',品质:'凡',
      五行精华:{金:1,木:1,水:1,火:1,土:1},效果:{}}},
  {id:'seed',idea:'珠中洞天',intro:'小小一粒珠中，自有溪泉一眼、灵田半亩。',
    def:{类型:'杂物',名称:'息壤珠',描述:'一颗温润的琥珀珠，珠心封着一粒种子。灵性尚未苏醒。'}},
  {id:'dial',idea:'回溯光阴',intro:'拨动晷针，重见一件旧物曾经历的片刻光阴。',
    def:{类型:'杂物',名称:'溯光晷',描述:'一面掌心大小的铜晷，指针停在子夜。灵性尚未苏醒。'}}
];

export function chosenRelic(s){
  if(s.relic==='')return null;
  const item=relics.find(x=>x.id===s.relic);
  if(!item)throw Error('请选择图录内的天地灵器，或不携带。');
  return item;
}
export const relicLabel=s=>chosenRelic(s)?.def.名称??'不携带';

export function applyRelic(s,save){
  const item=chosenRelic(s);
  if(!item)return;
  const id='天地灵器/'+item.id,bag=save.人物[save.玩家名].持有;
  if(Object.hasOwn(save.物品库,id))throw Error('天地灵器已登记');
  if(装备类型.includes(item.def.类型)){
    // 带入行囊，不挤占玩家手选的装备栏。
    bag.装备[id]=登记装备(save.物品库,id,{装备:item.def});
  }else{
    save.物品库[id]=structuredClone(物品定义({[id]:item.def},id));
    bag.物品[id]=1;
  }
}

export function renderRelics(s){
  const selected=chosenRelic(s);
  const option=item=>{
    const active=item===selected;
    return '<button class="relicChoice" data-a="relic" data-v="'+(item?.id??'')+'" aria-pressed="'+active+'">'+
      '<i>'+(item?RemakeIcons.icon(item.def):icon('飞羽'))+'</i><span><b>'+(item?.def.名称??'不携带')+'</b>'+
      (item?'<em>'+item.idea+'</em>':'')+'<small>'+(item?.intro??'只携所学与行囊，凭自身入道。')+'</small></span>'+
      '<i class="relicTick">'+(active?icon('check'):'')+'</i></button>';
  };
  return '<section class="relicPage" aria-label="选择天地灵器"><p>可携一件入世，不耗开局点数。</p>'+
    [null,...relics].map(option).join('')+
    '<p class="relicNote">此卷为样品。选定后收入行囊，所述神通暂未开启。</p></section>';
}

// 云山前的器物图以同一圈金线刻度作衬，换器时只替换中心纹样。
const repeat=(count,draw)=>Array.from({length:count},(_,i)=>
  '<g transform="rotate('+i*360/count+')">'+draw(i)+'</g>').join('');
export function relicArt(s){
  const item=chosenRelic(s),kind=item?.id??'mirror';
  const colors={mirror:['#c6f5da','#419686','#134443'],seed:['#fff2be','#d88e37','#782b19'],dial:['#cfe6ec','#527697','#232f50']}[kind];
  const band='<circle r="122" fill="none" stroke="url(#metal)" stroke-width="4"/>'+
    '<circle r="112" fill="none" stroke="#ffdc94" stroke-width="1.5"/>'+
    repeat(16,()=>'<path d="M0 -113Q8 -96 20 -98Q10 -91 0 -99Q-10 -91 -20 -98Q-8 -96 0 -113Z" fill="url(#metal)"/>');
  const mirror='<path fill-rule="evenodd" fill="url(#stone)" d="M0 -120 A120 120 0 1 1 -.1 -120 Z M0 -34 A34 34 0 1 1 -.1 -34 Z"/>'+
    band+'<circle r="36" fill="none" stroke="url(#metal)" stroke-width="6"/>'+
    repeat(4,()=>'<path d="M-59 -68 Q-28 -99 0 -80 C23 -64 42 -86 24 -91 C10 -95 12 -78 21 -85 M-45 -61 Q-22 -81 -9 -63 C6 -47 30 -48 54 -69 M-28 -45 Q-18 -58 -6 -48" fill="none" stroke="#dbffdd" opacity=".75" stroke-width="2.5"/>'+
      '<path d="M0 -45 L5 -55 0 -63 -5 -55Z" fill="#f8da90"/>')+
    '<path d="M-9 112Q-3 133 0 142Q3 133 9 112M0 131L13 144 0 157 -13 144Z" fill="none" stroke="#a53824" stroke-width="5"/>'+
    '<path fill="#a63222" d="M-5 158Q-7 195 -43 216 Q-5 212 4 168L-3 199Q12 179 5 156Z"/><circle cy="159" r="8" fill="url(#metal)"/>';
  const seed='<circle r="111" fill="url(#stone)"/><circle r="107" fill="none" stroke="#ffdf88" stroke-width="2"/>'+
    '<path d="M-75 -54 Q-35 -115 33 -83 Q-26 -86 -75 -35Z" fill="#fff8da" opacity=".63"/>'+
    '<g stroke="#7a411f" stroke-width="3" fill="none"><path d="M0 59Q-30 22 11 -20M-8 17Q-18 -2 -39 -13"/>'+
    '<path d="M1 -8Q0 -49 58 -53Q44 -2 1 -8M-11 11Q-43 17 -59 -20Q-26 -22 -11 11" fill="url(#metal)"/>'+
    '<path d="M-15 42Q-36 34 -44 63Q-20 71 0 53" fill="#542b19"/></g>';
  const dial='<circle r="122" fill="url(#stone)"/>'+band+'<g stroke="#f9d999" fill="none">'+
    repeat(60,i=>'<path d="M0 -87V-'+(i%5?82:71)+'"/>')+
    repeat(12,()=>'<path d="M0 -62Q4 -32 30 -52Q12 -14 0 -8Q-8 -16 0 -62Z"/>')+
    '<circle r="67"/><circle r="23"/></g><path fill="url(#metal)" d="M-47 52L-7 -8 72 -72 7 9Z"/>'+
    '<circle r="8" fill="#a6332d" stroke="#ffd585" stroke-width="3"/>';
  return '<svg class="relicArt" viewBox="-240 -228 480 475" aria-hidden="true"><defs>'+
    '<radialGradient id="stone" cx=".34" cy=".24" r=".82">'+colors.map((c,i)=>'<stop offset="'+[0,.52,1][i]+'" stop-color="'+c+'"/>').join('')+'</radialGradient>'+
    '<linearGradient id="metal" x2=".42" y2="1"><stop stop-color="#8c5826"/><stop offset=".28" stop-color="#fff1b9"/><stop offset=".6" stop-color="#c78939"/><stop offset=".82" stop-color="#f9e8ac"/><stop offset="1" stop-color="#8e572b"/></linearGradient>'+
    '<radialGradient id="shine"><stop stop-color="#fffbe7"/><stop offset="1" stop-color="#fff5cf" stop-opacity="0"/></radialGradient></defs>'+
    '<circle r="217" fill="url(#shine)"/><g stroke="var(--etch)" fill="none">'+
    '<circle r="197" stroke-dasharray="2 7"/><circle r="174"/><circle r="167" stroke-width=".65"/>'+
    repeat(24,i=>'<path d="M0 -171v-'+(i%3?9:22)+'"/>'+(i%3?'':'<path d="M0 -196L5 -180 0 -169 -5 -180Z" fill="url(#metal)"/>'))+
    '</g><g class="treasure">'+({mirror,seed,dial})[kind]+'</g></svg>';
}
