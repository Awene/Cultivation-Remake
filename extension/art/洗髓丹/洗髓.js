window.MarrowUI=(()=>{
  function parse(lines){
    const pill=/^(.+) × 1，剩余 (\d+) 枚$/.exec(lines[0])
    const stat=/^(根骨|悟性|气感|机敏|神魂) (\d+) → (\d+)（\+(\d+)）$/.exec(lines[1])
    const dose=/^药力 (\d+) · 洗髓上限 (\d+) · 本境机会已用$/.exec(lines[2])
    if(!pill||!stat||!dose)return null
    const [before,after,gain,power,cap]=[...stat.slice(2),...dose.slice(1)].map(Number)
    if(!(before+gain===after&&gain>0&&gain===Math.min(power,cap-before)&&cap<=100))return null
    return {name:pill[1],stock:pill[2],dim:stat[1],before,after,gain,power,cap}
  }
  function add(node,tag,cls,text){
    const el=document.createElement(tag)
    el.className=cls
    if(text!=null)el.textContent=text
    node.append(el)
    return el
  }
  // 同一张回执只有一个维度。画景完全独立于药名、五行和品阶。
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  function spark(x,y,r=4){
    return `<g transform="translate(${x} ${y}) scale(${r/10})"><path class="marrow-spark" fill="#fff2b3" d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12"/></g>`
  }
  const stars=points=>points.map(p=>spark(...p)).join('')
  const haze='<path d="M-80 223Q14 197 72 207T191 205T360 185V380H-80Z" fill="url(#mm-fog)"/>'
  const gold='fill="none" stroke="#ffdf95" stroke-linejoin="round" stroke-linecap="round"'
  const disc=(cx,cy,r)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#mm-lamp)"/>`
  function mountain(){
    // 三层山石依次立起，金脉从山脚沿折面上行。
    const peak=`<path fill="url(#mm-stone)" d="M-30 216L9 188 19 164 41 146 64 96 78 89 87 62 101 48 110 56 113 77 124 83 134 112 145 116 153 108 166 135 177 137 198 180 221 187 270 218Z"/>
      <path fill="#ffcf78" opacity=".76" d="M101 48L93 86 98 92 79 119 72 165 64 128 50 160 43 169 45 145 64 96 78 89 87 62Z"/>
      <path fill="#442226" opacity=".75" d="M100 57L105 84 113 84 119 111 133 122 128 137 140 163 101 139 112 136 95 109 102 91Z"/>
      <path fill="#d18c49" opacity=".74" d="M123 83L134 112 146 117 153 108 147 141 153 145 151 163 134 148 128 133 137 127 122 112Z"/>
      <g ${gold} stroke-width=".9" opacity=".76"><path d="M4 196L36 166 47 135 58 136 73 90M70 121L79 102 87 98 95 63 103 49M116 92L110 104 120 137 119 146M64 157L70 128 78 114M47 186L57 155 69 147M141 132L137 145 155 174 165 177"/>
      <path class="vein" pathLength="1" stroke-width="1.8" d="M14 194L34 171 42 144 55 137 63 98 79 89 89 61 101 48 105 24"/></g>`
    return `<defs><linearGradient id="mm-stone" x2=".3" y2="1"><stop stop-color="#502419"/><stop offset=".63" stop-color="#975031"/><stop offset="1" stop-color="#f6b260"/></linearGradient></defs>
      ${disc(161,87,104)}
      <circle fill="#ffdc86" cx="162" cy="86" r="48"/>
      <g ${gold}><circle cx="162" cy="86" r="55"/><circle cx="162" cy="86" r="63" stroke-dasharray="1 4" opacity=".7"/>
      <path d="M162 11V36M157 25H167M-20 109H111M193 55H295M201 60H243" opacity=".75"/></g>
      <g fill="#a35831"><path d="M110 162L154 103 161 106 173 96 186 102 216 78 243 128 259 113 306 145V294H118Z"/>
      <path fill="#e89b4e" d="M161 106L172 95 186 101 216 78 209 98 192 104 183 117 177 106Z"/></g>
      <g transform="translate(112 50) scale(.82)" opacity=".83"><g class="farPeak">${peak}</g></g>
      <g class="highPeak">${peak}</g>
      <path fill="url(#mm-fog)" d="M-70 161Q-11 153 48 170T164 168Q232 144 306 161V270H-70Z"/>
      <g class="stoneCloud" ${gold} opacity=".75"><path d="M-40 158C-5 158 19 161 24 150S51 152 36 156Q24 157 31 151M25 158H121M126 158H148M125 174H280M162 170H212Q229 169 220 164Q212 161 212 168"/></g>
      <path fill="#472528" d="M-80 117L-7 101 13 121 22 142 31 149 37 171 60 182 72 198 84 193 109 208 119 206 166 225 198 211 225 213 242 199 276 187 336 137V350H-80Z"/>
      <path fill="#291f25" d="M-40 178L36 212 50 211 94 239 157 244 191 232 202 235 267 201 330 215V336H-40Z"/>
      <g ${gold}><path d="M-8 102L13 121 22 142 31 149 37 171 60 182 72 198 84 193 109 208 119 206 166 225M-15 187L36 212 50 211 94 239M162 244L192 232 202 235 267 201" opacity=".75"/>
      <path d="M46 24V41M46 133V164M46 144l-3 4 3 4 3-4Z"/></g>
      ${stars([[105,28],[46,37,3],[156,25,2]])}`
  }
  function book(){
    const leaf=`<path fill="url(#mm-page)" stroke="#ffe2a4" stroke-width=".9" d="M130 201Q92 176 34 193L23 166Q90 152 130 191Z"/>
      <g stroke="#926137" fill="none" opacity=".6"><path d="M44 169Q83 160 117 185M46 173Q82 164 111 184M48 177Q78 170 103 182M50 181Q73 175 94 181"/></g>`
    const pages=`<path d="M130 197Q113 183 35 200L22 181 14 187 32 215Q99 197 130 209" fill="#16243d" stroke="#d7a85f" stroke-width="2"/>
      <path fill="#db9d57" stroke="#ffe7a9" d="M130 206Q96 191 35 209L23 178Q77 159 130 198Z"/>
      <path fill="none" stroke="#9c603b" d="M32 202Q91 185 130 203M33 206Q79 190 112 198"/>
      ${repeat(4,i=>`<g transform="rotate(${i*6-6} 130 201)"><g class="leafPage" style="--n:${i}">${leaf}</g></g>`)}`
    return `<defs><linearGradient id="mm-page" x2=".92" y2=".15"><stop stop-color="#ffc576"/><stop offset=".57" stop-color="#fff4c9"/><stop offset="1" stop-color="#b77f47"/></linearGradient></defs>
      <g ${gold} opacity=".42">
      <path d="M-18 138L32 101 29 59 71 31 87 48M173 50L204 27 224 42 233 96 285 120M19 230H89M171 230H241"/>
      <path d="M31 105Q130 12 229 105M33 116Q130 29 227 116" stroke-dasharray="1 4"/>
      <path d="M48 34H84M176 34H212"/></g>
      ${stars([[29,59],[71,31],[205,27],[224,42,3],[232,96,3],[32,101,3],[56,75,2],[180,98],[85,103,3],[130,230,6],[71,122],[197,119,3]])}
      ${disc(130,147,118)}
      <g class="mindRays" ${gold}>
      ${repeat(17,i=>`<path d="M130 189V${[113,94,65,80][i%4]}" transform="rotate(${(i-8)*6} 130 189)" stroke-width="${i%2 ? .5 : 1}" opacity="${i%3 ? .35 : .8}"/>`)}
      </g>
      <g class="mindOpen">${pages}<g transform="translate(260 0) scale(-1 1)">${pages}</g></g>
      <g class="mindStar">
        ${disc(130,108,65)}
        <g ${gold} stroke-width=".8"><path d="M130 61L163 108 130 155 97 108Z"/><circle cx="130" cy="108" r="27" stroke-dasharray="1 3"/>
        <path d="M130 63V154M84 108H176M110 88L150 128M110 128L150 88"/></g>
        ${spark(130,108,24)}
      </g>
      ${stars([[87,144],[104,136,2],[161,150],[185,134,3],[70,215,2],[228,65,2]])}`
  }
  function breath(){
    const stream=`<path d="M19 154C-3 74 75 12 161 35S263 151 221 203C256 120 208 59 144 53S34 99 19 154Z" fill="url(#mm-silk)"/>
      <g ${gold}>
        <path d="M19 154C-3 74 75 12 161 35S263 151 221 203"/>
        <path d="M23 137C27 80 83 34 153 48S247 138 224 192" stroke-width=".65"/>
        <path d="M31 86C66 26 150 9 204 56" stroke-dasharray="1 5"/>
        <path d="M19 154C36 59 157 10 214 102" opacity=".65"/>
      </g>
      <circle cx="91" cy="38" r="5" fill="#fff4c4"/>${spark(188,47,6)}`
    return `<defs><linearGradient id="mm-silk" x2="1" y2=".4"><stop stop-color="#c0ffdd" stop-opacity=".1"/><stop offset=".54" stop-color="#b7feda"/><stop offset="1" stop-color="#a9ffed" stop-opacity=".04"/></linearGradient>
      <radialGradient id="mm-pearl" cx=".35" cy=".26" r=".8"><stop stop-color="#5cc9ad"/><stop offset=".7" stop-color="#0d5e55"/><stop offset="1" stop-color="#58b89a"/></radialGradient></defs>
      ${disc(130,130,149)}
      <g ${gold} opacity=".65"><circle cx="130" cy="130" r="109" stroke-dasharray="2 6"/>
        <path d="M-33 57Q27 9 77 25M194 230Q243 245 324 171" stroke-width="2"/>
        <path d="M-30 50Q23 0 86 21M189 235Q252 248 304 200"/>
      </g>
      <g class="currents">${stream}<g transform="rotate(180 130 130)">${stream}</g></g>
      <g class="vortex" ${gold} stroke-width="1.4">
        ${repeat(3,i=>`<g transform="rotate(${i*120} 130 130)"><path d="M38 113C58 33 147 34 180 85C131 40 68 70 50 139" fill="url(#mm-silk)"/><circle cx="38" cy="113" r="3" fill="#beffdc"/></g>`)}
      </g>
      <g class="pearl"><circle cx="130" cy="130" r="60" fill="url(#mm-pearl)" stroke="#b6fbd5"/>
        <circle cx="130" cy="130" r="53" ${gold} stroke-dasharray="1 3"/>
        <path d="M88 101Q111 66 153 82" fill="none" stroke="#e2ffd9" stroke-width="3" stroke-linecap="round" opacity=".6"/>
      </g>
      ${stars([[51,33],[207,201],[220,182,2],[166,180,3],[79,119,3],[130,166,5],[19,175],[240,60]])}`
  }
  function bamboo(){
    const blade='<path d="M0 0Q16-13 55-4Q22-3 0 0Z" fill="currentColor"/>'
    const spray=`<path d="M0 0Q42-24 93-15" fill="none" stroke="currentColor" stroke-width="1.6"/>`+
      repeat(8,i=>`<g transform="translate(${i*10} ${-i*(5-i*.38)}) rotate(${[59,36,-52,74,-28,31,-15,18][i]}) scale(${1-i*.056})">${blade}</g>`)
    const stalk=`<path stroke="currentColor" stroke-width="10" d="M0-60V0M0 3V75M0 78V141M0 144V211M0 214V320"/>
      ${repeat(4,i=>`<path d="M-6 ${[1,76,142,212][i]}l12 -1" stroke="#c9c678" opacity=".8"/>`)}`
    return `<g color="#b1c782" opacity=".33"><g transform="translate(58) rotate(-5)">${stalk}</g><g transform="translate(76) rotate(-14)">${stalk}</g><g transform="translate(150) rotate(9)">${stalk}</g></g>
      ${disc(142,110,124)}
      <circle cx="149" cy="105" r="67" fill="#e7d993" opacity=".8"/>
      <circle cx="149" cy="105" r="74" ${gold} stroke-dasharray="47 6 1 5"/>
      <g color="#0c382f"><g transform="translate(29) rotate(7)">${stalk}</g><g transform="translate(250) rotate(14)">${stalk}</g>
        <g transform="translate(236 77) scale(-.85 .9)">${spray}</g><g transform="translate(12 142) rotate(-66)">${spray}</g>
        <g transform="translate(33 42) rotate(-9) scale(.9)">${spray}</g><g transform="translate(-18 199) rotate(31)">${spray}</g>
      </g>
      <g class="wind" ${gold}>
        <path pathLength="1" d="M-50 214Q57 219 146 110M-14 236Q93 202 154 120M42 246Q106 194 123 161M-9 187Q58 182 112 135"/>
      </g>
      <g class="swallow">
        <path fill="#12292b" stroke="#fee4a2" stroke-width="1.1" d="M79 172L122 123Q126 111 110 96L96 85L111 87L87 73Q133 77 151 101Q159 89 173 96L185 92L175 102Q174 113 162 118Q164 147 143 176L146 156L136 169Q147 130 129 132L72 158L115 132Z"/>
        <path fill="#fff4c7" d="M127 123Q154 120 169 102Q161 123 127 123Z"/>
        <path fill="#e59048" d="M164 107Q169 108 174 102L166 112Z"/>
        <circle cx="170" cy="99" r="1.4" fill="#ffedb8"/>
        <path d="M100 77Q131 86 144 104M151 124Q156 136 147 156" ${gold} opacity=".6"/>
      </g>
      ${repeat(4,i=>`<g transform="translate(${[120,49,152,193][i]} ${[203,135,22,65][i]})"><g class="drift" style="--n:${i}"><g transform="rotate(${[-42,28,16,-38][i]}) scale(.7)" color="#fff2a5">${blade}</g></g></g>`)}
      <g transform="translate(253 239) scale(-.93 .86)" color="#132f26">${spray}</g>
      ${stars([[169,68],[109,111,2],[65,155,4],[89,202],[205,137,3]])}`
  }
  function lotus(){
    const petals=(n,step,h,fill)=>repeat(n,i=>{
      const order=Math.abs(i-(n-1)/2)
      const a=(i-(n-1)/2)*step
      return `<g transform="translate(130 187)"><g class="petal" style="--turn:${a}deg;--n:${order}" transform="rotate(${a})">
        <g transform="scale(${h})"><path d="M0 0Q-39-34 0-84Q39-34 0 0Z" fill="url(#mm-${fill})" stroke="#ffde9a" stroke-width="1.35"/>
        <path d="M0 0Q-13-32 0-75Q12-32 0 0Z" ${gold} opacity=".72"/></g></g></g>`
    })
    return `<defs><linearGradient id="mm-blush" x2=".08" y2="1"><stop stop-color="#ffc6b5"/><stop offset=".42" stop-color="#b16590"/><stop offset="1" stop-color="#462549"/></linearGradient>
      <linearGradient id="mm-plum" x2="0" y2="1"><stop stop-color="#ffdca7"/><stop offset=".5" stop-color="#965077"/><stop offset="1" stop-color="#412142"/></linearGradient></defs>
      ${disc(130,88,122)}
      <g class="moonSoul"><circle cx="130" cy="86" r="62" stroke="#fce4a6" fill="#ecc9df" fill-opacity=".18"/>
      <g ${gold}><circle cx="130" cy="86" r="55" stroke-dasharray="1 4"/><path d="M130 3V30M127 18l3-5 3 5-3 6ZM61 86H85M175 86H199"/></g></g>
      ${haze}
      <g ${gold} stroke-width="1.3">${repeat(4,i=>`<ellipse class="ripple" style="--n:${i}" cx="130" cy="192" rx="${49+i*29}" ry="${9+i*10}" opacity="${.96-i*.16}"/>`)}</g>
      ${petals(7,22,1,'blush')}${petals(6,34,.79,'plum')}${petals(5,41,.52,'blush')}
      ${disc(130,185,37)}
      <g ${gold}><path d="M130 194V234M117 201H143M121 208H139M110 214H150" opacity=".76"/></g>
      ${stars([[130,193,8],[130,223,4],[54,64],[208,87],[98,35,3],[227,138],[39,114,3],[130,44,5]])}`
  }
  const scenes={
    根骨:['bone',mountain,46,74,true],
    悟性:['mind',book,130,44],
    气感:['breath',breath,130,142],
    机敏:['speed',bamboo,205,167,true],
    神魂:['soul',lotus,130,85]
  }
  let serial=0
  function landscape(parent,dim){
    const [,art,x,y,vertical]=scenes[dim]
    const caption=vertical?dim.split('').map((word,i)=>`<tspan x="${x}" y="${y+37*i}">${word}</tspan>`).join(''):dim
    // 内联画稿只含固定路径与解析器确认的五维名。并排查看时每幅独立引用渐变。
    const id='marrow'+(++serial)+'-'
    parent.innerHTML=(`<svg class="marrow-scene" viewBox="0 0 260 260" aria-hidden="true">
      <defs>
        <radialGradient id="mm-lamp"><stop stop-color="#fff5b4" stop-opacity=".84"/><stop offset=".53" stop-color="#ffcf68" stop-opacity=".27"/><stop offset="1" stop-color="#e6b85e" stop-opacity="0"/></radialGradient>
        <linearGradient id="mm-fog" x2="0" y2="1"><stop stop-color="#fff2d3" stop-opacity=".46"/><stop offset=".36" stop-color="#90524b" stop-opacity=".07"/></linearGradient>
      </defs>
      ${art()}
      <text class="dimension" x="${x}" y="${y}" text-anchor="middle">${caption}</text>
    </svg>`).replaceAll('mm-',id)
    parent.setAttribute('role','img')
    parent.setAttribute('aria-label',dim)
  }
  function render({panel,pill}){
    const card=document.createElement('section')
    card.className='marrow'
    const {标题,变化=[]}=panel.data
    card.setAttribute('aria-label',标题)
    const x=parse(变化)
    if(!x){
      card.classList.add('fragment')
      add(card,'h2','',标题)
      for(const line of 变化)add(card,'p','',line)
      return card
    }
    const head=add(card,'div','dose')
    add(head,'span','bottle').innerHTML=RemakeIcons.icon(pill?.名称===x.name?pill:{类型:'消耗品',形式:'丹药',名称:x.name},{size:42})
    add(head,'h2','',x.name)
    add(head,'span','stock','服用 1 枚　余 '+x.stock+' 枚')
    const art=add(card,'div','medallion')
    card.dataset.aspect=scenes[x.dim][0]
    landscape(art,x.dim)
    const body=add(card,'div','efficacy')
    const numbers=add(body,'div','values')
    add(numbers,'span','prior',x.before)
    add(numbers,'span','direction','→')
    add(numbers,'strong','current',x.after)
    add(numbers,'span','gain','+'+x.gain)
    const scale=add(body,'div','beads')
    scale.setAttribute('aria-hidden','true')
    scale.style.setProperty('--cap',x.cap)
    for(let i=0;i<x.cap;i++){
      const dot=add(scale,'i',i<x.before?'filled':i<x.after?'lit':'')
      if(i>=x.before&&i<x.after)dot.style.setProperty('--delay',(.38+(i-x.before)*Math.min(.14,1.1/x.gain))+'s')
    }
    const note=add(body,'div','potency')
    add(note,'span','','药力 '+x.power)
    add(note,'span','', (x.after===x.cap?'已达':'')+'洗髓上限 '+x.cap)
    if(x.power>x.gain)add(body,'div','reason','触及上限，实得 '+x.gain+' 点')
    const foot=add(card,'div','spent')
    add(foot,'span','','本境洗髓机会已用')
    add(foot,'small','','五维共用一次')
    if(变化.length>3){
      const toggle=add(card,'button','context','服后状态')
      const more=add(card,'div','state')
      more.hidden=true
      toggle.setAttribute('aria-expanded','false')
      toggle.onclick=()=>{
        more.hidden=!more.hidden
        toggle.setAttribute('aria-expanded',String(!more.hidden))
      }
      for(const line of 变化.slice(3))add(more,'p','',line)
    }
    return card
  }
  return {parse,render}
})()
