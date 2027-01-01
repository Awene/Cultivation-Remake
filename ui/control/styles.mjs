// 宿主隔离、键盘焦点与窄屏表单。目录和画面由第五版样式提供。
export const controls=`
:host{all:initial}
.sheet{height:100dvh;overflow:auto;overscroll-behavior:contain;--unit:16px;--remake-edge:var(--line);--remake-jade:var(--jade);--remake-gold:var(--gold);--remake-ink:var(--ink);--remake-red:var(--red);--remake-wash:var(--wash)}
.sheet[data-motion=off] *{transition:none!important;animation:none!important}
.sheet :focus-visible{outline:2px solid var(--jade);outline-offset:2px}
.spine :focus-visible{outline-color:var(--nav-gold)}
[hidden]{display:none!important}
.desk-context{position:sticky;top:0;z-index:2;background:var(--paper);display:flex;gap:.25em 1.1em;flex-wrap:wrap;font:.88em/1.55 var(--sans);color:var(--muted);padding:.55em 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere;min-width:0}
.desk-context span{min-width:0;max-width:100%}
.desk-context strong{color:var(--jade)}
.remake-roster .remake-d-row{display:flex;align-items:center;gap:.35em;flex-wrap:wrap}
.remake-roster select{flex:1 1 14em}
.remake-roster-actions{flex-basis:100%}
.remake-roster small{display:block;color:var(--muted);line-height:1.7}
.remake-background dl{margin:0;line-height:1.8}
.remake-background dt{color:var(--jade);margin-top:.5em;font-weight:600}
.remake-background dd{margin:0;white-space:pre-wrap}
#content{overflow-wrap:anywhere;min-width:0}
#content h2{font:600 1.32em/1.42 var(--kai);letter-spacing:.05em;margin:1em 0 .4em}
#content p{margin:.56em 0}
.note,[data-notice]{font:.9em/1.65 var(--sans);color:var(--muted)}
[data-notice]:not(:empty){position:sticky;bottom:12px;display:block;background:var(--panel);border:1px solid var(--gold);padding:.6em 1em;color:var(--jade);z-index:2;overflow-wrap:anywhere}
[data-notice].danger,.danger{color:var(--red)}
.line{display:flex;flex-wrap:wrap;align-items:center;gap:.46em;margin:.7em 0}
.control-field{display:grid;gap:.3em;margin:.65em 0;min-width:0;max-width:100%;font:.93em/1.55 var(--sans)}
.line .control-field{flex:auto}
.control-field.tick{display:flex;align-items:center;gap:.52em;cursor:pointer}
.pref-line>.control-field.tick{flex:none}
.tick input{width:1.25em;height:1.25em;flex:none}
input,textarea{accent-color:var(--jade)}
input[type=range]{width:100%;margin:0}
.control-field :is(input:not([type=checkbox],[type=range]),textarea,select),.text_pole{
 width:100%;min-width:0;max-width:100%;padding:.5em .65em;font:inherit;background:var(--panel);border:1px solid var(--line);color:var(--ink);border-radius:3px}
.control-field select[size]{padding:.4em 0}
select[size] option{padding:.47em .6em}
textarea{resize:vertical;min-height:5em;line-height:1.7}
details{border-top:1px solid var(--line);margin:.7em 0;padding:.25em 0}
summary{font:600 1.06em/1.7 var(--serif);color:var(--jade);padding:.46em .12em}
pre{background:var(--wash);padding:1em;white-space:pre-wrap;overflow-wrap:anywhere;position:relative;overflow:auto;max-height:48vh;font:.91em/1.65 var(--sans);user-select:text}
.cmd,.remake-d-btn{font:600 .95em/1.4 var(--serif);border:1px solid var(--line);color:var(--jade);background:var(--panel);padding:.53em .88em;margin:.3em .34em .3em 0;border-radius:3px;min-height:40px;max-width:100%;overflow-wrap:anywhere}
.cmd.primary,.cmd:enabled:hover,.remake-d-btn:enabled:hover{background:var(--solid);color:#fff}
.catalog{display:grid;grid-template-columns:minmax(0,32%) minmax(0,1fr);gap:4%;margin-top:1em;border-top:1px solid var(--line)}
.catalog>*{min-width:0}
.scene .intro{padding:2em 4%;max-width:75%}
.scene .intro h2{font-size:2em!important;margin:0!important}
#menu .nav-main svg:first-child{margin:0;transform:none}
#menu{flex:1}
.overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:.6em;padding-block:1em}
.overview button{display:flex;align-items:center;gap:.6em;text-align:left;padding:.85em .55em;border-block:1px solid var(--line)}
.overview button:hover{background:var(--wash)}
.overview .prop{width:55px}
.facts{display:grid;grid-template-columns:minmax(5em,25%) minmax(0,1fr);margin-top:.7em}
.facts>*{border-bottom:1px solid var(--line);margin:0;padding:.68em 0}
.facts dt{color:var(--muted)}
.onboarding .facts{grid-template-columns:clamp(7.4em,24%,13em) minmax(0,1fr);column-gap:.7em;font-variant-numeric:tabular-nums}
.onboarding dt{display:flex;align-items:baseline;gap:.42em}
.onboarding dt svg{vertical-align:middle;stroke-width:2.4}
.onboarding .status-ok{color:#177052}
.onboarding .status-fail{color:#ae2b23}
.onboarding .status-unknown{color:#94620b}
[data-remake-theme=dark] .onboarding .status-ok{color:#7dddb3}
[data-remake-theme=dark] .onboarding .status-fail{color:#ff9088}
[data-remake-theme=dark] .onboarding .status-unknown{color:#efc374}
.onboarding>[role=status]:empty{display:none}
.onboarding>.control-field select{font-size:1.08em;font-weight:600}
.onboarding .facts>*{padding-block:.44em}
.onboarding ul{padding-left:1.4em;margin:.35em 0 .8em}
.onboarding summary{cursor:pointer;padding:.55em 0;color:var(--jade);font-weight:600}
.onboarding h3,.connection-pair h3{font:600 1.1em/1.5 var(--kai);margin:.8em 0 .4em}
.connection-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(19em,100%),1fr));gap:.3em 2em;border-block:1px solid var(--line);padding:.25em 0 .85em}
.connection-pair>*{min-width:0}
.preset-review{max-width:54em;overflow-wrap:anywhere}
.preset-change{border-top:1px solid var(--line);padding:.95em 0}
.preset-change p{margin:.45em 0;line-height:1.7}
.preset-change .tick{font-weight:600}
.preset-change .line{justify-content:space-between;font-size:.94em}
.preset-review pre{white-space:pre-wrap;word-break:break-word;max-height:20em;overflow:auto}
.onboarding [role=region]{scroll-margin-top:5em;border-left:3px solid var(--gold);padding-left:1em}
@media(max-width:820px){.catalog{display:block}.catalog select[size]{max-height:11em}.scene .intro{max-width:100%}}
@media(max-width:620px){
 .desk:not(.reading){display:block}.desk:not(.reading) .spine{width:100%;height:auto;position:relative;min-height:0}
 .desk:not(.reading) .brand{display:none}.desk:not(.reading) #menu{display:grid;grid-template-columns:1fr 1fr;padding:.5em}
 .desk:not(.reading) .nav-group{margin:0;padding:0;border:0}
 .desk:not(.reading) .footnote{display:block;padding:.5em 1em}
 #menu .nav-main{min-height:42px;letter-spacing:0;font-size:.94em}
 .desk:not(.reading) .mast{grid-template-columns:minmax(0,1fr) repeat(3,auto)}
 .mast h1{font-size:1.14em}.tools button{width:30px}
 .sheet .wrap{padding-inline:12px}.desk.reading{--nav:30px}
 .line .control-field{flex-basis:100%}
}
`
