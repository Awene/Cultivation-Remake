// 所有动态文字经 esc 后再排版。不能识别的数值行仍按原文展示。
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 lotus:'M12 2Q5 9 12 16 19 9 12 2ZM3 7q0 9 8 10Q10 9 3 7ZM21 7q0 9-8 10 1-8 8-10ZM1 15q4 7 11 3 7 4 11-3M7 22l5-4 5 4',
 mount:'m1 19 7-10 3 3 5-8 7 15H1zm6 0 6-10 2 3 2-5M3 6h6m-4-3h7',
 sword:'m6 16 11-12 5-2-2 5L8 18M4 13l7 7M2 22l5-5M3 19l2 2M11 6l-3-3-5-1 2 5 3 3m7 5 6 6m-7-2 5-5',
 compass:'M12 2a10 10 0 1 0 .01 0M1 12h3m16 0h3M12 1v3m0 16v3M6 18l4-8 8-4-4 8zM10 10l4 4',
 book:'M2 4q5-2 10 1 5-3 10-1v16q-5-2-10 1-5-3-10-1zm10 1v16M5 8h4m-4 4h4m6-4h4m-4 4h4',
 fire:'M4 10Q2 16 6 19h12q4-3 2-9zM7 19l-2 3m12-3 2 3M3 7h18M8 5q1-3 4-3t4 3M1 10q-1-3 3-3m19 3q1-3-3-3M9 14l3-2 3 2-3 2z',
 coin:'M12 2a10 10 0 1 0 .01 0M12 4a8 8 0 1 0 .01 0M9 9h6v6H9z',
 paw:'M5 16Q12 4 19 16q3 7-7 4-10 3-7-4ZM2 7q-2 5 3 6 2-5-3-6Zm20 0q2 5-3 6-2-5 3-6ZM8 2q-4 4 1 7 3-4-1-7Zm8 0q4 4-1 7-3-4 1-7Z',
 cycle:'M20 7a9 9 0 1 0 .5 9M20 2v5h-5M12 3c-6 0-6 9 0 9s6 9 0 9M12 7v.2m0 9.6v.2',
 brush:'M9 15C12 8 21 1 22 2s-6 12-11 15zM9 15c-6-1-3 5-7 6 7 2 10-1 9-4',
 next:'m8 4 8 8-8 8',prev:'m16 4-8 8 8 8',down:'m5 9 7 7 7-7',close:'M5 5l14 14M5 19 19 5',
 night:'M11 2a10 10 0 1 0 11 12A9 9 0 0 1 11 2ZM18 2q0 4-4 4 4 0 4 4 0-4 4-4-4 0-4-4Z',
 day:'M12 6a6 6 0 1 0 .01 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 narrow:'M6 2h12v20H6zM10 19h4',all:'M2 3h8v8H2zm12 0h8v8h-8zM2 15h8v6H2zm12 0h8v6h-8z',
 cloud:'M2 14h17a3 3 0 0 0 0-6 5 5 0 0 0-10-1A4 4 0 0 0 3 11M6 17h11m-6 3h10',
 point:'M12 1Q10 11 1 12q10 2 11 11 1-10 11-11Q13 11 12 1Z',
 plant:'M6 22c8-9 5-14 12-19M12 12Q2 13 3 3q9 0 9 9Zm1-3q-1-7 8-7-1 8-8 7ZM9 17q4-7 12-5-2 8-12 5Z',
 bottle:'M9 2h6v3H9zm1 3v4C2 12 4 20 7 22h10c3-2 5-10-3-13V5M6 14h12m-12 4h12',
 time:'M12 2a10 10 0 1 0 .01 0M12 5v7l4 3'
};
const icon=k=>'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const seal=t=>'<span class="seal">'+esc(t)+'</span>';
const emph=s=>esc(s).replace(/([+−-]\d+(?:\.\d+)?%?)/g,m=>'<b class="'+(m[0]==='+'?'gain':'cost')+'">'+m+'</b>').replaceAll('→','<span class="arr"> → </span>');
const rows=a=>'<div class="rows">'+a.map(s=>'<div>'+emph(s)+'</div>').join('')+'</div>';
const extra=(a,label='查看明细',open=false)=>a?.length?'<details class="extra" '+(open?'open':'')+'><summary>'+esc(label)+icon('down')+'</summary>'+rows(a)+'</details>':'';
const foot=d=>'<footer class="meta">'+[d.时间,d.地点,d.经过时间&&d.经过时间!=='0秒'?'历时 '+d.经过时间:'',d.天气].filter(Boolean).map(s=>'<span>'+esc(s)+'</span>').join('')+'</footer>';
const head=(title,mark,side='')=>'<header class="cap">'+icon(mark)+'<h3>'+esc(title)+'</h3>'+ (side?'<small>'+esc(side)+'</small>':'')+'</header>';
const wrap=(cls,html,d)=>'<section class="sheet '+cls+'">'+html+(d?foot(d):'')+'</section>';
function dial(label,sub='',value=null,iconName='') {
  let ticks='',petals='';
  for(let k=0;k<72;k++) ticks+='<path d="M0 -105v'+(k%6?4:10)+'" transform="rotate('+k*5+')"/>';
  for(let k=0;k<8;k++) petals+='<path transform="rotate('+k*45+')" d="M0 -115l5 6-5 6-5-6zM0 -92Q-6-77-36-85Q-18-68 0-83Q18-68 36-85Q6-77 0-92Z"/>';
  const fill=value==null?'':'<circle r="88" pathLength="100" stroke-dasharray="'+Math.min(100,Math.max(0,value))+' 100" transform="rotate(-90)" class="fill"/>';
  return '<div class="dial"><svg viewBox="-118 -118 236 236" aria-hidden="true"><circle r="109"/><circle r="96"/><circle r="88" opacity=".55"/><circle r="72" opacity=".55"/>'+ticks+petals+fill+'</svg><div>'+(iconName?icon(iconName):'')+'<strong>'+esc(label)+'</strong><small>'+esc(sub)+'</small></div></div>';
}
function meter(n,label){
  return '<div class="bar" role="meter" aria-label="'+esc(label)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Number(n)+'"><i style="width:'+Math.max(0,Math.min(100,n))+'%"></i></div>';
}
function timePanel(entry,d) {
  const a=d.变化||[],t=d.标题;
  if(['start','road','end'].includes(entry.id)){
    const loc=d.地点.split(' · '),where=loc.pop();
    return wrap('scene '+entry.id,'<div class="place">'+icon('mount')+'<div><small>'+esc(loc.join(' · '))+'</small><h3>'+esc(where)+'</h3></div></div><div class="clock"><strong>'+esc(d.时间)+'</strong><span>'+icon('cloud')+esc([d.天气,d.经过时间&&'经过 '+d.经过时间].filter(Boolean).join('　'))+'</span></div>'+ (a.length?rows(a):''));
  }
  if(entry.id==='break'){
    const [result,route]=t.split(' · '),cur=a[1]?.replace('当前 ','')||'',failed=result.includes('失败');
    return wrap('ascend '+(failed?'failed':''),'<div class="feature">'+dial(cur.slice(0,2),cur.slice(2))+'<div class="finding"><div class="call">'+seal('破境')+'<h3>'+esc(result)+'</h3></div><p class="route">'+emph(route)+'</p>'+rows([a[0],...a.filter(s=>/^(五维 |寿命 )/.test(s))])+'</div></div>'+extra(a.slice(1).filter(s=>!(/^(五维 |寿命 )/.test(s))),'破境明细') ,d);
  }
  if(entry.id==='sit'){
    const last=a.find(s=>s.includes(' · 进度 ')),m=last?.match(/进度 ([\d.]+)%/);
    return wrap('meditate','<div class="feature">'+dial(m?m[1]+'%':'静',last?.split(' · ')[0]||'',m?+m[1]:null,'lotus')+'<div class="finding"><h3>'+esc(t)+'</h3>'+rows(a)+'</div></div>',d);
  }
  if(entry.id==='points'){
    return wrap('points',head(t,'lotus',a.at(-1))+'<div class="columns">'+a.slice(0,-1).map(s=>{
      const [k,plus,,now]=s.split(' ');
      return '<div><span>'+esc(k)+'</span><strong>'+esc(now)+'</strong>'+emph(plus)+'</div>';
    }).join('')+'</div>',d);
  }
  if(['heart','body','forge','material','evolve','teach','reset'].includes(entry.id)){
    const [from,to]=a[0].split(' → ');
    return wrap('change',head(t,entry.icon)+(to?'<div class="compare"><strong>'+esc(from)+'</strong>'+icon('next')+'<strong>'+esc(to)+'</strong></div>':'<p class="lead">'+esc(from)+'</p>')+rows(a.slice(1)),d);
  }
  if(entry.id==='dual'||entry.id==='transfer'){
    const pair=entry.id==='dual'?[a[1],a[2]]:[a[0],a[2]];
    return wrap('pair',head(t,'cycle')+'<div class="couple">'+pair.map(s=>{const [name,...rest]=s.split(' · ');return '<div><h4>'+esc(name)+'</h4>'+emph(rest.join(' · '))+'</div>'}).join(icon(entry.id==='dual'?'cycle':'next'))+'</div>'+rows(a.filter(s=>!pair.includes(s))),d);
  }
  if(entry.id==='quest'){
    const [,task,status]=t.split(' · ');
    return wrap('quest','<header class="cap">'+seal('历练')+'<h3>'+esc(task)+'</h3><strong>'+esc(status)+'</strong></header><dl>'+a.map(s=>{const [k,...v]=s.split(' · ');return v.length?'<div><dt>'+esc(k)+'</dt><dd>'+esc(v.join(' · '))+'</dd></div>':'<div>'+emph(k)+'</div>'}).join('')+'</dl>',d);
  }
  if(entry.id==='check'){
    const win=a[0].includes('成功');
    return wrap('check '+(win?'':'failed'),'<div class="verdict"><div class="stamp">'+(win?'成':'败')+'</div><div><small>'+esc(t)+'</small><h3>'+esc(a[0])+'</h3></div></div>'+rows(a.slice(1)),d);
  }
  if(['study','book','copy','recipe'].includes(entry.id)){
    const [tag,...tail]=t.split(' · ');
    return wrap('tome','<div class="binding">'+[1,2,3,4].map(()=>'<i></i>').join('')+'</div>'+head(tag,'book',tail.join(' · '))+'<div class="lead">'+esc(a[0])+'</div>'+rows(a.slice(1)),d);
  }
  if(['assets','repair','inventory','collect','register'].includes(entry.id)){
    return wrap('ledger',head(t,'coin',a.length+' 笔')+rows(a),d);
  }
  if(['craft','batch','pill','tool','use'].includes(entry.id)){
    const mark=entry.id==='pill'||entry.id==='use'?'bottle':'fire';
    return wrap('furnace','<div class="emblem">'+icon(mark)+'</div><div class="finding"><h3>'+esc(t)+'</h3><p class="lead">'+esc(a[0])+'</p>'+rows(a.slice(1))+'</div>',d);
  }
  return wrap('strip',head(t,entry.icon)+'<p class="lead">'+emph(a[0])+'</p>'+rows(a.slice(1)),d);
}

const inputBox=()=>'<label class="draft">试填对话框<textarea rows="2" aria-label="试填对话框" autocomplete="off" placeholder="仅在预览页内填写，不会发送…"></textarea></label>';
function battle(p){
  const fighters=p.summary.split('｜').map(s=>{
    const m=s.match(/^(.+?)·(.+?) (\d+)\/(\d+)（(\d+)%·(.+)）$/);
    if(!m)return '<div>'+esc(s)+'</div>';
    return '<div><small>'+esc(m[1])+'　'+esc(m[6])+'</small><h4>'+esc(m[2])+'</h4>'+meter(m[5],m[2]+'的气血')+'<span>'+m[3]+' / '+m[4]+'</span></div>';
  });
  return wrap('battle',head(p.title,'sword')+'<div class="fighters">'+fighters.join(icon('sword'))+'</div>'+
    p.rounds.map((text,i)=>'<details class="round" '+(i===0?'open':'')+'><summary>第 '+(i+1)+' 回合'+icon('down')+'</summary><p>'+esc(text)+'</p></details>').join(''));
}
function spoils(p){
  let current='';
  return wrap('loot',head('战场遗留','sword',p.位置)+p.条目.map((o,i)=>{
    const owner=current===o.称呼?'':'<h4>'+esc(o.称呼)+'</h4>';
    current=o.称呼;
    const meta=[o.类别==='灵石'?'可分次拾取':o.类别,o.境界,o.品质&&o.品质+'品',o.完整度&&'完整度 '+o.完整度+'%'].filter(Boolean);
    return owner+'<div class="lootrow"><label><input type="checkbox" data-row="'+i+'" '+(o.锁定?'disabled':'')+'>'+RemakeIcons.icon(o,{size:32})+'<span>'+esc(o.名称)+'<small>'+esc(meta.join(' · '))+'</small></span></label>'+
      (o.锁定?'<small>'+esc(o.锁定)+'</small>':o.数量===1?'×1':'<span><input type="number" inputmode="numeric" min="1" max="'+o.数量+'" value="'+o.数量+'" aria-label="'+esc(o.名称)+'拾取数量"> / '+o.数量+'</span>')+'</div>';
  }).join('')+'<div class="actions"><span aria-live="polite">已选 0 项</span><button type="button" data-all>全选</button></div>'+inputBox());
}
function shop(p){
  return wrap('shop',head(p.data.标题,'coin','灵石')+p.data.条目.map((o,i)=>{
    const x=o.定义;
    return '<article><details '+(i?'':'open')+'><summary>'+RemakeIcons.icon(x,{size:38})+'<div><b>'+esc(x.名称)+' ×'+o.剩余+'</b><small>'+esc([x.大境界,x.品质+'品',x.类型,o.完整度&&'完整度 '+o.完整度+'%',o.持有者].filter(Boolean).join(' · '))+'</small></div>'+icon('down')+'</summary><p>'+esc(x.描述)+'</p>'+
      rows(Object.keys(x).filter(k=>!['名称','大境界','品质','类型','描述'].includes(k)).map(k=>k+'　'+x[k]))+'</details><div class="quote">'+(o.报价?'<b>报价 '+o.报价+'</b>':'')+'<small>参考价 '+o.参考价+'</small><button type="button" data-item="'+i+'">填写'+o.意图+'意向</button></div></article>';
  }).join('')+inputBox());
}
function tavern(id){
  const note='<small>离线试样，操作仅在本页生效。</small>';
  if(id==='roster') return head('人物志管理','book')+'<label class="choice">已建档人物<select aria-label="已建档人物"><option>林小满</option><option>药铺掌柜</option><option>沈知微</option></select><b class="rank">重要人物</b></label><div class="chips"></div>'+inputBox();
  if(id==='prefs')return head('扩展设置','brush')+'<label class="choice">规划与结算连接<select aria-label="规划与结算连接"><option>未选择连接</option><option>本地试样</option></select></label>'+
    ['绑定当前单人角色卡','自动关闭思考','自动章节总结与封卷'].map(s=>'<label class="choice"><input type="checkbox" checked>'+s+'</label>').join('')+note;
  if(id==='log')return head('诊断日志','book','脱敏摘要')+rows(['第 36 楼　候选 1','规划完成　行动 2 次','正文已核验　面板 2 处','结算完成　候选已提交'])+note;
  return head('本格行动','brush')+'<label class="draft">本轮行动<textarea rows="3" autocomplete="off">我想在听雪庐内打坐三日。</textarea></label><div class="actions">'+
    '<button type="button" data-run>本格行动</button><button type="button" data-stop disabled>停止</button><button type="button" data-retry disabled>仅重试结算</button></div><small role="status">离线试演，点击可查看运行与中止状态。</small>';
}
function display(entry,p){
  if(entry.id==='loot')return spoils(p);
  switch(p.type){
    case 'battle':return battle(p);
    case 'items':return shop(p);
    case 'ui':return wrap('ui',tavern(entry.id));
    case 'cutaways':return wrap('away',head('别处近况','mount','读者视角 · 主角未必知情')+p.cards.map(c=>'<details open><summary>'+esc(c.label)+'<small>'+esc(c.from+' 至 '+c.until)+'</small>'+icon('down')+'</summary><p>'+esc(c.text)+'</p></details>').join(''));
    case 'rumor':return wrap('rumor','<details open><summary>'+seal('传闻')+'<h3>'+esc(p.title)+'</h3>'+icon('down')+'</summary><small>'+esc([p.origin,p.scope,p.kind,p.published.年+'年'+p.published.月+'月'+p.published.日+'日'].join(' · '))+'</small><p>'+esc(p.text)+'</p><small>消息未经证实，主角尚未听闻。</small></details>');
    case 'reincarnation':{
      const d=p.data;
      return wrap('ending',dial('轮回','此世已终')+'<h3>'+esc(d.姓名)+'</h3><p>'+esc([d.境界,d.年龄+' 岁',d.死因].join(' · '))+'</p><small>'+esc(d.时间+'　'+d.地点)+'</small><div>轮回尚未开放</div>');
    }
    default:return timePanel(entry,p.data);
  }
}
// 写入预览页自身的文本框，不接触 TT 或存档。
function bindSheet(root,entry,p){
  const q=selector=>root.querySelector(selector), box=q('textarea');
  function append(text){
    if(!box.value.includes(text))box.value+=(box.value?'\n':'')+text;
    box.focus({preventScroll:true});
  }
  root.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>{
    const o=p.data.条目[b.dataset.item];
    append('我想'+o.意图+'「'+o.定义.名称+'」'+(o.意图==='询问'?'的详情':o.数量>1?'一份':'')+'【展示 '+o.ref+'】。');
  });
  if(entry.id==='loot'){
    const checks=[...root.querySelectorAll('[data-row]:enabled')],all=q('[data-all]');
    let previous='';
    function update(){
      const groups=new Map(),chosen=[];
      checks.filter(c=>c.checked).forEach(c=>{
        const i=+c.dataset.row,o=p.条目[i],qty=c.closest('.lootrow').querySelector('[type=number]');
        const n=qty?Math.min(o.数量,Math.max(1,Math.trunc(+qty.value))):1;
        if(!groups.has(o.称呼))groups.set(o.称呼,[]);
        groups.get(o.称呼).push(o.类别==='灵石'?n+' 枚灵石':'「'+o.名称+'」'+(n>1?'×'+n:''));
        chosen.push((i+1)+'x'+n);
      });
      const lines=[...groups].map(([name,a])=>name+'：'+a.join('、'));
      const text=lines.length?'我要搜刮战场，取走以下物品（'+lines.join('；')+'）。【搜刮 '+p.id+' '+chosen.join(',')+'】':'';
      box.value=previous&&box.value.includes(previous)?box.value.replace(previous,()=>text).replace(/\n$/,''):box.value+(text&&box.value?'\n':'')+text;
      previous=text;
      all.textContent=chosen.length===checks.length?'清空':'全选';
      q('.actions span').textContent='已选 '+chosen.length+' / '+checks.length+' 项';
    }
    all.onclick=()=>{const v=!checks.every(c=>c.checked);checks.forEach(c=>c.checked=v);update()};
    root.querySelectorAll('.lootrow input').forEach(el=>{
      el.oninput=update;
      if(el.type==='number')el.onchange=()=>{el.value=Math.min(+el.max,Math.max(1,Math.trunc(+el.value)));update()};
    });
    update();
  }
  if(entry.id==='roster'){
    const picker=q('select'),levels=['普通人物','重要人物','核心人物'];
    picker.onchange=()=>{
      const n=picker.value,i=[1,0,2][picker.selectedIndex];
      q('.rank').textContent=levels[i];
      const cmds=levels.slice(i+1).map(l=>['升为'+l,'将'+n+'的人物重要性提升为'+l]);
      if(i)cmds.push(['降低一档','降级'+n+'人物重要性']);
      cmds.push(['锁定等级','锁定'+n+'人物重要性'],['关注','特别关注'+n]);
      q('.chips').replaceChildren(...cmds.map(([label,cmd])=>{
        const btn=document.createElement('button');btn.type='button';btn.textContent=label;
        btn.onclick=()=>append('（'+cmd+'）');return btn;
      }));
    };
    picker.onchange();
  }
  if(entry.id==='run'){
    const start=q('[data-run]'),stop=q('[data-stop]'),retry=q('[data-retry]'),text=q('[role=status]');
    start.onclick=()=>{start.disabled=retry.disabled=true;stop.disabled=false;text.textContent='试演中 · 正在结算，点击停止可查看重试操作。'};
    stop.onclick=()=>{start.disabled=retry.disabled=false;stop.disabled=true;text.textContent='结算中止 · 本轮尚未提交。'};
    retry.onclick=()=>{retry.disabled=true;text.textContent='试演结束 · 已重试结算。'};
  }
}
