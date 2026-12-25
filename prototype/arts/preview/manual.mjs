import { escape } from '../../preview/ui.mjs';

const binding = {
  木: ['#38705a','#103b31'], 水: ['#305880','#10283e'], 火: ['#ad4a34','#591c1a'],
  土: ['#a3733a','#512f1d'], 金: ['#495056','#1e242d'], 混沌: ['#67537c','#2e193d'],
};
const repeat = (n,f) => Array.from({length:n},(_,i)=>f(i)).join('');
const mark = {心法:'心',近身:'武',御物:'御',咒法:'咒',神识:'神',幻术:'幻',辅助:'济',身法:'行',护体:'守',阵法:'阵'};

// 封面、封签、书口、线装和金线云纹都随尺寸绘制。成品名始终按纯文本排入封签。
export function manual(a, id, tiny=false) {
  const [light,dark] = binding[a.五行], gold = '#edc887';
  const chars = Array.from(a.名称.replace(/\s+/g,''));
  const label = chars.length>9 ? [...chars.slice(0,8),'…'] : chars;
  const size = Math.min(21,113/label.length);
  const lines = repeat(8,i=>'<path d="M-72 '+(98+i*1.3)+' l146 -1" stroke="'+(i%2?'#a17b4e':'#f6deb0')+'" stroke-width="1"/>');
  const threads = [-78,-27,26,79].map(y=>
    '<circle cx="-65" cy="'+y+'" r="3.3" fill="#160f0d"/>'+
    '<path d="M-65 '+y+'h-16l-3 3" fill="none" stroke="#f4dba5" stroke-width="2.4"/>').join('');
  const book = '<g transform="translate(185 142) rotate(-10) skewX(-5)">'+
    '<path d="M-82 -93L71 -96L78 97L72 111H-82Z" stroke="#191915" fill="'+dark+'"/>'+
    '<path d="M-76 -91L78 -99V98L72 108H-79Z" fill="#d6b989"/>'+lines+
    '<path d="M78 -99 L81 -93V97L74 108V-88" fill="#c5a679"/>'+
    '<path d="M-80 -103 H80 V98H-80Z" fill="url(#'+id+'-cover)" stroke="'+dark+'" stroke-width="2"/>'+
    '<rect x="-80" y="-103" width="160" height="201" fill="url(#'+id+'-grain)"/>'+
    '<path d="M-80 -101H79V97" stroke="#fff1c368" stroke-width="1.2" fill="none"/>'+
    '<path d="M-56 -102V97" stroke="'+dark+'" opacity=".7" stroke-width="3"/>'+
    '<path d="M-54 -102V97" stroke="#ecdebd49"/>'+
    '<g fill="none" stroke="'+gold+'"><rect x="-47" y="-94" width="118" height="183" opacity=".58"/>'+
    '<path d="M-41 -89h14m-14 0v13M66 84H52m14 0V70M-42 84h14m-14 0V70M66 -89H52m14 0v14" stroke-width="2"/>'+
    '<circle cx="-8" cy="-26" r="29" opacity=".55"/><circle cx="-8" cy="-26" r="26" opacity=".35"/>'+
    '<path d="M-37 -24L-23 -43L-8 -34L6 -50L19 -25M-23 -43L-17 -9L6 -50M-31 -15L-17 -9L-1 -18L11 -9M-8 -34L-1 -18" opacity=".7" stroke-width=".7"/>'+
    '<g fill="'+gold+'">'+[[-23,-43],[-8,-34],[6,-50],[-17,-9],[-1,-18],[11,-9],[-31,-15]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="1.6"/>').join('')+'</g>'+
    '<path d="M-36 -50a14 14 0 0 0 19 -18a12 12 0 1 1-19 18" fill="'+gold+'" stroke="none"/>'+
    repeat(tiny?3:11,i=>'<path d="M-46 '+(42+i*3.5)+'l11 -9 4 3 16 -21 19 20 9 -7 15 14 12 -2 15 11 15 -4" opacity="'+(.82-i*.05)+'" stroke-width=".8"/>')+
    '<path d="M-46 54L-22 44 0 52 23 42 37 58 70 47 M-45 76q22 -15 42 -12t37 5 35 -6 M-42 79q20 -11 36 -11t32 3" opacity=".72"/></g>'+
    '<path d="M-66 -102V98" stroke="#36271f" stroke-width="4"/><path d="M-65 -103V98" stroke="#efcf9b" stroke-width="2.6"/>'+threads+
    '<rect x="24" y="-85" width="37" height="141" fill="#120f0f57" rx="1"/>'+
    '<rect x="23" y="-87" width="36" height="140" fill="#f3e5be" stroke="#c69050" stroke-width="1.4"/>'+
    '<rect x="26" y="-84" width="30" height="134" fill="none" stroke="#926f49" stroke-width=".8"/>'+
    '<g font-family="KaiTi, STKaiti, SimSun, serif" text-anchor="middle" font-weight="700">'+
    label.map((c,i)=>'<text x="41" y="'+(-17+size*.36+(i-(label.length-1)/2)*size*1.11)+'" font-size="'+size+'" fill="#27221c">'+escape(c)+'</text>').join('')+
    '<rect x="34" y="60" width="20" height="20" fill="#ac4029" stroke="#ffd69d" rx="1"/><text x="44" y="75" fill="#ffe4b9" font-size="15">'+mark[a.类型]+'</text></g></g>';
  const halo = '<g transform="translate(177 139) rotate(-4)" fill="none" stroke="#f3d596">'+
    '<circle r="119" opacity=".43" stroke-width=".8"/><circle r="127" opacity=".41" stroke-dasharray="72 12 2 9"/>'+
    repeat(64,i=>'<path d="M0 115 V'+(i%8===0?127:119)+'" opacity=".56" transform="rotate('+i*360/64+')"/>')+
    repeat(8,i=>'<path d="M0 123L3 128L0 133L-3 128Z" transform="rotate('+i*45+')" fill="#ffe9b3" opacity=".77"/>')+
    '<path d="M-158 -17Q-66 -80 79 -79T123 -30M-127 69Q27 132 153 -3" opacity=".54" stroke-width=".7"/></g>';
  return '<svg aria-hidden="true" viewBox="'+(tiny?'70 18 220 250':'0 0 360 288')+'"><defs>'+
    '<linearGradient id="'+id+'-cover" x2=".95" y2=".6"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient>'+
    '<pattern id="'+id+'-grain" patternUnits="userSpaceOnUse" width="3" height="4"><path d="M0 0H3 M0 2H3 M1 0V4" stroke="#efdfc21a" stroke-width=".54"/></pattern></defs>'+
    (tiny?'':halo)+'<g style="filter:drop-shadow(3px 8px 7px #0b201e77)">'+book+'</g></svg>';
}
