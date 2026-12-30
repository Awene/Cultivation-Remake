// 只读当前候选的公开回执。编号行动的耗时与收益由正文原位显示。
function drawEnding(panels){
  const $=id=>document.getElementById(id)
  const data=panels.end?.data
  const effects=[],notices=[]
  for(const line of data?.变化??[]){
    if(typeof line!=='string'||!line.trim())continue
    const expired=line.match(/^委托「(.+)」逾期，未发奖。$/)
    if(!expired){
      effects.push(changeRow(line))
      continue
    }
    const row=document.createElement('li')
    const stamp=document.createElement('span')
    stamp.className='stamp'
    stamp.textContent='逾期'
    const title=document.createElement('span')
    title.textContent='委托「'+expired[1]+'」'
    const outcome=document.createElement('span')
    outcome.className='outcome'
    outcome.textContent='未发放奖励'
    row.append(stamp,title,outcome)
    notices.push(row)
  }
  $('effects').replaceChildren(...effects)
  $('effects').hidden=!effects.length
  $('notices').replaceChildren(...notices)
  $('notices').hidden=!notices.length

  // 普通跨时辰有经过时间。单独追加的逾期回执也有时地，但没有经过时间。
  const elapsed=data?.经过时间
  $('closingTime').hidden=!elapsed
  if(elapsed){
    const {date,hour}=splitTime(data.时间??'')
    const start=splitTime(panels.start?.data?.时间??'')
    const changedDay=Boolean(start.date&&date&&date!==start.date)
    $('closingDay').hidden=!changedDay
    $('closingDay').textContent=changedDay?date.replace(/^修仙历\d+年/,''):''
    $('closingHour').textContent=hour
    $('closingTime').dataset.sky=/^[戌亥子丑寅]时$/.test(hour)?'night':'day'
    $('elapsed').textContent='历时 '+elapsed
  }
  $('ending').hidden=!elapsed&&!effects.length&&!notices.length
}
