// 沿用旧卡各分类的图意。直接画在按钮里，酒馆主题和离线试阅不用另载图标字体。
const heart='M12 21 3.6 12.4C-1 6 7 0 12 6.4 17 0 25 6 20.4 12.4Z'
const pair='M12 7.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M2 20v-1a7 6 0 0 1 14 0v1ZM16 5a3 3 0 0 1 0 6m2 3q4 1 4 6h-3'
const compass='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 16l2.5-5.5L16 8l-2.5 5.5Z'
const crossed='M4 3v4M2 5h4m14 12v4m-2-2h4M1 13h9l-3-3m3 3-3 3m16-5h-9l3-3m-3 3 3 3'
const linked='M11 10a5 5 0 1 1-10 0 5 5 0 1 1 10 0m12 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0M6 15v7m-3-3h6m9-4v7m-3-3h6'
export const replyPaths={
  daily:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M7 6C8.5 4 5.5 4 7 2m5 4c1.5-2-1.5-2 0-4M2 22h17',
  exploration:'M2 21V11a10 10 0 0 1 20 0v10h-5V11a5 5 0 0 0-10 0v10ZM2 16h5m10 0h5M2 11h5m10 0h5M5 4l4 3m6 0 4-3M12 1v5m0 7v8',
  detail:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6M6 10h8m-4-4v8',
  nsfw:'M12 22C4 22 1 15 6 8l2 4c4-3 1-7 5-11 1 6 8 7 7 14-.5 4-4 7-8 7Zm0 0c-5-2 0-6 1-9 0 3 5 6-1 9',
  custom:'M4 12h16M12 4v16',
  actors:pair,
  cultivation:'M1 20l7-12 4 6 4-10 7 16ZM6 12l2 2 2-2m4-2 2 2 2-2M7 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  amusement:'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2ZM7 7h.2M17 7h.2M7 17h.2M17 17h.2M12 12h.2',
  town:'M1 21h22M3 21V8h5m0 13V3h9v18m0-12h4v12M11 7h3m-3 4h3m-3 4h3',
  social:pair,
  courtship:'M10 19 4 13C-1 6 7 1 12 7c5-6 12-1 9 5m-9 5 3 3 7-7',
  face_slapping:'M14 2 3 14h8l-1 8 11-13h-8Z',
  arts:'M12 22a10 10 0 1 1 10-11c0 7-10 1-8 7q2 4-2 4ZM6 12h.3M9 7h.3M14 6h.3M18 10h.3',
  dating:'M10 19 4 13C-1 6 7 1 12 7c5-6 12-1 9 5m-7 5h8m-4-4v8',
  group_dating:'M2 10l10-8 10 8m-13 3a2 2 0 1 1-4 0 2 2 0 1 1 4 0m10 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0M2 21a5 4 0 0 1 10 0 5 4 0 0 1 10 0',
  reverse_romance:heart,romantic_rivalry:crossed,
  expedition:compass,
  flora:'M12 21v-6Q3 16 2 7q9-1 10 8Zm0 0v-9q0-9 10-9-1 9-10 9',
  minerals:'M2 9l5-6h10l5 6-10 13ZM2 9h20M7 9l5-6 5 6-5 13Z',
  beasts:'M12 11c4 0 10 9 5 10l-5-1-5 1c-5-1 1-10 5-10ZM5 10a1.6 2 0 1 1-3.2 0 1.6 2 0 1 1 3.2 0m17 0a1.6 2 0 1 1-3.2 0 1.6 2 0 1 1 3.2 0M10 5a1.6 2 0 1 1-3.2 0 1.6 2 0 1 1 3.2 0m7 0a1.6 2 0 1 1-3.2 0 1.6 2 0 1 1 3.2 0',
  ruins:'M12 2v2M3 10h18M5 10a7 6 0 0 1 14 0M5 13v5m5-5v5m4-5v5m5-5v5M2 21h20',
  inheritance:'M4 17V6a3 3 0 0 1 3-3h13q3 0 3 5h-5M20 3q-2 0-2 3v13q0 2-2 2H5q-3 0-3-4h12q0 4 2 4M8 8h6m-6 4h4',
  wonders:'M2 4h20v16H2ZM2 18l6-7 4 4 4-5 6 7M14 8h.2',
  fellow_explorers:pair,
  hazards:'M2 20 12 3l10 17ZM12 9v4m0 3.5v.3',
  touching:'M8 14V5a1.5 1.5 0 0 1 3 0v6c5-2 10 1 9 6l-1 4H9l-6-7q-1-3 2-2Z',
  being_touched:'M8 12V4m4 7V2m4 10V4m4 4v6q0 8-7 8c-5 0-5-3-10-8q-2-4 2-3l3 3M2 5h3M3.5 3.5v3',
  undressing:'M8 3q4 6 8 0l7 4-3 5-2-1v10H6V11l-2 1-3-5Z',
  toys:'M2 19 16 5l3 3L5 22ZM12 9l3 3M5 3v6m-3-3h6m11 8v6m-3-3h6',
  poses:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M3 10l9 1 9-1M12 11v4l-5 7m5-7 5 7',
  advanced_poses:crossed,
  service:'M12 12 8 8c-4-5 2-7 4-4 2-3 8-1 4 4ZM2 15h11q3 0 2 3l6-3q2-1 1 2l-8 5-12-3m13-1H9',
  dirty_talk:'M15 3H2v10h3v4l5-4h5ZM18 8h4v10h-3v4l-6-4h-3',
  sm:'M10 13a5 5 0 0 1 0-7l3-3a5 5 0 0 1 7 7l-2 2m-4-1a5 5 0 0 1 0 7l-3 3a5 5 0 0 1-7-7l2-2',
  finish:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0m-5 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.1',
  mmf_watch:'M1 12Q12-4 23 12 12 28 1 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  mmf_participate:crossed,ffm:linked,yuri:linked,
  aftercare:'M8 11Q8 4 16 2q-3 8 6 10l-3 3M5 21a4 4 0 1 1 0-8q5-6 9 1a3.5 3.5 0 0 1 0 7Z',
  declaration:'M12 2 3 5c0 10 4 14 9 17 5-3 9-7 9-17ZM12 2v20',
  camera:'M2 5h13v14H2Zm13 5 7-4v12l-7-4',
  narration:'M4 19C5 9 10 2 22 2c0 12-7 17-17 17M2 22 16 8m-6 6h6',
  liveliness:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 10q1-3 3 0m4 0q1-3 3 0m-10 4q5 9 10 0Z'
}

export function replyIcon(doc,id){
  const ns='http://www.w3.org/2000/svg'
  const svg=doc.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path=doc.createElementNS(ns,'path')
  path.setAttribute('d',replyPaths[id]||replyPaths.inheritance)
  svg.append(path)
  return svg
}
