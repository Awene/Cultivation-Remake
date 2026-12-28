import { icon as original } from '../../character/profile/icons.mjs';
import { portrait } from './art.mjs';
import { 队名, HP, maxHP, 队号 } from './model.mjs';
import { 阵法维持费 } from '../arts.mjs';
const paths={
  flag:'M5 22V3c6-4 9 4 16 0v11c-7 4-10-4-16 0',
  upload:'M12 16V3L7 8m5-5 5 5M4 15v5h16v-5', edit:'m4 16 12-12 4 4-12 12-5 1zM13 7l4 4',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.1',
  step:'M5 4l12 8-12 8zM20 4v16',run:'M3 5l9 7-9 7zM12 5l9 7-9 7z',pause:'M8 4v16M16 4v16',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
  people:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20q0-6 8-6t8 6M17 5q5 3 0 6M19 14q4 1 4 6',
  chart:'M3 21h18M6 17V9m6 8V3m6 14v-6',
  target:'M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 11v2',
  brain:'M12 6a4 4 0 1 0-8 2q-4 4 0 8a4 4 0 1 0 8 1zm0 0a4 4 0 1 1 8 2q4 4 0 8a4 4 0 1 1-8 1M4 8l3 2m13 6-4-2m-8 0 4-1m0-4 4-2',
  down:'M5 9l7 7 7-7',more:'M5 12h.2M12 12h.2M19 12h.2',eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
};
export function I(k){return paths[k]?`<svg class="ico ${k}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`:original(k)}
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt=x=>typeof x==='number'?x.toLocaleString('zh-CN',{maximumFractionDigits:1}):esc(x);
export const json=x=>esc(JSON.stringify(x,null,2));
const pct=(a,b)=>b?Math.min(100,Math.max(0,100*a/b)):0;
const pad=n=>String(n).padStart(2,'0');
const title=(id,n)=>`<h3>${I(id)}${n}</h3>`;
const entry=(k,v)=>`<div class="pair"><span>${esc(k)}</span><b>${fmt(v)}</b></div>`;
const chip=x=>`<small class="tag">${esc(x)}</small>`;
const empty=x=>`<p class="empty">${x}</p>`;
const meter=(a,b,k)=>`<div class="meter ${k}"><b style="width:${pct(a,b)}%"></b></div>`;
export const realm=u=>u.pet?.境界??(u.p.修炼进度.大境界+(u.p.修炼进度.大境界==='凡人'?'':u.p.修炼进度.小境界));
function avatar(u) {
  return `<span class="ava">${u.pet?I(u.pet.兽?'companions':'shield'):portrait(u)}</span>`;
}
const badge=(u,id=u?.id)=>`<span class="badge t${u?.队??0}">${esc(id)}</span>`;
const teamList=units=>队名.map((name,i)=>({name,i,members:units.filter(u=>u.队===i)})).filter(t=>t.members.length);
function 阵效(e) {
  const scope=e.触发==='阵法轮初'?'轮初':e.触发==='阵法光环'?'光环':e.触发==='阵法自身'?'本阵':'运转';
  const effect=e.修正?e.修正+e.数值:e.施加状态?e.施加状态+' '+e.层数+' 层':e.驱散?'驱散'+e.驱散.状态:
    Object.entries(e).filter(([k])=>!['目标','触发'].includes(k)).map(([k,v])=>k+' '+v+(k==='反伤'?'%':'')).join('、');
  return [scope,e.目标==='本阵'?'':e.目标,effect].filter(Boolean).join(' · ');
}
function 阵列(f,team) {
  return Object.entries(f.阵法).filter(([,x])=>x.阵营===team).map(([id,x])=>{
    const art=f.存档.功法库[x.功法],base=art.基础数值,cap=base.灵气容量;
    const owner=x.维持者.join('、')||'环境阵';
    return `<details class="formation" data-field="${esc(id)}"><summary><div class="line">${I('art')}<strong>${esc(art.名称)}</strong><span class="grow"></span>${chip(x.状态)}</div>
      <div class="pool mana">${I('drop')}${meter(x.灵气,cap,'mp')}<span>${fmt(x.灵气)}<i> / ${fmt(cap)}</i></span></div>
      <div class="muted">${esc(owner)} · 每轮耗灵 ${阵法维持费(art)}</div></summary>
      <div>基础坚韧 ${base.坚韧度} · 覆盖 ${base.作用范围??1} 人 · ${esc(art.五行)}</div>
      ${(art.特殊效果??[]).map(e=>'<div>'+esc(阵效(e))+'</div>').join('')}
      <small>${esc(id)}</small></details>`;
  }).join('');
}
export function 队列(game,units,id,orders,f=game.frames.at(-1)) {
  const neutral=阵列(f,'无主');
  return teamList(units).map(({i,name,members})=>`<section class="team t${i}">
    <div class="line teamBar">${I('flag')}<b>${name}队</b><span>${members.filter(u=>u.在场).length} / ${members.length}</span>
      <button title="为${name}队添加一位与本队首人同境界的 NPC" data-random="${i}">${I('dice')}随机 NPC</button>
      <button title="自定义添加到${name}队" aria-label="添加到${name}队" data-add="${i}">${I('plus')}</button></div>
    ${阵列(f,队号(i))}
    ${members.map(u=>`<button class="unit ${u.离场?'out':''} ${u.主人?'pet':''}" data-select="${esc(u.id)}" aria-current="${id===u.id}">
      <div class="line">${avatar(u)}<div class="grow"><div class="line name"><strong>${esc(u.id)}</strong>${game.config.玩家名===u.id?chip('我'):''}${orders[u.id]?I('flag'):''}</div>
        <div class="muted">${realm(u)} · ${esc(u.p.类别??u.p.战斗倾向[0]??'散修')}</div></div>
        <span class="will">${esc(u.离场??game.config.名单[u.index]?.意愿??'随行')}</span></div>
      <div class="pool">${I(u.pet&&!u.pet.兽?'shield':'heart')}${meter(HP(u.x),maxHP(u.x),'hp')}<span>${fmt(HP(u.x))}<i> / ${fmt(maxHP(u.x))}</i></span></div>
      <div class="pool mana">${I('drop')}${meter(u.x?.灵气,u.灵气上限,'mp')}<span>${fmt(u.x?.灵气)}<i> / ${fmt(u.灵气上限)}</i></span></div>
    </button>`).join('')}</section>`).join('')+(neutral?'<section class="team neutral"><div class="line teamBar"><b>无主阵 · 全场</b></div>'+neutral+'</section>':'');
}
export function 山门(units,f){
  const teams=teamList(units);
  const line=({name,members})=>{
    const alive=members.filter(u=>u.在场);
    return `<div class="side"><strong>${name}队</strong><span>${alive.length} / ${members.length} 在场</span></div>`;
  };
  const current=f.结局?.胜方;
  return `<div class="skyline ${teams.length>2?'multi':''}">${teams.map(line).join('')}</div>
    <div class="sun">${f.结局?'<b class="finish">'+(current?队名[Number(current.slice(-1))-1]+'胜':'终局')+'</b>':f.秒?'<b>'+pad(f.秒)+'</b><span>回 合</span>':'<b class="finish">备战</b>'}</div>`;
}
const equipId=x=>typeof x==='string'?x:x?.装备ID??x?.名称;
export function 侧栏(u,config) {
  const {id,x,p,队,主人}=u;
  return `<div class="bar"><h2>${I('overview')}单位详情</h2>${主人?`<button class="subtle" data-select="${esc(主人)}">查看主人</button>`:`<button class="subtle" data-edit="${u.index}">${I('edit')}编辑人物</button>`}</div>
  <div class="bio t${队}"><div class="line">${avatar(u)}<div><div class="line"><strong>${esc(id)}</strong>${chip(队名[队]+'队')}</div>
    <div class="muted">${realm(u)} · ${esc(p.天资??u.pet?.单位.品质+'品')} · ${esc(p.同阶实力??p.类别)}</div></div></div>
    ${[['hp',u.pet&&!u.pet.兽?'结构':'气血',HP(x),maxHP(x)],['mp','灵气',x?.灵气,u.灵气上限]].map(([k,label,value,max])=>`<div class="statline ${k}"><span>${label}</span><strong>${fmt(value)} <i>/ ${fmt(max)}</i></strong></div>${meter(value,max,k)}`).join('')}
    <div class="states">${x?.离场?chip(x.离场):u.状态.length?u.状态.map(s=>`<span class="tag" title="${esc(JSON.stringify(s))}">${esc(s.显示名??s.名称)} ×${s.层数}</span>`).join(''):'<span class="muted">暂无状态</span>'}</div>
  </div>`;
}
export function 内容(u,tab,game,f){
  const {p,x,pet,sample}=u;
  const {物品库,功法库}=f.存档;
  if(tab===0){
    const goal=u.slot.战斗目标;
    const fields=Object.values(f.阵法).filter(x=>x.维持者.includes(u.id));
    return `<div class="pairs">${entry('战斗意愿',game.config.名单[u.index]?.意愿??'随主人')}${entry('遁速',x.遁速)}
    ${entry('目标',goal?goal.类型+' '+(goal.目标??''):'自主') }${entry(p.寿元?'余寿':'完整度',p.寿元?(x.寿命-p.寿元.年龄)+' 年':x.完整度+'%')}
    ${p.种族?entry('种族',p.种族)+entry('原身',p.原身??'—'):''}
    ${p.灵根?entry('灵根',p.灵根.品阶)+entry('五行',p.灵根.五行?.join('')||'未检测'):''}</div>
    ${fields.map(field=>{
      const art=功法库[field.功法];
      return title('art',esc(art.名称))+entry(field.状态,field.灵气+' / '+art.基础数值.灵气容量)+entry('维持者',field.维持者.join('、'));
    }).join('')}
    ${title('skills','基础属性')}<div class="attrs">${Object.entries(p.属性).map(([k,v])=>`<div><span>${esc(k)}</span><strong>${fmt(v)}</strong></div>`).join('')}</div>
    ${title('battle','战斗技艺')}<div class="skillList">${Object.entries(p.技艺.战斗类).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div><span>${esc(k)}</span>${meter(v,Math.max(1,...Object.values(p.技艺.战斗类)),'skill')}<b>${fmt(v)}</b></div>`).join('')}</div>
    ${p.生平?.length?title('scroll','生平')+'<div class="chips">'+p.生平.map(chip).join('')+'</div>':''}
    ${pet?title('companions','随行')+entry('主人',u.主人)+entry('体型',p.体型):''}
    ${u.状态.length?title('art','状态明细')+`<pre>${json(u.状态)}</pre>`:''}`;
  }
  const item=(k,d,sub,words,more='')=>`<details class="item"><summary><span class="quality q${esc(d.品质)}">${esc(d.品质??'·')}</span><div><strong>${esc(d.名称)}</strong><p>${esc(sub)}</p></div>${I('down')}</summary><div class="more">${esc(d.描述)}${more}${(words??[]).map(s=>'<p>'+esc(s.描述??s)+'</p>').join('')}<details><summary>定义 · ${esc(k)}</summary><pre>${json(d)}</pre></details></div></details>`;
  if(tab===1){
    if(pet)return pet.部件.map(d=>item('天然',d,d.五行+'系 · 精华 '+d.总量)).join('');
    return Object.entries(u.装备栏).map(([slot,key])=>{
      const id=equipId(key), ins=p.持有.装备[id], def=物品库[ins?.物品ID];
      if(!def)return '';
      return item(id,def,slot+' · '+def.大境界+' · 完整度 '+(ins.完整度??100)+'%',sample.结果.物品词条[id],
        '<p>'+Object.entries(def.五行精华).map(([k,v])=>k+' '+fmt(v)).join('　')+'</p>');
    }).join('')||empty('没有穿戴装备');
  }
  if(tab===2)return p.持有.功法.map((key,i)=>{
    const d=功法库[key], run=Object.values(p.运转功法??{}).includes(key);
    return item(key,d,[d.类型,d.五行,run?'运转中':d.消耗??'无消耗'].join(' · '),
      sample?.结果.功法搭配.词条[key]??pet?.技能[i]?.词条,
      '<p>'+Object.entries(d.基础数值??{}).map(([k,v])=>esc(k)+' '+fmt(v)).join('　')+'</p>');
  }).join('')||empty('暂无功法');
  if(pet)return `<p class="empty">与 ${esc(u.主人)} 共用行囊</p>`;
  const worn=new Set(Object.values(u.装备栏).map(equipId));
  return Object.entries(p.持有.物品).map(([id,n])=>item(id,物品库[id],物品库[id].类型+' × '+n,sample.结果.物品词条[id])).join('')
    +Object.entries(p.持有.装备).filter(([id])=>!worn.has(id)).map(([id,v])=>item(id,物品库[v.物品ID],'未装备 · 完整度 '+v.完整度+'%',sample.结果.物品词条[id])).join('')||empty('行囊为空');
}

export function 动作名(a,save){
  const label=[a.燃血?'燃血':'',a.类型==='攻击'?'':a.类型,a.方式,save.功法库[a.功法]?.名称??save.物品库[a.物品]?.名称??a.名称,
    a.部位,a.目标位置].filter(Boolean).join(' · ');
  return label+(a.目标?' → '+a.目标:'');
}
const 攻击量=e=>e.实扣气血??e.实扣结构??(e.事件==='反伤'?e.实扣:0);
const 治疗量=e=>e.修复??e.实回气血??(e.资源==='气血'?e.实回??0:0);
const unitName=(units,id)=>badge(units.find(x=>x.id===id),id);
const sequence=(units,f)=>`<div class="line sequence"><b>${I('wind')}行动顺序</b><div>${f.顺序.map(id=>unitName(units,id)).join(I('right'))}</div></div>`;
function 分组(events) {
  const groups=[];
  for (const e of events) {
    const last=groups.at(-1);
    const actor=e.行动者||e.阵法ID||'';
    if(last && last.actor===actor && last.phase===e.阶段)last.events.push(e);
    else groups.push({actor,phase:e.阶段,events:[e]});
  }
  return groups;
}
function 实践明细(units,f,filter=''){
  if(!f) return '';
  const 显示=n=>!filter||n===filter;
  const 结束=!!f.结局;
  const rows=结束?(f.技艺成长??[]).filter(x=>显示(x.人物)):
    Object.entries(f.存档?.战况?.技艺实践??{}).filter(([人])=>显示(人)).flatMap(([人物,表])=>
      Object.entries(表).map(([技艺,次数])=>({人物,技艺,有效次数:Object.values(次数).reduce((a,b)=>a+b,0)})));
  if(!rows.length)return '';
  return '<div class="practice">'+title('battle',结束?'战后技艺成长':'技艺实践 · 待战后结算')+
    rows.map(x=>'<div class="line">'+unitName(units,x.人物)+'<b>'+esc(x.技艺)+'</b><span class="muted">'+x.有效次数+' 次</span>'+
      (结束?'<span class="grow"></span><span>'+fmt(x.原值)+' → '+fmt(x.新值)+'</span><strong>+'+fmt(x.实得)+'</strong>':'')+'</div>').join('')+
    '<p class="hint">'+(结束?'熟练度已计入人物，未满一点的部分留到下次。':'每人每轮每门最多记一次。战斗结束后按使用次数分配，每人全场合计最多为本境基数的 2%。')+'</p></div>';
}

export function 战报(units,f,filter,verbose) {
  const match=e=>e.目标===filter || e.来源===filter || e.阵法ID===filter || e.目标列表?.includes(filter)
    || e.维持者?.includes(filter) || f.阵法索引[e.阵法ID??e.行动者]?.维持者.includes(filter);
  const groups=分组(f.战报).filter(g=>!filter||filter===g.actor||g.events.some(match));
  if(!f.战报.length) return sequence(units,f)+`<div class="ready">${title('flag','开局部署')}${f.顺序.map((id,i)=>{
    const u=units.find(x=>x.id===id);
    return `<div class="line"><b>${pad(i+1)}</b>${unitName(units,id)}<span>${u.p.类别??u.p.战斗倾向?.[0]??'散修'} · ${realm(u)}</span><div class="grow"></div>遁速 ${fmt(u.x.遁速)}</div>`;
  }).join('')}<p class="muted">推进一轮会立即结算。未指定的行动由托管补齐。</p></div>`;
  const rows=groups.map(({actor,phase,events})=>{
    if(!verbose&&events.every(x=>x.事件==='跳过'))return '';
    const hit=events.find(x=>x.事件==='命中');
    const key=hit??events.find(x=>['无效','离场','辅助','逃跑','求饶','换装','使用','物品','结阵','保护','放出','挣脱','俘获','干扰','结束'].includes(x.事件))??events[0];
    const text=hit?hit.文本.split('  d20(')[0]:key.文本;
    const loss=events.reduce((a,e)=>a+攻击量(e),0);
    const heal=events.reduce((a,e)=>a+治疗量(e),0);
    const detail=events.filter(e=>e.事件!=='跳过').map(e=>`<div><b>${esc(e.事件)}</b><span>${esc(e.文本)}</span></div>`).join('');
    const field=f.阵法索引[actor];
    const colors=units.find(u=>u.id===actor)?.队??队名.findIndex((_,i)=>队号(i)===field?.阵营);
    const label=hit?.结果??key.事件;
    const style=['未命中','无效'].includes(label)?'gray':label==='暴击'?'crit':'';
    const ico=hit?'sword':phase==='额外'?'art':phase==='轮末'?'clock':'shield';
    return `<details class="event t${colors??0}" ${verbose?'open':''}><summary>
      <span class="dot">${I(ico)}</span><div class="eventBody">
      <div class="line eventTitle"><b>${esc(field?f.存档.功法库[field.功法].名称:actor||phase)}</b><span class="phase">${esc(phase)}${['主要','额外'].includes(phase)?'行动':''}</span>
      <span class="label ${style}">${esc(label)}</span><span class="grow"></span>${loss?'<strong class="loss">−'+fmt(loss)+'</strong>':heal?'<strong class="gain">+'+fmt(heal)+'</strong>':''}</div>
      <div class="sentence">${esc(text)}</div>
      ${hit?`<div class="roll">攻骰 ${hit.攻骰} + ${hit.攻加值} = <b>${hit.攻分}</b> <i>/</i> ${hit.守骰===null?'放弃防御':'守骰 '+hit.守骰+' + '+hit.守加值+(hit.难度?' + '+hit.难度:'')+' = <b>'+hit.守分+'</b>'}</div>`:''}
      </div>${I('down')}</summary><div class="lines">${detail||'跳过'}</div></details>`;
  }).join('');
  return (f.结局?实践明细(units,f,filter):'')+sequence(units,f)+(rows||empty('当前没有匹配的行动，试试展开明细或切换单位'));
}

export function 决策(units,f,filter) {
  const field=f.阵法索引[filter];
  const touches=a=>a.目标===filter || (field && a.类型==='结阵' && a.功法===field.功法);
  const list=f.决策.filter(d=>!filter||d.行动者===filter||field&&(touches(d.动作)||d.候选?.some(c=>touches(c.动作))));
  if(!list.length)return empty('当前没有决策记录');
  return '<p class="hint">列出评分最高的五个候选，绿色为选中项。额外行动比较消耗品和结阵收益。改令和实际结果见战报。</p>'+list.map(d=>{
    const a=d.动作, name=动作名(a,f.存档);
    return `<details class="choice" ${d.候选?.length?'open':''}><summary>${unitName(units,d.行动者)}<span>${d.阶段} · ${d.来源}</span><b>${esc(name)}</b>${I('down')}</summary>
      ${d.撤退?'<p>正在撤退，优先干扰追兵并脱战。</p>':''}
      ${(d.候选??[]).map(c=>`<div class="candidate ${JSON.stringify(c.动作)===JSON.stringify(a)?'win':''}"><span>${esc(动作名(c.动作,f.存档))}${c.动作.装备?' · '+esc(f.存档.物品库[c.动作.装备]?.名称??c.动作.装备):''}${c.理由?'<br><small>'+esc(c.理由)+'</small>':''}</span><span class="grow"></span>${c.灵气?'<small>灵气 '+fmt(c.灵气)+'</small>':''}<b>${c.评分.toFixed(2)}</b></div>`).join('')}
      <details><summary>动作参数</summary><pre>${json(a)}</pre></details></details>`;
  }).join('');
}

export function 统计(units,frames) {
  const fields=new Map();
  for (const f of frames) for (const [id,x] of Object.entries(f.阵法索引??{})) {
    const 队=队名.findIndex((_,i)=>队号(i)===x.阵营);
    fields.set(id,{id,队,label:f.存档.功法库[x.功法].名称+' · '+(队名[队]??'无主')});
  }
  const rows=[...units,...fields.values()].map(u=>({u,hits:0,count:0,damage:0,taken:0,heal:0,cost:0,items:0,breach:0}));
  const get=id=>rows.find(r=>r.u.id===id);
  for(const f of frames) for(const e of f.战报){
    const a=get(e.事件==='反伤'?e.来源:e.行动者), b=get(e.目标);
    if(b)b.taken+=攻击量(e);
    if(!a)continue;
    if(['破阵','攻阵'].includes(e.事件))a.breach+=e.实扣灵气;
    if(e.事件==='命中'){a.count++;if(e.结果!=='未命中')a.hits++}
    if(e.事件==='物品')a.items++;
    a.damage+=攻击量(e);
    a.heal+=治疗量(e);
    a.cost+=e.消耗?.寿命??0;
  }
  const max=Math.max(1,...rows.map(r=>r.damage));
  return 实践明细(units,frames.at(-1))+`<div class="chart">${title('chart','累计直接伤害')}${rows.sort((a,b)=>b.damage-a.damage).map(r=>`<div class="line t${r.u.队}">${badge(r.u,r.u.label??r.u.id)}${meter(r.damage,max,'skill')}<b>${fmt(r.damage)}</b></div>`).join('')}
    <table><thead><tr><th>单位</th><th>命中</th><th>承伤</th><th>治疗</th><th>削阵</th><th>用物</th><th>耗寿</th></tr></thead><tbody>
    ${rows.map(r=>`<tr title="${esc(r.u.id)}"><td>${esc(r.u.label??r.u.id)}</td><td>${r.u.label?'—':r.hits+'/'+r.count}</td><td>${fmt(r.taken)}</td><td>${fmt(r.heal)}</td><td>${fmt(r.breach)}</td><td>${r.items}</td><td>${r.cost} 年</td></tr>`).join('')}</tbody></table>
    <p class="hint">统计至当前回放位置。阵法单独统计直接伤害、反伤和治疗。削阵为攻击实际扣除的阵法灵气。周期损耗见战报，治疗含结构修复，耗寿只计动作付费。</p></div>`;
}
