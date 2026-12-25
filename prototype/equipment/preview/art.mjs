// 页面插图仅按外观选图，不读写任何战斗数据。
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const path = (d, fill, stroke = 'none', width = 1) => '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const circle = (x,y,r,fill,stroke='none',w=1) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const group = (transform,s) => '<g transform="'+transform+'">'+s+'</g>';
const gradient = (id,colors) => '<linearGradient id="'+id+'" x2="1" y2=".42">'+colors.split(' ').map((c,i,a)=>'<stop offset="'+ i/(a.length-1) +'" stop-color="#'+c+'"/>').join('')+'</linearGradient>';

export function landscape() {
  let state = 76;
  const rand = () => (state = Math.imul(state,1664525)+1013904223 >>> 0)/4294967296;
  function ridge(y,h,fill,trees) {
    let d='M-6 300', ink='';
    for(let x=-5;x<=908;x+=3){
      const z=y+h*(.46*Math.sin(x*.019+y)+.24*Math.cos(x*.066-1.7)+.11*Math.sin(x*.092+y)+.13*rand());
      d+='L'+x+' '+z.toFixed(1);
      if (trees && rand()>.42) {
        const t=rand()*20+3;
        ink+=group('translate('+x+' '+(z+4)+') scale('+t/20+')',path('M0 -20L-2 -14L-1 -14L-4 -9L-2 -10L-5 -5L-2 -6L-6 0L0 -2L5 0L2 -6L5 -5L2 -10L4 -9L1 -14L2 -14Z',fill));
      }
    }
    return path(d+'V310H-6Z',fill)+ink;
  }
  return '<svg class="pano" aria-hidden="true" viewBox="0 0 900 290" preserveAspectRatio="none"><defs>'+
    gradient('sky','164044 245452 14383a 112c31')+
    '<radialGradient id="mist"><stop stop-color="#b1d4b1" stop-opacity=".64"/><stop offset="1" stop-color="#88bea4" stop-opacity="0"/></radialGradient>'+
    '<linearGradient id="shade"><stop stop-color="#0a2427" stop-opacity="0"/><stop offset=".28" stop-color="#0b2428" stop-opacity=".09"/><stop offset=".51" stop-color="#0c292d" stop-opacity=".84"/><stop offset="1" stop-color="#0a2428" stop-opacity=".45"/></linearGradient></defs>'+
    '<rect width="900" height="290" fill="url(#sky)"/><ellipse cx="185" cy="97" rx="290" ry="219" fill="url(#mist)"/>'+
    repeat(102,()=>circle(rand()*900,rand()*190,rand()*.8+.18,'#f8e9baa8'))+
    ridge(146,62,'#689189',false)+ridge(173,54,'#487775',false)+ridge(209,52,'#285958',false)+
    '<ellipse cx="100" cy="206" rx="470" ry="50" fill="url(#mist)"/>'+
    ridge(250,73,'#164346',true)+ridge(298,92,'#0a2c30',true)+
    '<rect width="900" height="290" fill="url(#shade)"/>'+
    repeat(7,i=>path('M'+(802+i*3)+' '+(95+i*5)+' q-38 -8 -17 -26 c-4 14 62 -8 63 -54 q0 42 90 34','none','#fce6aa19',.8))+'</svg>';
}

const gold='url(#gold)', jade='url(#jade)', steel='url(#steel)', ink='#15282a', rim='#ead49a';
const gem = (x,y,s) => group('translate('+x+' '+y+') scale('+s+')',
  path('M0 -11L9 0L0 11L-9 0Z',jade,rim,1.7)+path('M0 -9V0H-7Z','#eef9d7')+path('M0 9V0H7Z','#114e49'));
function tassel(x,y) {
  return group('translate('+x+' '+y+')', path('M0 0q5 22 -8 30t6 22','none','#deb56c',2)+
    path('M-2 49q-22 10 -11 41t-9 55q26 -13 18 -41t6 -55Z','#9c332b','#faaf70',.9)+
    repeat(5,i=>path('M'+(i-4)+' 50q-12 15 -4 43t-15 53','none',i%2?'#fd966a':'#a53430',1.1))+
    circle(-3,46,5,jade,rim,1.5)+path('M-9 53H2V60H-10Z',gold));
}
function sword(long=false) {
  return tassel(60,64)+group('translate(170 133) rotate(33)',
    path('M-64 -11L119 -5L151 0L119 5L-64 11Z',steel,'#ecfbe8',1.3)+
    path('M-64 1L149 0L113 4L-63 9Z','#407478')+
    path('M-56 -7L111 -3L132 -1L-55 -1Z','#f2fff4')+
    path('M-63 0L140 0','none','#ffe9a5',1.1)+
    path('M-62 -10L-25 -6L-45 0L-25 6L-62 10Z',gold,ink)+
    path('M-62 -5L-33 -3L-43 0L-33 3L-62 5Z',jade)+
    path('M-125 -6H-65V6H-125Z',ink,rim,1.3)+
    repeat(9,i=>group('translate('+(-121+6*i)+' 0)',path('M-2 -5L2 0L-2 5M2 -5L-2 0L2 5','none','#d2b171',1.15)))+
    path('M-126 -8L-136 -12L-144 -4V4L-136 12L-126 8Z',gold,ink)+gem(-135,0,.83)+
    repeat(2,i=>group('scale(1 '+(i?-1:1)+')',
      path('M-73 2Q-66 -15 -84 -29Q-63 -28 -55 -16Q-40 -26 -33 -43Q-27 -21 -56 -4L-58 2Z',gold,ink,1.2)+
      path('M-70 -16Q-54 -6 -38 -31Q-46 -8 -64 -7Z',jade,rim)))+
    circle(-62,0,15,gold,ink)+circle(-62,0,12,ink,rim)+gem(-62,0,1.02)+
    (long?path('M85 -4L92 -17L154 0L92 17L85 4L116 0Z',steel,rim):''));
}
function heavy(name) {
  if(name.endsWith('大钟'))return music(name);
  if(name.endsWith('宝塔'))return group('translate(170 129)',gem(0,-99,1.4)+
    repeat(5,i=>group('translate(0 '+(-68+34*i)+') scale('+(0.56+i*.13)+' 1)',
      path('M-48 -10H48V27H-48Z',jade,gold,3)+path('M-79 -6Q-28 -13 0 -35Q28 -13 79 -6L57 0H-57Z',gold,ink,2)+
      path('M-10 26V11A10 10 0 0 1 10 11V26M-38 4V22M38 4V22',ink,rim,3)))+
    path('M-74 92H74L86 109H-86Z',gold,ink));
  if (/巨尺|石碑|金砖|山岳/.test(name))return token();
  if(name.endsWith('鼎'))return group('translate(170 122)',
    path('M-58 -35V-70H-31V-35M58 -35V-70H31V-35M-43 35L-55 89M43 35L55 89M0 35V83','none',gold,12)+
    path('M-70 -34Q-115 53 0 61Q115 53 70 -34Z',jade,gold,6)+
    path('M-68 -12Q0 -1 68 -12M-59 25Q0 39 59 25','none',gold,4)+
    path('M-86 -34H86','none',gold,12)+gem(0,11,2.6));
  if(name.endsWith('印'))return group('translate(170 133)',circle(0,-54,36,'none',gold,15)+
    path('M-73 71V-4L-45 -25H45L73 -4V71Z',jade,gold,6)+
    path('M-73 -1H73M-73 57H73','none',gold,6)+gem(0,26,2.3));
  const axe=name.endsWith('斧');
  return group('translate(167 132) rotate(39)',
    path('M-10 -101H10V125H-10Z','url(#wood)',gold,3)+
    repeat(8,i=>path('M-10 '+(40+i*9)+'l20 5','none',gold,3))+
    path('M-14 120H14V130H-14Z',gold,ink)+
    (axe?path('M-49 -96L21 -90Q55 -90 72 -126Q127 -74 87 0Q59 -37 22 -48L-49 -44Z',steel,rim,2)+
      path('M-44 -89L22 -84Q56 -82 70 -110Q102 -72 81 -24L15 -54H-44Z',jade,gold,3):
      path('M-84 -88L-72 -110H72L84 -88V-46L72 -24H-72L-84 -46Z',jade,gold,5)+
      path('M-61 -110V-24M-50 -110V-24M61 -110V-24M50 -110V-24','none',gold,6))+
    circle(0,-67,26,ink,gold,4)+gem(0,-67,1.8));
}
function boot() {
  return group('translate(149 118) rotate(-10)',
    path('M-65 -81H36L8 37Q27 73 94 72Q139 62 118 91Q101 110 23 101L-58 92L-46 51Z',jade,gold,4)+
    path('M-66 -67H33M-53 -22H23M-47 6H15M-42 41Q-5 65 20 53M-50 75Q45 106 121 79','none',gold,5)+
    path('M-44 -53L8 -11L-35 26M17 -54L-32 -10L0 30','none',rim,2)+gem(-12,-12,1.6));
}
function shield() {
  return group('translate(170 131)',circle(0,0,95,gold,ink,2)+circle(0,0,88,jade,rim,2)+circle(0,0,73,ink,rim)+
    repeat(16,i=>group('rotate('+22.5*i+')',circle(0,81,2.6,rim)+path('M0 -69L12 -32L0 -15L-12 -32Z',i%2?gold:jade,rim)))+
    circle(0,0,37,gold,ink)+circle(0,0,32,jade,ink)+gem(0,0,2.4));
}
function shoe() {
  return group('translate(51 32) rotate(-7 118 110)',path('M39 25Q68 57 89 91Q126 152 164 143Q206 137 240 187L130 188Q103 183 84 126L62 94L53 183L45 183Q44 81 27 56Z','#202637',rim,2)+
    path('M34 32Q53 51 84 85Q108 122 121 153L163 143Q197 143 226 170Q181 163 144 172Q112 166 78 100L50 66Z',jade)+
    path('M28 55Q89 69 106 135T232 183M50 78L49 178M75 66Q47 48 76 15','none',gold,4)+
    path('M131 152Q166 171 179 147L172 130L147 137Z',gold,ink)+gem(157,145,1)+gem(50,74,1)+
    repeat(5,i=>path('M'+(171+7*i)+' '+(151+3*i)+'q-5 17 -21 24','none','#ebcb84',1)));
}
function music(name) {
  if (/笛|箫/.test(name)) return tassel(92,80)+group('translate(166 131) rotate(32)',
    path('M-132 -11H132V11H-132Z',jade,rim,2)+repeat(6,i=>circle(i*22-40,-2,4.7,ink,rim))+
    repeat(4,i=>path('M'+[-122,-91,97,124][i]+' -11v22','none',gold,6)));
  if (/[钟铃]$/.test(name)) return group('translate(170 136)',
    circle(0,-80,19,'none',gold,8)+path('M-52 -47Q-48 -80 0 -78T52 -47L64 38L86 75Q0 103 -86 75L-64 38Z',gold,ink,2)+
    path('M-51 -29Q0 -15 51 -29L60 44Q0 64 -60 44Z',jade,rim,3)+gem(0,9,2.2));
  const pear=name.endsWith('琵琶');
  return tassel(67,78)+group('translate(171 132) rotate(31)',
    path(pear?'M-137 -14H-12C17 -15 29 -62 86 -62A62 62 0 0 1 86 62C29 62 17 15 -12 14H-137Z':'M-140 -20Q-140 -24 -132 -24L-68 -28Q-57 -20 -42 -26L82 -34Q93 -26 99 -34L129 -35Q147 -33 145 0Q147 33 129 35L99 34Q93 26 82 34L-42 26Q-57 20 -68 28L-132 24Q-140 24 -140 20Z','url(#wood)',rim,2)+
    path('M-122 -20V20M114 -31V31','none',gold,6)+
    repeat(pear?4:7,i=>path('M-134 '+(i*4-12)+'L131 '+(i*7-21),'none','#fbdfae',1.15))+
    repeat(13,i=>circle(-96+16*i,-19-i*.72,2.1,rim))+gem(130,0,1.1));
}
function fan() {
  return group('translate(170 205)',repeat(19,i=>group('rotate('+(-72+i*8)+')',
    path('M0 0L-14 -160Q0 -165 14 -160Z',i%2?'#6aa899':'#b2cfb1',gold,.8)+
    path('M-12 -131L-9 -96L9 -96L12 -131Z',jade)+path('M0 0V-137','none',gold,2.5)))+circle(0,0,9,gold)+gem(0,0,.7));
}
function cabinet(){
  return group('translate(103 31)',path('M-5 0H141V187H-5Z M1 186V200H12V186 M122 186V200H134V186','url(#wood)',rim,3)+
    repeat(2,i=>group('translate('+i*66+' 0)',path('M7 11H62V177H7Z','none',gold,2)+gem(34,48,1.7)+gem(34,141,1.7)))+
    circle(68,92,16,gold)+path('M68 0V186','none',ink,2)+circle(62,92,3,ink)+circle(74,92,3,ink));
}
function bow(){
  return group('translate(164 136) rotate(-30)',path('M-120 30Q-93 -62 -35 -30Q0 -13 35 -30Q93 -62 120 30L-120 30','none',rim,2)+
    path('M-118 24Q-96 -59 -35 -30Q0 -13 35 -30Q96 -59 118 24','none',gold,9)+path('M0 91V-90','none',rim,4)+path('M0 -110L-11 -78L0 -83L11 -78Z',steel,rim)+gem(0,-21,1.5));
}
function banner(){
  return group('translate(164 132) rotate(11)',
    path('M-6 -100H6V114L0 124L-6 114Z','url(#wood)',gold,2)+
    path('M-66 -80H66L61 -70H-61Z',gold,ink)+gem(0,-96,1.65)+
    repeat(2,i=>group('scale('+(i?-1:1)+' 1)',path('M-58 -74Q-50 -8 -107 43L-91 40L-98 57Q-44 9 -48 -74Z','#932f2f',rim,1.4)))+
    path('M-44 -78H44V55L0 97L-44 55Z',jade,gold,4)+
    path('M-37 -68H37V48L0 83L-37 48Z M0 -68L37 -4L0 59L-37 -4Z','none',rim,1.4)+
    circle(0,-5,27,ink,gold,3)+repeat(8,i=>group('translate(0 -5) rotate('+i*45+')',path('M-3 -17L0 -24L3 -17Z',gold)))+gem(0,-5,1.4));
}
function exotic(name){
  if(name.endsWith('双节棍'))return group('translate(170 55)',
    repeat(5,i=>circle(-28+14*i,0,9,'none',gold,3))+
    repeat(2,i=>group('translate('+(i?-48:48)+' 0) rotate('+(i?13:-13)+')',
      path('M-11 -9H11V170H-11Z',jade,gold,3)+path('M-11 5H11M-11 156H11','none',gold,7)+gem(0,56,1.2))));
  if(!name.endsWith('环'))return projectiles(1);
  const single=name.endsWith('飞环');
  return group('translate(170 133) rotate(-32)',repeat(single?1:2,i=>group('translate('+(single?0:i?52:-52)+' 0) scale('+(single?1.2:1)+')',
    circle(0,0,73,'none',gold,19)+circle(0,0,73,'none',jade,13)+
    repeat(8,j=>group('rotate('+45*j+')',path('M-5 -78L0 -93L5 -78Z',steel,rim)+gem(0,-73,.62)))+
    path('M-54 37H54','none',gold,10)+path('M-32 37H32','none',ink,8))));
}
function projectiles(count=3){
  return group('translate(170 135) rotate(35)',repeat(count,i=>group('rotate('+((i-(count-1)/2)*30)+' 0 95)',
    path('M-5 88V-30L-14 -54L0 -114L14 -54L5 -30V88Z',steel,gold,2)+
    path('M0 -111V-30L11 -54Z M-6 -24H6V77H-6Z',jade)+
    path('M-12 -27H12M-8 73H8','none',gold,5)+circle(0,91,9,'none',gold,4)+gem(0,-26,.85))));
}
function armor(){
  return group('translate(170 137)',path('M-37 -93L-80 -76L-118 11L-83 33L-60 -6L-75 88Q0 108 75 88L60 -6L83 33L118 11L80 -76L37 -93Q0 -42 -37 -93Z',jade,rim,2)+
    path('M37 -93L-35 2M-37 -93L17 -26M-64 0H64V16H-64ZM-75 78Q0 94 75 78M-114 4L-80 24M114 4L80 24','none',gold,7)+
    gem(-8,8,1.7)+repeat(7,i=>group('translate('+(-53+i*18)+' 68)',path('M-6 0L0 -28L6 0L0 -9Z',gold))));
}
function pendant(){
  // 玉璧、荷叶和浅浮雕小鱼。佩绳穿过金扣，穗子垂在下方。
  const leaf=path('M-54 -5Q-60 -26 -41 -37Q-34 -51 -17 -46Q4 -54 16 -32Q28 -21 17 -8Q15 7 -5 5L-23 -13L-12 8Q-36 19 -45 7Z','#246350da','#c6e6ae',1)+
    path('M-52 -15Q-34 -14 -23 -13L-45 -33M-29 -43L-23 -13L-13 -42M5 -39L-23 -13L16 -23M16 -8L-23 -13L-36 6M-23 -13Q-4 8 22 7Q43 6 44 -17','none','#bedc9b',1)+
    circle(-23,-13,2.5,gold)+circle(-37,-22,3,'#cbf0e5')+circle(-32,-25,1,'#edfff5');
  const fish=path('M24 -5C5 8 36 29 -7 35Q-30 38 -35 20Q-24 24 -22 15Q-17 23 -10 25C15 36 3 -4 24 -5Z',gold,'#ffedb9',1.1)+
    path('M13 4Q0 7 3 19L13 13M20 10Q31 10 23 23L16 19M-7 34Q-17 39 -22 45Q-22 34 -31 34Z',gold)+
    path('M10 7Q18 12 22 8M10 13Q14 16 20 14M8 18Q11 21 18 21','none','#935933',.85)+circle(18,1,1.4,ink)+
    circle(29,-10,2,'none',rim)+circle(36,-19,3,'none',rim);
  return group('translate(170 126) rotate(10)',
    path('M-5 -65C-10 -93 -69 -70 -39 -111Q-14 -125 -10 -95L0 -73Q14 -123 40 -104Q61 -81 4 -63','none','#813a2a',4)+
    path('M-5 -65C-10 -93 -69 -70 -39 -111Q-14 -125 -10 -95L0 -73Q14 -123 40 -104Q61 -81 4 -63','none','#ffb78b',1.1)+
    group('translate(0 60) scale(.57)',tassel(0,-9))+
    circle(0,0,67,'#143633',gold,3)+circle(0,0,62,jade,rim,1)+circle(0,0,57,'#b3efd344','#d2efba',1)+
    path('M-53 12Q-58 -34 -17 -50Q-53 -25 -53 12M30 44Q57 28 52 -10Q61 29 30 44','#dcfff2bb')+
    leaf+fish+repeat(2,i=>group('rotate('+(180*i)+')',path('M-21 -63Q-5 -63 0 -78Q4 -63 21 -63Q6 -61 0 -52Q-7 -62 -21 -63Z',gold)+gem(0,-65,.63)))+
    circle(0,-81,6,jade,rim,1.5));
}
function token(){
  return group('translate(170 131)',path('M0 -114L78 -32L65 36L0 108L-65 36L-78 -32Z',jade,rim,3)+
    repeat(2,i=>group('scale('+(i?-1:1)+' 1)',path('M0 -89L53 -27L18 37L0 78M0 -63L38 -27L0 53','none',gold,3)))+
    circle(0,-9,37,ink,gold,4)+gem(0,-9,2.7));
}

export function illustration({名称,类型,子类},color,id,mini=false){
  const body = /衣柜|纳柜|大柜/.test(名称)?cabinet():类型==='足部'?(/跟鞋|踏雪穿云/.test(名称)?shoe():boot()):
    类型==='饰品'?(子类==='佩饰'?pendant():token()):类型!=='武器'?(/上装|下装|外套|内衣/.test(类型)?armor():token()):
    子类==='幡类'?banner():子类==='奇门'?exotic(名称):
    子类==='盾牌'?shield():子类==='扇类'?fan():子类==='乐器'?music(名称):子类==='射器'?(/飞针|飞刀|飞镖|袖箭/.test(名称)?projectiles():bow()):
    子类==='重器'?heavy(名称):['刀剑','长兵'].includes(子类)?sword(子类==='长兵'):token();
  const disc=mini?'':group('translate(170 133)',circle(0,0,105,'#102e2d27','#e4d29780')+
    circle(0,0,98,'none','#e4d29755')+circle(0,0,87,'none','#e4d29742')+
    repeat(60,i=>group('rotate('+i*6+')',path('M0 -99v'+(i%5?3:9),'none','#eddba27a',1.2)))+
    repeat(4,i=>group('rotate('+i*90+')',path('M0 -115L4 -105L0 -95L-4 -105Z','#fae5ad'))));
  const svg='<svg viewBox="0 0 340 266" aria-hidden="true"><defs>'+
    gradient('gold','996430 ebc889 fff2c8 c58535 ffdf87')+gradient('jade','112e35 '+color.slice(1)+' 80d8cb 1a4d47')+
    gradient('steel','eefbf4 9cdacf 457e80 d6f8e4')+gradient('wood','3d231e 8b462b 542922 3f241d')+
    '</defs>'+disc+'<g style="filter:drop-shadow(2px 6px 5px #041c21aa)">'+body+'</g></svg>';
  return svg.replaceAll('id="','id="'+id).replaceAll('url(#','url(#'+id);
}
