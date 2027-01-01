// 只从分支读取器验过的正文构造章节。存档仅在章末保存模型返回的短文与来源标记。
import { 大境界 } from '../balance/prices.mjs'
import { hashText, parseInlineProfiles } from '../settlement/mvu-commit.mjs'

export const CHAPTER_FLOORS=12, CHAPTER_CHARS=12000, VOLUME_CHAPTERS=15, MAX_OUTLINES=15

export function chapterPosition(stat) {
  return {era:stat?.人物?.[stat.玩家名??'沈青舟']?.修炼进度?.大境界,world:stat?.地点?.世界,year:stat?.时间?.年}
}

function sealReason(before,after) {
  if (before.world && after.world && before.world!==after.world) return '跨界'
  const from=大境界.indexOf(before.era)
  if (from>=0 && 大境界.indexOf(after.era)>from) return '大境界突破'
  return ''
}

const lengths=new WeakMap()
function prose(msg) {
  return parseInlineProfiles(msg.mes).cleanProse.replace(/<(?:panel|story_end)\b[^>]*>/gi,'').trim()
}
function size(msg) {
  const old=lengths.get(msg)
  if (old?.text===msg.mes) return old.size
  const size=prose(msg).replace(/\s/g,'').length
  lengths.set(msg,{text:msg.mes,size})
  return size
}

const short=(s,max)=>typeof s==='string' && s.trim() && s.length<=max && !/[<>\r\n]/.test(s)
const valid=(s,max)=>short(s?.title,24) && short(s?.summary,max)
const outline=({title,summary})=>({title:title.trim(),summary:summary.trim()})

// 生成端和读档端共用白名单。卷号、楼号、触发原因均由本地确定。
export function chapterRecord(job,answer) {
  const {chapter,volume,past}=answer ?? {}
  if (!valid(chapter,200) || !Array.isArray(chapter.keywords) || chapter.keywords.length<1 ||
      chapter.keywords.length>6 || chapter.keywords.some(k=>!short(k,16)) ||
      (job.seal && !valid(volume,300)) || (job.fold && !short(past,300))) return null
  return {
    source:job.source,
    chapter:{...outline(chapter),keywords:[...new Set(chapter.keywords.map(x=>x.trim()))]},
    ...(job.seal && {volume:outline(volume)}),
    ...(job.fold && {past:past.trim()})
  }
}

function timeSpan(first,last) {
  if (!first || !last) return '年代未详'
  return (first===last ? first : first+'~'+last)+'年'
}

// 有积压时只构造最早缺的一章。传输失败或切换候选不会前移进度。
export function readChapters(rows,{summarize=false}={}) {
  const chapters=[], volumes=[]
  let active=[], start=0, floors=0, chars=0, before=rows[0]?.meta.chapterOrigin ?? {}
  let opening=before
  let past=null, pending=null
  for (let i=0;i<rows.length;i++) {
    const {msg,meta,key,floor,swipe,position:after}=rows[i]
    const reason=sealReason(before,after)
    if (i===start) opening=before
    before=after
    floors+=rows[i].paired ? 2 : 1
    chars+=size(msg)
    if (!reason && floors<CHAPTER_FLOORS && chars<CHAPTER_CHARS) continue

    const volumeIndex=volumes.length+1, volumeId='vol_'+volumeIndex
    const seal=reason || (active.length+1===VOLUME_CHAPTERS ? '满章' : '')
    const fold=Boolean(seal && volumeIndex>MAX_OUTLINES)
    const floorRange=[rows[start].floor-Number(rows[start].paired),floor]
    const chapterIndex=chapters.length+1
    const source=hashText(JSON.stringify([key,floorRange,chapterIndex,volumeIndex,seal]))
    const job={source,floor,swipe,floorRange,chapterIndex,volumeIndex,seal,fold}
    const record=meta.chronicle?.source===source && chapterRecord(job,meta.chronicle)
    if (!record) {
      if (summarize) {
        const material={正文:rows.slice(start,i+1).map(r=>({楼:r.floor,内容:prose(r.msg)}))}
        if (seal) {
          material.封卷原因=seal
          material.本卷此前章节=active.map(outline)
        }
        if (fold) {
          material.既有前尘总纲=past?.summary ?? ''
          material.待并入前尘的旧卷=volumes.slice(past?.through ?? 0,volumeIndex-MAX_OUTLINES+1).map(outline)
        }
        pending={...job,material}
      }
      break
    }
    const chapter={id:'ch_'+chapterIndex,volumeId,volumeIndex,floorRange,
      era:opening.era ?? rows[start].position.era ?? '境界未详',year:opening.year ?? rows[start].position.year,...record.chapter}
    chapters.push(chapter)
    active.push(chapter)
    if (seal) {
      volumes.push({id:volumeId,index:volumeIndex,...record.volume,reason:seal,era:active[0].era,
        floorRange:[active[0].floorRange[0],floor],timeSpan:timeSpan(active[0].year,after.year)})
      if (fold) past={through:volumeIndex-MAX_OUTLINES+1,summary:record.past}
      active=[]
    }
    start=i+1
    floors=chars=0
  }
  return {pending,archive:{chapters,volumes,activeVolumeId:'vol_'+(volumes.length+1),past}}
}
