const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt = n => Number(n.toPrecision(12)).toLocaleString('zh-CN', {maximumFractionDigits: 4});
const icons = {
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  sliders:'M4 6h7m4 0h5M4 12h3m4 0h9M4 18h10m4 0h2M15 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M11 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  book:'M12 6Q6 3 2 5v14q6-2 10 1 4-3 10-1V5q-4-2-10 1v14',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',
  reset:'M3 5v6h6M3 11a9 9 0 1 1 2 7',
  feather:'M3 21 16 8M6 18l1-9 6-6a5.7 5.7 0 0 1 8 8l-3 3h-5l2 2-2 2H6Z',
  spark:'M10 3q1 9 8 10-7 1-8 9-1-8-8-9 7-1 8-10ZM19 1v7m-3-3.5h6M20 17v5m-2.5-2.5h5',
  star:'M12 2l3 6 7 1-5 5 1.2 7L12 18l-6.2 3L7 14 2 9l7-1Z',
  close:'M5 5l14 14M19 5 5 19',copy:'M8 8h12v13H8zM4 16H3V3h12v1',
  pentagon:'M12 2l10 7-4 12H6L2 9Zm0 0L6 21 22 9H2l16 12Z',
  layers:'M2 7l10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
  blood:'M12 2c-3 6-7 9-7 13a7 7 0 1 0 14 0c0-4-4-7-7-13ZM8 15q0 3 3 3',
  blade:'M7 13 17 3h4v4L11 17M3 21l6-6m-5-4 9 9M3 18l3 3',
  shield:'M12 2q3 3 9 4c0 9-3 13-9 16C6 19 3 15 3 6q6-1 9-4Zm0 5v9',
  leaf:'M4 20 15 9M6 18C0 6 14 7 20 3c1 9-1 17-10 16a7 7 0 0 1-4-1Z',
  cost:'M12 3 22 21H2ZM12 9v5m0 3v.4',
};
const icon = k => '<svg viewBox="0 0 24 24" class="glyph" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
const colors={金:'#a57b32',木:'#48805c',水:'#407895',火:'#b9543e',土:'#95633f',混沌:'#786191'};
const tone = k => '--tone:'+colors[k]+';--wash:'+colors[k]+'17';

export function toggleWord(names, key, conditions) {
  if (names.includes(key)) return names.filter(x => x !== key);
  return [...names.filter(x => !conditions.includes(key) || !conditions.includes(x)), key];
}

const effectTitle = t => ({阻止中毒:'避毒',阻止眩晕:'抗眩晕',待施加层数:'状态加层',本次恢复量:'恢复增效',增加受伤倍率:'易伤'})[t.名称]??t.名称;
const effectText = t => escape(t.描述.replace(/\d{5,}/g,n=>fmt(Number(n))));
function effectRows(items){
  return items.map(t=>{
    const neg=t.类别==='负面';
    const fig=neg?'cost':/毒/.test(t.名称)?'leaf':/流血|伤|穿透|暴击/.test(t.名称)?'blade':/血/.test(t.名称)?'blood':/盾|挡|减|防|阻止|抵抗/.test(t.名称)?'shield':'spark';
    return '<div class="row '+(neg?'negative':'')+'"><span class="badge">'+icon(fig)+'</span><div><strong>'+(neg?'代价 · ':'')+escape(effectTitle(t))+'</strong><p>'+effectText(t)+'</p></div></div>';
  }).join('');
}

export { escape, fmt, icon, colors, tone, effectTitle, effectText, effectRows };
