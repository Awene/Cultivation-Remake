const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=n=>n.toLocaleString('zh-CN')
import { 搜刮意向 } from './loot.mjs'
export { 搜刮意向 }

// 只改动本面板生成的意向句。独立段落前后的玩家输入保持原样。
export function 更新搜刮意向(text,panel,selected) {
  const sentence=搜刮意向(panel,selected)
  const pattern=new RegExp('我要搜刮战场，取走以下物品（[^\\n]*?）。【搜刮 '+panel.id+' [0-9x,]+】')
  if (pattern.test(text)) {
    const updated=text.replace(pattern,()=>sentence)
    return sentence?updated:updated.replace(/\n$/,'')
  }
  return sentence?text+(text&&!text.endsWith('\n')?'\n':'')+sentence:text
}

export function 遗留卡(panel,taken={},expired=false,renderIcon) {
  if (!panel) return ''
  let count=0
  const groups=new Map()
  panel.条目.forEach((row,i)=>{
    const remaining=row.数量-(taken[row.ref]??0)
    const lock=expired?'仅供回看':panel.只读?'不可拾取':row.锁定||(remaining<=0?'已取走':'')
    if (!lock) count++
    const group=row.原主??'场景遗留'
    if (!groups.has(group)) groups.set(group,{name:row.称呼,rows:[]})
    const meta=[row.类别==='尸体'?'素材':row.类别==='灵石'?'可分次拾取':row.类别,row.境界,row.品质&&row.品质+'品',
      row.完整度!=null?'完整度 '+row.完整度+'%':''].filter(Boolean).join(' · ')
    const quantity=lock?'<small>'+esc(lock)+'</small>':remaining>1?
      '<span class="cr-loot-qty"><input type="number" min="1" max="'+remaining+'" value="'+remaining+
        '" aria-label="'+esc(row.名称)+'拾取数量"> / '+fmt(remaining)+'</span>':'<small>×1</small>'
    groups.get(group).rows.push('<div class="cr-loot-row" data-loot-index="'+(i+1)+'">'+
      '<label><input type="checkbox" '+(lock?'disabled':'')+'>'+(renderIcon?.(row)??'')+'<span><b title="'+esc(row.说明)+'">'+esc(row.名称)+
      '</b><small>'+esc(meta)+'</small></span></label>'+quantity+'</div>')
  })
  return '<section class="remake-items cr-loot" data-loot-id="'+esc(panel.id)+'"><header><strong>战场遗留</strong>'+
    '<small>'+esc(panel.位置)+'</small></header>'+
    [...groups.values()].map(g=>'<details open><summary>'+esc(g.name)+'<small>'+g.rows.length+' 项</small></summary>'+
      g.rows.join('')+'</details>').join('')+
    '<footer><span aria-live="polite">'+(count?'已选 0 / '+count:expired?'历史清单':panel.只读?'仅供查看':'无可拾取物品')+'</span>'+
    (count?'<button type="button" data-loot-all>全选</button>':'')+'</footer>'+
    '<small>勾选即写入对话框，取消勾选可移除。发送并结算后才会入包。</small></section>'
}

function bind(card,panel,input) {
  const all=card.querySelector('[data-loot-all]')
  if (!all) return
  const entries=[...card.querySelectorAll('[data-loot-index]')].map(el=>({
    index:Number(el.dataset.lootIndex),check:el.querySelector('[type=checkbox]'),qty:el.querySelector('[type=number]')
  })).filter(e=>!e.check.disabled)
  const selected=()=>entries.filter(e=>e.check.checked).map(e=>[e.index,e.qty?Number(e.qty.value):1])
  function paint(list) {
    card.querySelector('[aria-live]').textContent='已选 '+list.length+' / '+entries.length
    all.textContent=list.length===entries.length?'清空':'全选'
  }
  function write() {
    const box=input()
    if (!box) return
    const list=selected()
    paint(list)
    const next=更新搜刮意向(box.value,panel,list)
    if (next!==box.value) {
      box.value=next
      box.dispatchEvent(new Event('input',{bubbles:true}))
    }
  }
  const previous=input()?.value?.match(new RegExp('【搜刮 '+panel.id+' ([0-9x,]+)】'))
  const picks=new Map(previous?.[1].split(',').map(x=>x.split('x').map(Number))??[])
  for (const {check,qty,index} of entries) {
    const n=picks.get(index)
    if (n>0 && n<=Number(qty?.max??1)) {
      check.checked=true
      if (qty) qty.value=String(n)
    }
    check.addEventListener('change',write)
    qty?.addEventListener('change',()=>{
      qty.value=String(Math.max(1,Math.min(Number(qty.max),Math.trunc(Number(qty.value))||1)))
      check.checked=true
      write()
    })
  }
  paint(selected())
  all.addEventListener('click',()=>{
    const select=entries.some(e=>!e.check.checked)
    for (const e of entries) e.check.checked=select
    write()
  })
}

export function 绑定遗留(root,panels,input) {
  for (const card of root.querySelectorAll?.('[data-loot-id]')??[]) {
    const panel=Object.values(panels).find(x=>x.loot?.id===card.dataset.lootId)?.loot
    if (panel) bind(card,panel,input)
  }
}

// 保存、重载或切换候选后重画剩余量。原楼的战报快照不被改写。
export function 刷新遗留(root,recent,save,input,renderIcon) {
  const active=new Map(recent.filter(p=>p.type==='loot').map(p=>[p.id,p]))
  for (const card of root.querySelectorAll?.('[data-loot-id]')??[]) {
    const panel=active.get(card.dataset.lootId)
    if (!panel) {
      for (const el of card.querySelectorAll('button,input')) el.disabled=true
      card.querySelector('[aria-live]').textContent='历史清单 · 仅供回看'
      continue
    }
    const next=card.ownerDocument.createElement('div')
    next.innerHTML=遗留卡(panel,save?.展示已取,false,renderIcon)
    const replacement=next.firstElementChild
    card.replaceWith(replacement)
    bind(replacement,panel,input)
  }
}
