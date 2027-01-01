// 楼内判定只展示当时公开的摘要和明细。缺项或旧格式不反算分数，也不查人物当前值。
export function inlineCheck(data, escape) {
  const [summary, ...rows] = Array.isArray(data.变化) ? data.变化.map(String) : []
  if (!summary) return ''
  const result = summary.match(/进行(.+?)，(大成功|大失败|成功|失败)。/)
  const title = result?.[1] || data.标题 || '非战斗判定'
  const grade = result?.[2]
  const score = rows.find(row => row.includes('，合计 '))?.match(/，合计 (-?[\d.]+)$/)?.[1]
  const goal = rows.map(row => row.match(/ ([\d.]+)，差值 -?[\d.]+$/) || row.match(/总门槛 ([\d.]+)$/)).find(Boolean)?.[1]
  const growth = rows.find(row => / \+\d+（[\d.]+ → [\d.]+）/.test(row))?.split('（')[0]
  const chips = [
    score && '<span>合计 <b>'+escape(score)+'</b></span>',
    goal && '<span>门槛 <b>'+escape(goal)+'</b></span>',
    growth && '<span data-cr="earn">'+escape(growth)+'</span>'
  ].filter(Boolean).join('')
  const where = [data.时间, data.地点, data.天气].filter(Boolean).map(escape).join('　')
  // TT 清理消息时会重命名 class。用同一组 data 属性兼容原生格式化和结算后的直接挂载。
  return '<details data-cr-check="'+(grade?.endsWith('失败')?'miss':'normal')+'">'+
    '<summary><span data-cr="seal">'+escape(grade||'判定')+'</span>'+
    '<span data-cr="what"><span data-cr="caption">非战斗判定</span><span data-cr="title">'+escape(title)+'</span></span>'+
    (chips?'<span data-cr="counts">'+chips+'</span>':'')+
    '<span data-cr="fold" aria-hidden="true"></span></summary>'+
    '<div data-cr="body"><div data-cr="result">'+escape(summary)+'</div>'+
    rows.map(text=>'<div>'+escape(text)+'</div>').join('')+
    (where?'<div data-cr="when">'+where+'</div>':'')+'</div></details>'
}

// TT 的批量载入、滚动重挂也会在清理 HTML 前执行 AFTER_MARKDOWN。
// 只替换原标记，结算后手动渲染传入的是 REMAKEPANEL…SLOT，不会重复生成。
export function formatChecks(html, panels, escape) {
  const placed = new Set()
  return html.replace(/<panel\s+id=["'](\d+)["']\s*\/?>/gi, (tag, id) => {
    const panel = panels[id]
    if (panel?.type !== 'noncombat' || !panel.data) return tag
    if (placed.has(id)) return ''
    placed.add(id)
    return inlineCheck(panel.data, escape) || tag
  })
}
