import { 时刻文本, 时长文本 } from '../lib/growth/clock.mjs'
import { 地点文本 as location } from '../lib/growth/scene.mjs'

// 只读投影，按已结算的动作边界装配。与酒馆渲染共用地点、时刻和面板号。
const clock = time => 时刻文本(time)+(time.秒 ? '过'+时长文本(time.秒) : '')
const site = place => [place.节点,place.具体地点].join('/')

export function writerTimeline(world,initial,final,frames,refs) {
  const seen = new Set()
  const detail = new Set(refs.locations)
  const visited = new Set()
  function describe(place) {
    const id=place.节点
    const {node}=world.tools.getLocation({nodeId:id,mode:'writer'})
    if (!node || node.isPlaceholder) return []
    visited.add(id)
    const lines=[]
    if (!seen.has(id)) {
      seen.add(id)
      if (detail.has(id)) lines.push(node.overview || node.brief,node.rules)
      else lines.push(node.brief)
    }
    const landmark=node.landmarks?.find(l=>l.name===place.具体地点)
    if (landmark && !seen.has(site(place))) {
      seen.add(site(place))
      lines.push(landmark.desc)
    }
    return lines.filter(Boolean)
  }
  const start = [clock(initial.时间)+' · '+location(initial.地点),initial.天气,...describe(initial.地点)].filter(Boolean)
  let previous=initial.地点
  const byPanel=new Map()
  for (const {panelId,result,facts} of frames) {
    const time=result.时间
    const place=result.地点??previous
    const moved=site(place)!==site(previous)
    const at=[result.elapsedSeconds ? '经过'+时长文本(result.elapsedSeconds) : '即时',clock(time)]
    if (moved) at.push(location(place))
    byPanel.set(panelId,{at:at.join(' · '),details:[...(moved?describe(place):[]),...facts]})
    previous=place
  }
  return { start, byPanel, visited, end:clock(final.时间)+' · '+location(final.地点) }
}
