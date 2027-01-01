import { icon } from './icons.mjs';
import { chip } from './insignia.mjs';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tones={金:'#b58946',木:'#43967b',水:'#488bc4',火:'#cc5841',土:'#a57254',混沌:'#936da5'};
const stars='<svg viewBox="0 0 170 148" class="starTracks" aria-hidden="true" fill="none" stroke="currentColor">'+
  '<circle cx="85" cy="74" r="68" stroke-dasharray="1 5"/><circle cx="85" cy="74" r="65" stroke-width=".55"/>'+
  '<ellipse cx="85" cy="74" rx="89" ry="32" transform="rotate(-32 85 74)" stroke-width=".7"/>'+
  '<path fill="currentColor" stroke="none" d="M18 92Q19 100 27 101 19 102 18 110 17 102 9 101 17 100 18 92M142 20Q143 29 152 30 143 31 142 40 141 31 132 30 141 29 142 20M128 122l3 4-3 4-3-4Z"/></svg>';
function essence(o){
  if(!o)return '';
  const parts=Object.entries(o).filter(([,v])=>v>0);
  if(!parts.length)return '';
  return '<div class="essenceLine"><span>五行精华</span><div><div class="essenceBand" aria-hidden="true">'+
    parts.map(([k,v])=>'<i style="flex:'+Number(v)+';background:'+tones[k]+'"></i>').join('')+'</div><div class="essenceKeys">'+
    parts.map(([k,v])=>'<span><i style="background:'+tones[k]+'"></i>'+esc(k)+' '+esc(v)+'</span>').join('')+'</div></div></div>';
}
// 先展示会发生的效果，把基础读数、施放消耗和成品用料分开放置。
export function treasure({name,art,rank,realm,category,kind,element,description,stats=[],effects=[],heading,energy,materials,price,cost,note,actions=''}){
  const lines=effects.filter(Boolean).map(t=>'<li>'+esc(t).replace(/([+−-]?\d+(?:,\d{3})*(?:\.\d+)?%?)/g,'<strong>$1</strong>')+'</li>').join('');
  const facts=stats.filter(([,v])=>v!==undefined&&v!==null&&v!==''&&v!==0);
  return '<section class="treasure" data-rank="'+esc(rank)+'">'+
    '<div class="treasureSky"><div class="grandSeal" aria-hidden="true">'+stars+chip(art??{名称:name,类型:kind,品质:rank,五行:element,五行精华:energy,类别:category})+'</div>'+
      '<div class="treasureTitle"><div><b>'+esc(rank)+'品</b>'+esc(realm)+'<i></i>'+esc(category)+'</div>'+
      '<h4>'+esc(name)+'</h4><span>'+esc(kind)+(element?'<i></i><span class="elementSign" style="--ess:'+tones[element]+'">'+esc(element)+'</span>':'')+'</span></div></div>'+
    '<div class="treasureBody">'+
      (facts.length?'<dl class="treasureStats">'+facts.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':'')+
      (lines?'<h5>'+esc(heading)+'</h5><ul>'+lines+'</ul>':'')+
      (materials?.length?'<h5>所需用料</h5><p>'+materials.map(esc).join('、')+'</p>':'')+
      essence(energy)+
      (description?'<p class="flavour">'+esc(description)+'</p>':'')+
      (note?'<p class="treasureNote">'+esc(note)+'</p>':'')+
    '</div><div class="treasureFoot"><div class="treasurePrice"><span>开局花费 <b>'+esc(cost)+'</b> 点</span>'+
      (price!=null?'<span>'+icon('gold')+'市价 '+price.toLocaleString('zh-CN')+' 灵石</span>':'')+'</div>'+actions+'</div></section>';
}
