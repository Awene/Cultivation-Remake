export const selectionCSS=`
[data-theme=day] .selection{--sheet:var(--day-sheet);--wash:var(--day-mist);--hover:var(--day-wash)}
.selection{
  --gap:18px;--paper:var(--sheet);--blue:var(--jade);--ruby:var(--seal);--number:var(--kai);--snow:var(--art-cloud);
  padding:12px clamp(8px,2.3cqw,24px);border-block:1px solid var(--line);background:linear-gradient(128deg,var(--sheet),transparent 68%);
  font-variant-numeric:tabular-nums
}
.selection :is(header,.filters,.actions,.pager,.leafNav,.pick,#purchase){
  display:flex;align-items:center;gap:5px 10px;flex-wrap:wrap
}
.selection header{justify-content:space-between;color:var(--gold);padding-bottom:9px}
.selection h2{font:28px/1.3 var(--flow);color:var(--ink);letter-spacing:.06em}
.selection :is(input,select){
  font:16px/1.25 var(--kai);color:var(--ink);background:var(--veil);min-height:36px;
  min-width:0;max-width:100%;border:1px solid var(--line);border-radius:4px;padding:5px 7px;accent-color:var(--seal)
}
.selection .filters{padding:8px 0 12px;border-top:1px solid var(--line)}
.filters input{flex:1 1 130px}
.selection .shelves{display:flex;align-items:flex-start;gap:14px}
.stack{flex:1;min-width:0}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.spoils .grid{grid-template-columns:repeat(6,minmax(0,1fr))}
.selection .cell,.spacer{position:relative;background:var(--hover);border:1px solid var(--edge);border-radius:5px;min-width:0;min-height:112px}
.selection .cell:has(:checked){border-color:var(--gold);background:linear-gradient(120deg,var(--hover),var(--wash))}
.selection .item{width:100%;height:100%;padding:9px 3px 6px;display:flex;align-items:center;flex-direction:column;gap:4px;font-size:16px;line-height:1.25}
.item[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--jade);background:var(--hover)}
.glyph,.glyph img{display:block}
.selection .cell label{position:absolute;top:0;right:0;cursor:pointer;display:flex;justify-content:flex-end;padding:3px;width:32px;height:32px}
.selection .cell input{width:20px;height:20px;min-height:0;cursor:pointer;margin:0}
.selection .name{max-width:100%}
.selection small{font-size:14px;color:var(--soft);display:block;line-height:1.3}
.selection .cell:has(.locked) .item{height:auto}
.selection .locked{text-align:center;padding-bottom:5px;color:var(--seal)}
.empty{grid-column:1/-1;text-align:center;padding:24px 0;color:var(--soft)}
.selection .inspect{width:min(40%,385px);flex:none;min-width:0}
.selection.solo .inspect{width:min(100%,610px);margin:auto}
.selection #dialog{margin:0;max-height:none;width:100%;max-width:100%;border:1px solid var(--line);background:var(--veil);color:var(--ink);overflow:visible}
.selection #dialog .treasureSky{padding:12px;gap:10px;flex-wrap:wrap;justify-content:center}
.selection .grandSeal{width:98px;height:90px;flex:0 0 98px;display:grid;place-items:center}
.selection #dialog .grandSeal .relic{width:66px;height:66px}
.selection .grandSeal .relic img{width:100%;height:100%}
.selection .treasureTitle{flex:1 1 110px;min-width:0}
.selection .treasureTitle h4{font:26px/1.35 var(--flow);margin:5px 0}
.selection .treasureBody{padding:12px;font-size:17px}
.selection .treasureBody :is(.origin,.flavour){font-size:16px;color:var(--soft)}
.selection #purchase{justify-content:center;padding:10px;min-height:0;border-top:1px solid var(--line);background:var(--wash)}
.selection input[type=number]{width:6.3em}
.selection .leafNav,.selection .pager{justify-content:center;gap:3px;font-size:16px}
.selection .actions,.review,.message:not(:empty){padding-top:8px;margin-top:10px;border-top:1px solid var(--line)}
.selection .review summary{list-style:revert;color:var(--jade);padding:5px}
.selection .pick{justify-content:space-between;border-top:1px solid var(--edge);font-size:16px}
.selection .actions{justify-content:flex-end;gap:4px;font-size:17px}
.selection button:disabled{opacity:.55;cursor:default}
.selection button.confirm{color:var(--seal);border:1px solid currentColor;background:var(--wash);padding:.25em .9em;border-radius:3px}
.selection button.confirm:enabled:hover{background:var(--seal);color:var(--sheet)}
.message{font:16px/1.6 var(--kai);text-align:right;color:var(--jade)}
@container(max-width:860px){
  .spoils .shelves{display:block}.spoils .inspect{width:min(100%,530px);margin:8px auto}
}
@container(max-width:720px){
  .selection .shelves{display:block}.selection .inspect{width:min(100%,530px);margin:8px auto}
  .spoils .grid{grid-template-columns:repeat(5,minmax(0,1fr))}
}
@container(max-width:540px){
  .spoils .grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .selection .filters{gap:6px}.filters select{flex:1 1 95px}.selection .actions{justify-content:center}
  .selection .treasureBody .essenceLine{display:block}
}
@container(max-width:300px){.spoils .grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container(min-width:861px){
  .spoils .stack:has(+.inspect:not([hidden])) .item{padding-top:21px}
  .spoils .stack:has(+.inspect:not([hidden])) .glyph img{width:40px;height:40px}
  .selection .inspect{position:sticky;top:8px}
}
`
