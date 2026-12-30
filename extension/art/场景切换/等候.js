// 场景切换和楼末试阅共用等候分隔线，模板仅含固定图形。
document.getElementById('waiting').innerHTML=`
  <div class="passage">
    <span id="startHour"></span>
    <svg viewBox="0 0 86 34" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">
      <defs>
        <clipPath id="horizon"><rect width="86" height="24"/></clipPath>
        <radialGradient id="sunlight"><stop stop-color="#f3b23f" stop-opacity=".62"/><stop offset="1" stop-color="#f3b23f" stop-opacity="0"/></radialGradient>
      </defs>
      <path d="M12 24Q43 -7 74 24" stroke-dasharray="1 4" opacity=".75"/>
      <g clip-path="url(#horizon)" stroke="none">
        <g class="sweep morning"><g class="rise">
          <circle r="13" fill="url(#sunlight)"/>
          <circle r="6.5" fill="#c2472c"/>
        </g></g>
        <g class="sweep evening"><g class="rise">
          <path d="M3 -7A7.6 7.6 0 1 0 7 4A8 8 0 0 1 3 -7" fill="var(--moonlight)"/>
          <path d="M9 -7l.8 2.2L12 -4l-2.2.8L9 -1l-.8-2.2L6 -4l2.2-.8Z" fill="var(--moonlight)"/>
        </g></g>
      </g>
      <path d="M1 24H85L80 21M26 28h16M47 28h14M36 32h17"/>
    </svg>
    <strong id="endHour"></strong>
  </div>`

function splitTime(value){
  const stamp=value.match(/^(.*?)([子丑寅卯辰巳午未申酉戌亥])时$/)
  return stamp?{date:stamp[1],hour:stamp[2]+'时'}:{date:value,hour:''}
}

function showWaiting(from,to,merged=false){
  const start=splitTime(from),end=splitTime(to)
  const crossDay=start.date!==end.date
  const shortDay=merged&&start.date.split('月')[0]===end.date.split('月')[0]
  const prefix=shortDay?/^.*月/:/^修仙历\d+年/
  const label=t=>(crossDay?t.date.replace(prefix,''):'')+t.hour
  document.getElementById('waiting').classList.toggle('overnight',crossDay)
  document.getElementById('startHour').textContent=label(start)
  document.getElementById('endHour').textContent=label(end)
}

function changeRow(line){
  const row=document.createElement('span')
  const m=line.match(/^(气血|灵气) ([+-][\d.]+)$/)
  if(m){
    const value=document.createElement('b')
    value.className=m[2].startsWith('-')?'loss':'gain'
    value.textContent=m[2]
    row.append(m[1]+' ',value)
  }else row.textContent=line
  return row
}
