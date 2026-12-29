// 两份本地试阅共用一幅横卷。模板为固定画稿，地点、地志和天气只写入文本节点。
function mountBanner(onPageChange, onImageError, root=document){
  const $=id=>root.getElementById(id)
  $('banner').innerHTML=`
    <div id="land" aria-hidden="true"><img id="art" hidden alt=""></div>
    <canvas aria-hidden="true" id="air"></canvas>
    <div id="pages" role="tablist" aria-label="时地与地志" aria-orientation="vertical" hidden>
      <button id="timeTab" type="button" role="tab" aria-controls="timePane" aria-selected="true">时地</button>
      <button id="loreTab" type="button" role="tab" aria-controls="gazetteer" aria-selected="false" tabindex="-1">地志</button>
    </div>
    <div class="heading" id="timePane">
      <div class="dial" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <defs>
            <clipPath id="lens"><circle cx="50" cy="50" r="43.4"/></clipPath>
            <linearGradient id="gilt" x2=".9" y2=".65">
              <stop stop-color="#82572e"/><stop offset=".28" stop-color="#d5af6d"/>
              <stop offset=".6" stop-color="#937043"/><stop offset="1" stop-color="#c39d62"/>
            </linearGradient>
            <linearGradient id="skyWash" x2="0" y2="1">
              <stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--sky)" stop-opacity="0"/>
            </linearGradient>
            <radialGradient id="aureole">
              <stop stop-color="#fff7cc"/><stop offset="1" stop-color="#fff3be" stop-opacity="0"/>
            </radialGradient>
            <path id="petal" fill="#ed6575" d="M0 0Q-3 -1 -1 -5L0 -4L1 -5Q3 -2 0 0Z"/>
            <path id="leaf" fill="#bb3e1d" d="M0 0L-3 -2L-1.5 -2L-2 -4L-.6 -3L0 -6L1 -3L2.5 -4L1.7 -2L3 -2Z"/>
            <g id="firefly">
              <circle r="5" fill="url(#aureole)"/>
              <circle r="1.25" fill="#fffbc4" stroke="#edb94b" stroke-width=".45"/>
            </g>
            <circle id="flake" r="1.23" fill="#fff" stroke="#b9cbe3" stroke-width=".28"/>
            <path id="finial" d="M45 3.6L47 3.6L50 1L53 3.6L55 3.6L53 4L50 6L47 4Z"/>
          </defs>
          <g clip-path="url(#lens)">
            <image class="almanac" href="../楼首时地/四时山水.png" width="178" height="178"/>
            <rect class="sky-wash" width="100" height="82" fill="url(#skyWash)"/>
            <g id="orb">
              <circle class="glow" r="17" fill="url(#aureole)"/>
              <circle id="sun" r="7.2"/>
              <path id="moon" d="M3 -8A8.6 8.6 0 1 0 8 4A8.7 8.7 0 0 1 3 -8"/>
            </g>
            <g class="wisps" fill="none" stroke="#fffaf0" stroke-linecap="round">
              <path d="M20 39H46M30 36.5H54M56 34H64M61 39H81" stroke-width=".7"/>
              <path d="M36 72Q51 69 72 71T100 71M45 75H63" stroke-width="1.3"/>
            </g>
            <g class="drift">
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
              <g class="mote"><use/></g>
            </g>
          </g>
          <g fill="none" stroke="url(#gilt)">
            <circle cx="50" cy="50" r="43.6" stroke-width="1.3"/>
            <circle cx="50" cy="50" r="47.6" stroke-width=".85"/>
            <circle cx="50" cy="50" r="45.7" stroke-width="2.6" stroke-dasharray=".8 23.13"/>
          </g>
          <g fill="url(#gilt)">
            <use href="#finial"/><use href="#finial" transform="rotate(90 50 50)"/>
            <use href="#finial" transform="rotate(270 50 50)"/>
          </g>
        </svg>
      </div>
      <div class="place">
        <div id="region"></div>
        <h2 id="where"></h2>
        <div class="when"><span id="date"></span><strong id="hour"></strong><span id="weather"></span></div>
      </div>
    </div>
    <section id="gazetteer" role="tabpanel" hidden aria-labelledby="loreTab">
      <h3 id="nodeName"></h3>
      <p id="intro" tabindex="0"></p>
    </section>`
  const catalog=new Map(Object.values(window.FANJIE_LORE?.nodes??{}).map(n=>[n.id,n]))
  const animate=atmosphere($('air'))
  let open=false,displayed='',badId=''
  // 翻签只更换卷内文字，保留插图和天候动效的当前状态。
  function showPage(readLore,notify=true){
    open=Boolean(readLore)&&!$('pages').hidden
    const current=open?$('loreTab'):$('timeTab')
    for(const tab of $('pages').children){
      tab.setAttribute('aria-selected',String(tab===current))
      tab.tabIndex=tab===current?0:-1
    }
    $('banner').classList.toggle('reading',open)
    if(!open)$('intro').scrollTop=0
    $('gazetteer').hidden=!open
    if(notify)onPageChange(open)
  }
  $('timeTab').onclick=()=>showPage(false)
  $('loreTab').onclick=()=>showPage(true)
  new ResizeObserver(()=>{
    const vertical=getComputedStyle($('pages')).flexDirection==='column'
    $('pages').setAttribute('aria-orientation',vertical?'vertical':'horizontal')
  }).observe($('pages'))
  $('pages').onkeydown=e=>{
    const vertical=$('pages').getAttribute('aria-orientation')==='vertical'
    const arrows=vertical?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight']
    if(arrows.includes(e.key))showPage(!open)
    else if(e.key==='Home'||e.key==='End')showPage(e.key==='End')
    else return
    e.preventDefault()
    $(open?'loreTab':'timeTab').focus({preventScroll:true})
  }
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&open&&!$('banner').hidden){showPage(false);$('timeTab').focus({preventScroll:true})}
  })

  function fitLandscape(){
    const source=$('art').naturalWidth
    if(source)$('land').style.setProperty('--art-width',source/Math.max(1,devicePixelRatio)+'px')
  }
  $('art').addEventListener('load',fitLandscape)
  window.addEventListener('resize',fitLandscape)
  return function draw({id,name,region,place,date,hour,month,weather,compact=false,paused,readLore}){
    const forecast=readWeather(weather)
    const entry=compact?null:catalog.get(id)
    const match=Boolean(entry&&entry.name===name&&entry.text?.trim()&&entry.art&&id!==badId)
    const moment=linkSky(month,hour,forecast,$('banner'))
    $('banner').querySelector('.dial').dataset.season=moment.season
    $('banner').classList.toggle('compact',compact)
    $('region').textContent=region
    $('where').textContent=place
    $('date').textContent=date
    $('hour').textContent='子丑寅卯辰巳午未申酉戌亥'[hour]+'时'
    $('weather').textContent=weather
    $('weather').hidden=!weather
    $('pages').hidden=!match
    if(match){
      $('timePane').setAttribute('role','tabpanel')
      $('timePane').setAttribute('aria-labelledby','timeTab')
    }else{
      $('timePane').removeAttribute('role')
      $('timePane').removeAttribute('aria-labelledby')
    }
    if(displayed!==(match?id:'')){
      displayed=match?id:''
      $('land').style.removeProperty('--landscape')
      $('land').style.removeProperty('--art-width')
      $('art').removeAttribute('src')
      $('intro').textContent=''
      $('nodeName').textContent=''
      if(match){
        const file='../../../map/'+entry.art
        $('art').onerror=()=>{if(displayed===id){badId=id;onImageError()}}
        $('art').src=file
        $('land').style.setProperty('--landscape','url("'+file+'")')
        $('nodeName').textContent=entry.name+'地志'
        $('intro').textContent=entry.text
      }
    }
    animate({...forecast,...moment},paused)
    showPage(readLore,false)
    return {forecast,moment,match,open}
  }
}
