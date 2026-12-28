import { 例局, 示例名, 新战局, 查看局面, 队名, 队号, 推演, 导出局, 复盘, seedOK, randomSeed, 随机战局, 随机队员 } from './model.mjs';
import { draw } from './art.mjs';
import { I, esc, 队列, 山门, 侧栏, 内容, 战报, 决策, 统计, 动作名 } from './views.mjs';
import { 编辑, 设置, 布阵, 下令, dialog, options } from './forms.mjs';
const $=id=>document.getElementById(id);
document.querySelectorAll('[data-i]').forEach(n=>n.outerHTML=I(n.dataset.i));
draw(document.querySelector('canvas'));
let game,index=0,selected='',tab=0,unitTab=0,filter='',verbose=false,orders={},running=false,message='',ticket=0,timer,dataIndex=0;
const frame=()=>game.frames[index];
const last=()=>index===game.frames.length-1;
const units=()=>查看局面(game,index);
const current=()=>units().find(u=>u.id===selected);
const disabled=()=>running||!last()||!!frame().结局||!!frame().待回应;
function toast(text) {
  clearTimeout(timer);$('notice').textContent=text;$('notice').hidden=false;
  timer=setTimeout(()=>$('notice').hidden=true,3800);
}
function attempt(fn) {
  try{return fn()}catch(e){toast(e.message);console.error(e);return false}
}
function load(config,id,scene='custom',demo=false) {
  const next=新战局(config);
  if(demo)推演(next);
  use(next,id,scene);
}
function use(next,id,scene) {
  stop();game=next;index=game.frames.length-1;
  selected=game.units.has(id)?id:game.units.keys().next().value;
  unitTab=tab=0;filter=message='';orders={};
  const extra=scene==='random'?[[scene,'随机战局']]:scene==='custom'?[[scene,'自定义战局']]:[];
  $('preset').innerHTML=options([...示例名.map((s,i)=>[i,s]),...extra],scene);
  $('seed').value=game.config.种子;paint();
  $('roster').scrollTop=0;
}
function changeConfig(update,id=selected) {
  if(game.frames.length>1&&!confirm('更改设置会回到开局并清空回放，确认继续？'))return false;
  const next={...game.config,...update};
  load(next,id,'custom');return true;
}
function controls(){
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',game.config.类型===b.dataset.mode);
  for(const k of ['reset','preset','seed','dice','settings','fields','randomBattle','create','load','add','count'])$(k).disabled=running;
  for(const b of document.querySelectorAll('[data-mode],[data-add],[data-random],[data-edit]'))b.disabled=running;
  const playable=new Set(units().filter(u=>u.在场).map(u=>u.队)).size>=2;
  $('step').disabled=disabled()||!playable;
  $('run').disabled=!running&&$('step').disabled;
  $('run').innerHTML=running?I('pause')+'暂停':I('run')+'连续托管';
  $('prev').disabled=running||!index;
  $('next').disabled=running||last();
  $('branch').hidden=last();
  $('clock').innerHTML=I('clock')+frame().秒+' 秒';
  $('track').innerHTML=game.frames.map((f,i)=>`<button data-index="${i}" aria-current="${i===index}" ${running?'disabled':''}>${i===0?'开局':f.耗时秒?'第 '+f.秒+' 轮':f.结局?'终局':'交涉'}</button>`).join('');
  const active=$('track').querySelector('[aria-current=true]');
  $('track').scrollLeft=active.offsetLeft-($('track').clientWidth-active.clientWidth)/2;
  $('listFoot').innerHTML=`<button id="observer" ${running?'disabled':''}>${I('eye')}${game.config.玩家名?'玩家 · '+esc(game.config.玩家名):'旁观模式'}${I('down')}</button>
    <button id="end" ${running||!last()||frame().结局||!index?'disabled':''}>结束战斗</button>`;
  $('observer').onclick=()=>$('settings').click();
  $('end').onclick=()=>dialog('结束战斗','<p>双方同意停战，或由剧情中断战斗。当前伤势与消耗保留，结算此前的技艺实践，不再推进时间。</p>','双方停战',()=>advance(false,'停战'),'<button type="button" id="interrupt" class="danger">剧情中断</button>');
  const data=frame().结局;
  const ask=frame().待回应;
  let text='';
  if(data) {
    const team=队名.find((_,i)=>队号(i)===data.胜方);
    text=`<b>${team?team+'队胜出':'战斗结束'}</b> · ${esc(data.结束原因)}　<button data-do="stats">查看统计</button>`;
  } else if(ask)text=esc(ask.求饶者)+' 提出'+ask.求饶范围+'求饶'+(last()?'　<button data-do="accept">接受</button> <button data-do="reject">拒绝</button>':'');
  else if(!playable){
    const team=units()[0].队===0?1:0;
    text=`请添加另一队的参战人物。　<button data-random="${team}">随机对手</button>　<button data-add="${team}">添加对手</button>`;
  }
  else if(!last())text='正在回看历史记录　<button data-do="latest">回到最新</button>';
  else if(message)text=esc(message);
  else if(Object.keys(orders).length)text='待执行指令　'+Object.keys(orders).map(id=>`<button data-select="${esc(id)}">${esc(id)}</button>`).join(' ');
  else if(frame().拒绝)text='已拒绝求饶，可继续战斗。';
  else if(frame().暂停)text=esc(frame().暂停);
  $('message').hidden=!text;$('message').innerHTML=text;
}

function report(){
  const list=units(), f=frame();
  const fields=Object.entries(f.阵法索引).map(([id,x])=>[id,f.存档.功法库[x.功法].名称+' · '+x.阵营]);
  if(filter && !list.some(u=>u.id===filter) && !fields.some(([id])=>id===filter))filter='';
  $('tabs').innerHTML=['逐轮战报','托管决策','统计','数据'].map((t,i)=>`<button data-tab="${i}" aria-current="${tab===i}">${I(['scroll','brain','chart','code'][i])}${t}</button>`).join('')+
    '<span class="grow"></span>'+(tab===0&&f.战报.length?`<button id="detail" class="textlink">${verbose?'收起全部':'展开全部'}</button>`:'')+
    (tab<2?`<select id="filter" aria-label="按单位或阵法筛选">${options([['','全部单位'],...list.map(x=>x.id),...fields],filter)}</select>`:'');
  if($('filter'))$('filter').onchange=e=>{filter=e.target.value;report()};
  let html;
  if(tab===0)html=战报(list,f,filter,verbose);
  if(tab===1)html=决策(list,f,filter);
  if(tab===2)html=统计(list,game.frames.slice(0,index+1));
  if(tab===3)html=`<div class="raw"><div class="line"><select id="kind">${options(['本轮战报','托管决策','本轮指令','轮后快照','人物变量','战况','完整存档','开战参数'])}</select><button id="copy">${I('copy')}复制</button></div><pre id="data"></pre></div>`;
  $('report').innerHTML=html;$('report').scrollTop=0;
  if($('detail'))$('detail').onclick=()=>{verbose=!verbose;report()};
  if(tab===3){
    $('kind').selectedIndex=dataIndex;
    const show=()=>{
      dataIndex=$('kind').selectedIndex;
      const data=[f.战报,f.决策,f.操作?.指令??{},f.轮后,current().p,f.存档.战况??null,f.存档,game.开战][dataIndex];
      $('data').textContent=JSON.stringify(data,null,2);
    };
    $('kind').onchange=show;show();
    $('copy').onclick=async()=>{
      try{await navigator.clipboard.writeText($('data').textContent);toast('已复制')}
      catch{getSelection().selectAllChildren($('data'));toast('已选中数据，可按 Ctrl+C 复制')}
    };
  }
}
function info(reset=true){
  const u=current(), f=frame();
  $('profile').innerHTML=侧栏(u,game.config);
  $('unitTabs').innerHTML=['概况','装备','功法','行囊'].map((k,i)=>`<button data-sub="${i}" aria-current="${i===unitTab}">${k}</button>`).join('');
  $('info').innerHTML=内容(u,unitTab,game,f);
  if(reset)$('info').scrollTop=0;
  const plan=last()?orders[selected]:null;
  const summary=plan?[plan.主要,plan.额外].filter(Boolean).map(a=>动作名(a,f.存档)).join('，'):'';
  $('orderbar').innerHTML=`<button id="order" class="outline" ${disabled()||!u.在场?'disabled':''} title="${esc(summary)}">${I('flag')}${plan?'修改已排指令':u.离场?'已'+esc(u.离场):'下达指令'}</button>`;
  $('order').onclick=()=>下令(game,f,u,units(),orders[selected],plan=>{
    if(Object.keys(plan).length)orders[selected]=plan;else delete orders[selected];
    message='';paint(false);toast(orders[selected]?'指令已保存，将在下一轮执行':'已恢复自动决策');
  });
}
function paint(reset=true){
  const list=units();
  const shown=new Set([...$('roster').querySelectorAll('[data-field][open]')].map(x=>x.dataset.field));
  $('roster').innerHTML=队列(game,list,selected,last()?orders:{},frame());
  for(const el of $('roster').querySelectorAll('[data-field]'))el.open=shown.has(el.dataset.field);
  $('score').innerHTML=山门(list,frame());
  info(reset);controls();report();
}
function edit(index,team=0,imported){
  编辑(game.config,index,team,imported,(next,id)=>load(next,id));
}
function go(i){
  if(running||i<0||i>=game.frames.length)return;
  index=i;paint();
}
function stop(){
  ticket++;running=false;
}
function advance(batch,event){
  const r=推演(game,{指令:orders,连续:batch,事件:event,确认换伤:!!game.config.玩家名&&orders[game.config.玩家名]?.主要?.类型==='以伤换伤'});
  if(!r.轮后){
    if(r.暂停)message=r.暂停+'，本轮未提交。可调整指令，或单步推进并接受结果。';
    else message='';
  }else{
    orders={};index=game.frames.length-1;
    message='';
  }
  if(r.暂停||r.结局||r.交涉||r.拒绝)stop();
  paint(false);return r;
}
function run(){
  if(running){stop();message='已暂停';paint(false);return}
  let left=Number($('count').value);
  const id=++ticket;running=true;message='';controls();
  function tick(){
    if(ticket!==id||!running)return;
    try{
      advance(true);
      if(!running)return;
      left--;
      if(!left){stop();controls();info(false);return}
      setTimeout(tick,450);
    }catch(e){stop();controls();info(false);toast(e.message);console.error(e)}
  }
  requestAnimationFrame(tick);
}
$('step').onclick=()=>attempt(()=>advance(false));
$('run').onclick=run;
$('reset').onclick=()=>attempt(()=>load(game.config,selected,$('preset').value));
$('settings').onclick=()=>设置(game.config,next=>load(next,selected));
$('fields').onclick=()=>布阵(game.config,next=>load(next,selected));
$('randomBattle').onclick=()=>attempt(()=>load(随机战局(game.config),null,'random'));
$('create').onclick=()=>编辑({名单:[],类型:game.config.类型,玩家名:'',自动用物:game.config.自动用物,
  种子:randomSeed(),环境伤害:[]},undefined,0,null,(next,id)=>load(next,id));
const nextTeam=()=>{
  const sizes=队名.map((_,i)=>game.config.名单.filter(m=>m.队===i).length);
  const active=sizes.filter(Boolean);
  return active.length<2?sizes.indexOf(0):sizes.indexOf(Math.min(...active));
};
$('add').onclick=()=>edit(undefined,nextTeam());
$('preset').onchange=e=>{
  if(Number.isInteger(+e.target.value))attempt(()=>load(例局(+e.target.value),null,e.target.value));
};
$('seed').onchange=e=>{
  const n=e.target.valueAsNumber;
  if(!seedOK(n)){e.target.value=game.config.种子;toast('种子应为 0 至 4294967295 之间的整数');return}
  if(!changeConfig({种子:n}))e.target.value=game.config.种子;
};
$('dice').onclick=()=>changeConfig({种子:randomSeed()});
$('prev').onclick=()=>go(index-1);
$('next').onclick=()=>go(index+1);
$('branch').onclick=()=>{
  if(confirm('从当前记录继续将舍弃后续推演，确定继续？')){
    game.frames.length=index+1;orders={};message='';paint();
  }
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const d=b.dataset;
  if(d.index!==undefined)go(+d.index);
  if(d.select!==undefined){
    selected=d.select;paint();
    for(const n of $('roster').querySelectorAll('[data-select]'))if(n.dataset.select===selected)n.scrollIntoView({block:'nearest'});
  }
  if(d.tab!==undefined){tab=+d.tab;report()}
  if(d.sub!==undefined){unitTab=+d.sub;info()}
  if(d.edit!==undefined)edit(+d.edit);
  if(d.add!==undefined)edit(undefined,+d.add);
  if(d.random!==undefined)attempt(()=>{
    const member=随机队员(game.config.名单,+d.random);
    if(changeConfig({名单:[...game.config.名单,member]},member.请求.姓名))
      $('roster').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  });
  if(d.mode&&d.mode!==game.config.类型)changeConfig({类型:d.mode});
  if(d.do==='stats'){tab=2;report()}
  if(d.do==='latest')go(game.frames.length-1);
  if(d.do==='accept'||d.do==='reject')attempt(()=>advance(false,d.do==='accept'?'接受':'拒绝'));
  if(b.id==='interrupt'){attempt(()=>advance(false,'中断'));$('dialog').close()}
});
document.addEventListener('keydown',e=>{
  if($('dialog').open||e.ctrlKey||e.altKey||e.metaKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(e.key==='ArrowLeft')go(index-1);
  if(e.key==='ArrowRight')go(index+1);
  if(e.code==='Space'&&!e.repeat){e.preventDefault();if(running)run();else $('step').click()}
});
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(导出局(game),null,2)],{type:'application/json'}));
  a.download='战斗推演-'+game.config.种子+'-'+game.frames.at(-1).秒+'轮.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(data.生成入参?.姓名&&seedOK(data.抽样编号))edit(undefined,nextTeam(),{请求:data.生成入参,编号:data.抽样编号,意愿:'正常'});
    else {use(复盘(data),null,'custom');toast('已重放导入战局')}
  }catch(err){toast(err.message)}
};
$('help').onclick=()=>dialog('操作说明',`<div class="guide">
  <h3>建立战局</h3><p>初次打开已试演山门会武的第一轮。重置可回到开局。新建战局可从第一人开始组队。人物种子决定生成结果，战斗种子决定交手时的骰值。切换示例、编辑人物或更改设置都会重置战局。</p>
  <h3>随机组队</h3><p>「随机战局」生成两支同境界的队伍，每队 1 至 3 人，沿用当前战斗类型和用物设置。队名旁的「随机 NPC」会追加一位与该队首人同境界的人物。自定义添加时，姓名也可留空。</p>
  <h3>推演与指令</h3><p>点击左边的单位，再点右下方的下达指令。可同时为双方安排动作。连续托管遇险、装备失效或有人离场会提前暂停。单步推进会实际结算，即使角色可能死亡。</p>
  <h3>回看和复现</h3><p>点击轮次可查看历史状态，选择从此处续演可改写后续。导入支持本页导出的战局和人物生成页导出的样本。复制数据可在数据页切换当前人物或完整存档。</p>
  <p>空格推进一轮或暂停，左右方向键切换记录。所有计算在本机执行，不调用模型。关闭页面前请导出要保留的战局。</p></div>`);
load(例局(),null,'0',true);
