<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>正文插件实样 · 本格修仙</title>
<script data-remake-preview src="../../../extension/cultivation-remake/ui/theme.js"></script>
<link rel="stylesheet" href="合册.css">
<style>
body{padding:12px clamp(8px,2vw,24px)}
main{max-width:800px;padding:0;margin:auto}
nav{flex-wrap:wrap;gap:6px;margin-bottom:12px}
nav select{flex:1;max-width:260px}
nav button{margin-left:auto;font-size:17px}
article{margin-bottom:1.6em}
h2{font:22px var(--kai);color:var(--gold);border-bottom:1px solid var(--rule);padding:0 0 9px}
footer{font-size:16px;color:var(--soft)}
#composer{position:sticky;bottom:0;padding:10px 4%;z-index:5;background:var(--paper);border-top:1px solid var(--rule);box-shadow:0 -6px 16px #0001}
#composer label{display:block;font:16px var(--kai);color:var(--soft)}
#composer textarea{display:block;resize:vertical;min-height:50px;width:100%;font:18px/1.5 var(--kai);color:var(--ink);background:transparent;border:0}
</style>
<script type="importmap">/*IMPORTS*/</script>
</head>
<body>
<main>
  <nav aria-label="插件实样">
    <select name="sample" aria-label="选择实样"></select><button id="theme"></button>
  </nav>
  <section aria-label="已接入正文"></section>
  <footer>各篇为独立样例。意向只填写本页草稿，遗留清单仅供回看。</footer>
  <aside id="composer" hidden>
    <label for="send_textarea">试阅输入栏 · 不会发送</label>
    <textarea id="send_textarea" rows="2" autocomplete="off"></textarea>
  </aside>
</main>
<script type="module">
import {renderProseWithBattlePanels} from 'remake/src/host-tt.mjs'
import {setProseArt} from 'remake/ui/prose/media.mjs'
import {refreshOffers} from 'remake/ui/prose/present.mjs'
const media=/*MEDIA*/
const current=/*PANELS*/,archive=/*HISTORY*/,nearby=/*NEARBY*/
const input=document.getElementById('send_textarea')
input.oninput=()=>{document.getElementById('composer').hidden=!input.value}
setProseArt({url:(key,fallback)=>media[key]?new URL(media[key],document.baseURI).href:fallback})
const theme=document.querySelector('#theme'),menu=document.querySelector('select'),stage=document.querySelector('section')
theme.onclick=RemakeTheme.toggle
RemakeTheme.subscribe(dark=>theme.textContent=dark?'日读':'夜读')
const footer=document.querySelector('footer'),ordinaryHint=footer.textContent
function draw(){
  const params=new URLSearchParams(location.hash.slice(1))
  const old=params.has('history')
  const samples=old?archive:current
  const id=params.get(old?'history':'case')
  menu.replaceChildren(new Option(old?'全部历史回看':'全部实样',''))
  for(const name of Object.keys(samples))menu.append(new Option(name,name))
  footer.textContent=old?'仅展示旧回执保留的内容。清单只供查阅，缺失的明细不会从新楼补入。':ordinaryHint
  menu.value=Object.hasOwn(samples,id)?id:''
  stage.replaceChildren()
  for(const [name,panel] of Object.entries(samples)){
    if(menu.value&&name!==menu.value)continue
    const article=document.createElement('article'),mount=document.createElement('div')
    if(!menu.value){
      const heading=document.createElement('h2')
      heading.textContent=name
      article.append(heading)
    }
    stage.append(article)
    article.append(mount)
    const rows=Array.isArray(panel)?panel:[panel]
    const panels=Object.fromEntries(rows.map((row,i)=>[i+1,row]))
    renderProseWithBattlePanels(mount,rows.map((_,i)=>'<panel id="'+(i+1)+'"/>').join(''),'沈青舟',1,panels)
    const pending=panel.replay?.pending
    const snapshot=old?null:pending?{战况:{待回应:pending}}:rows[0].sighting?nearby:null
    refreshOffers(mount,[],snapshot,old?[]:[{variables:[{remake_meta:{commitVersion:name,panels}}]}])
  }
}
menu.onchange=()=>{
  const key=new URLSearchParams(location.hash.slice(1)).has('history')?'history':'case'
  location.hash=key+'='+encodeURIComponent(menu.value)
}
window.addEventListener('hashchange',draw)
draw()
</script>
</body>
</html>
