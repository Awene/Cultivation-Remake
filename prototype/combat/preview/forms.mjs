import { I, esc } from './views.mjs';
import { 字段, 境界项, 队名, 队号, 意愿, 随机姓名, 默认境界, randomSeed, 试阵, 阵态 } from './model.mjs';
import { 指定准备 } from '../preparation.mjs';
import { 行动限制 } from '../status.mjs';

const $=id=>document.getElementById(id);
const val=id=>$(id)?.value;
const btn=(id,text,cls='')=>`<button type="button" id="${id}" class="${cls}">${text}</button>`;
export function options(arr,selected) {
  return arr.map(x=>{
    const [k,t]=Array.isArray(x)?x:[x,x];
    return `<option value="${esc(k)}" ${String(selected)===String(k)?'selected':''}>${esc(t)}</option>`;
  }).join('');
}
const field=(label,body,full=false)=>`<label class="${full?'full':''}"><span>${label}</span>${body}</label>`;
const select=(id,label,arr,s,required=false)=>field(label,`<select id="${id}" ${required?'required':''}>${options(arr,s)}</select>`);
const input=(id,label,v,attrs='',full=false)=>field(label,`<input id="${id}" value="${esc(v)}" ${attrs}>`,full);
const whole=(id,label,v,min,max,req=false)=>input(id,label,v,`type="number" min="${min}" max="${max}" ${req?'required':''}`);
const grid=content=>'<div class="grid">'+content+'</div>';
const check=(id,label,on=false)=>`<label class="check"><input type="checkbox" id="${id}" ${on?'checked':''}>${label}</label>`;
const list=s=>[...new Set(s.split(/[、，,;；\s]+/).filter(Boolean))];
const random=['','随机'];
const emptyName=[['','无可用项']];
export function dialog(title,body,ok,submit,left='') {
  $('caption').textContent=title;
  $('body').innerHTML=body+'<div id="invalid" hidden role="alert"></div>';
  $('body').scrollTop=0;
  $('actions').innerHTML=left+'<span class="grow"></span>'+btn('cancel',ok?'取消':'关闭')+(ok?`<button type="submit" class="main">${esc(ok)}</button>`:'');
  $('cancel').onclick=$('close').onclick=()=>$('dialog').close();
  $('form').onsubmit=e=>{
    e.preventDefault();
    try { submit?.(); $('dialog').close() }
    catch(err){$('invalid').textContent=err.message;$('invalid').hidden=false;$('invalid').scrollIntoView({block:'nearest'})}
  };
  if(!$('dialog').open)$('dialog').showModal();
}

function 更新维持者(config,old,member) {
  if (!config.布阵) return;
  config.布阵=config.布阵.filter(x=>{
    if (x.队!==-1 && !config.名单.some(m=>m.队===x.队)) return false;
    if (!x.维持者.includes(old)) return true;
    x.维持者=x.维持者.flatMap(id=>id!==old?[id]:member?.队===x.队?[member.请求.姓名]:[]);
    return x.维持者.length>0;
  });
}

export function 编辑(config,index,team,imported,apply) {
  const old=config.名单[index], row=old??imported;
  const req=row?.请求??{L:默认境界(config.名单,team)};
  const preset=key=>[random,...字段[key].enum];
  const fight=req.战斗倾向?.slice()??[];
  const choices=()=>字段.战斗倾向.items.enum.map(k=>{
    const order=fight.indexOf(k)+1;
    return `<button type="button" data-skill="${k}" aria-pressed="${!!order}">${order?order+' ':''}${k}</button>`;
  }).join('');
  const sex=v=>v===undefined?'':String(v);
  const genders=[['','自动'],['true','保有'],['false','已失'],['null','无']];
  const content='<div class="personForm">'+grid(
    input('person','姓名',req.姓名??'','maxlength="32" placeholder="留空随机取名"')+
    select('team','队伍',队名.map((k,i)=>[i,k+'队']),row?.队??team)+
    select('race','种族',字段.种族.enum,req.种族??'人族')+
    input('origin','原身',req.原身,'placeholder="如赤尾狐、域外天魔" maxlength="48"')+
    select('realm','境界',境界项,req.L)+select('power','同阶实力',preset('同阶实力'),req.同阶实力)+
    select('talent','天资',preset('天资'),req.天资)+select('element','五行倾向',preset('五行倾向'),req.五行倾向)+
    select('will','战斗意愿',意愿,row?.意愿??'正常')+
    field('人物种子',`<div class="line"><input type="number" id="personSeed" required min="0" max="4294967295" value="${esc(row?.编号??randomSeed())}">${btn('shuffle',I('dice'))}</div>`)+
    field('战斗倾向 · 按点击顺序分配熟练度',`<div class="choices" id="styles">${choices()}</div>`,true)+
    input('life','生平 · 留空随机，多个用顿号分隔',req.生平?.length===0?'[]':req.生平?.join('、'),'placeholder="驯兽师、机关师、独行等" list="lifeList"',true)+
    '<datalist id="lifeList">'+options(['驯兽师','机关师','驭鬼师','魂幡修士','炼尸师','生产灵兽','独行','身负重伤','屡次燃寿'])+'</datalist>'+
    input('words','功法关键词',req.关键词?.join('、'),'placeholder="灼烧、引爆"')+
    input('prod','生产倾向',req.生产倾向?.join('、'),'placeholder="炼器、医术"')+
    select('yin','元阴',genders,sex(req.元阴))+select('yang','元阳',genders,sex(req.元阳)))+
    '<h3>初始资源 · 留空沿用生成值</h3>'+grid(whole('hp','气血百分比',row?.气血,1,100)+whole('mp','灵气百分比',row?.灵气,0,100)+whole('age','剩余寿命（年）',row?.余寿,1,99999999)+
    check('player','设为玩家，启用托管保护',!!old&&config.玩家名===req.姓名))+
    '<p class="hint">'+(config.名单.length?'保存后从开局重新推演，其他人物的生成条件不变。':'加入首位人物后会替换当前战局。再添加对手即可开始。')+'</p></div>';
  dialog(!config.名单.length?'新建战局 · 首位人物':old?'编辑人物':'添加参战人物',content,old?'保存并重置':'加入战局',()=>{
    const 姓名=val('person').trim()||随机姓名(new Set(config.名单.map(x=>x.请求.姓名)));
    const 请求={姓名,L:+val('realm')};
    if(val('race')!=='人族')请求.种族=val('race');
    if(val('origin').trim())请求.原身=val('origin').trim();
    for(const [id,k] of [['power','同阶实力'],['talent','天资'],['element','五行倾向']])if(val(id))请求[k]=val(id);
    for(const [id,k] of [['yin','元阴'],['yang','元阳']])if(val(id))请求[k]=JSON.parse(val(id));
    if(fight.length)请求.战斗倾向=fight;
    for(const [id,k] of [['life','生平'],['words','关键词'],['prod','生产倾向']])if(val(id).trim())请求[k]=val(id).trim()==='[]'?[]:list(val(id));
    const next=structuredClone(config);
    const member={请求,队:+val('team'),编号:+val('personSeed'),意愿:val('will')};
    for(const [id,k] of [['hp','气血'],['mp','灵气'],['age','余寿']])if(val(id))member[k]=+val(id);
    next.名单[old?index:next.名单.length]=member;
    if(old)更新维持者(next,req.姓名,member);
    if(old)for(const event of next.环境伤害??[])if(Array.isArray(event.目标))event.目标=event.目标.map(id=>id===req.姓名?请求.姓名:id);
    if($('player').checked)next.玩家名=请求.姓名;
    else if(old&&next.玩家名===req.姓名)next.玩家名='';
    apply(next,请求.姓名);
  },old?btn('remove','移出战局','danger'):'');
  $('styles').onclick=e=>{
    const key=e.target.dataset.skill;
    if(!key)return;
    e.preventDefault();
    fight.includes(key)?fight.splice(fight.indexOf(key),1):fight.push(key);
    $('styles').innerHTML=choices();
  };
  $('shuffle').onclick=()=>$('personSeed').value=randomSeed();
  if(old)$('remove').onclick=()=>{
    if(config.名单.length===1){$('remove').textContent='至少保留一人';return}
    const next=structuredClone(config);
    next.名单.splice(index,1);
    更新维持者(next,req.姓名);
    next.环境伤害=next.环境伤害?.filter(e=>{
      if(!Array.isArray(e.目标))return true;
      e.目标=e.目标.filter(n=>n!==req.姓名);
      return e.目标.length;
    });
    if(next.玩家名===req.姓名)next.玩家名='';
    if(!confirm('移出'+req.姓名+'并重置当前战局？'))return;
    apply(next);$('dialog').close();
  };
}

export function 布阵(config,apply) {
  const groups=[...new Set(config.名单.map(x=>x.队))].sort().concat(-1);
  const rows=groups.map(i=>{
    const saved=config.布阵?.find(x=>x.队===i);
    const owners=config.名单.map(({队,请求},j)=>队===i?check('owner'+j,esc(请求.姓名),saved?.维持者.includes(请求.姓名)):'').join('');
    return '<h3>'+(i===-1?'无主阵 · 影响全场':队名[i]+'队')+'</h3>'+grid(
      select('field'+i,'试验功法',[['','不布阵'],...Object.keys(试阵)],saved?.阵名)+
      select('ready'+i,'初始状态',i===-1?阵态.slice(0,2):阵态,saved?.起始))+
      (owners?'<div class="owners">'+owners+'</div>':'');
  });
  dialog('开局布阵','<p class="hint">勾选者会学会同一门测试功法并共同维持。选择「只传授」可观察托管何时主动结阵。无人勾选时为该队的环境阵。</p>'+
    rows.join('')+'<p class="hint">试阵采用地品，按维持者最低大境界生成。环境阵参考所在队伍，无主阵参考全场。凡阶改用低预算效果。应用后回到开局。</p>',
    '应用并重置',()=>{
      const 布阵=groups.filter(i=>val('field'+i)).map(队=>({队,阵名:val('field'+队),起始:val('ready'+队),
        维持者:config.名单.flatMap((x,j)=>x.队===队 && $('owner'+j).checked?[x.请求.姓名]:[])}));
      apply({...config,布阵});
    },btn('clearFields','全部清空'));
  $('clearFields').onclick=()=>{
    for (const i of groups) $('field'+i).value='';
    for (const el of $('body').querySelectorAll('input')) el.checked=false;
  };
}

export function 设置(config,apply){
  const ev=config.环境伤害?.[0];
  const old=境界项.find(([,k])=>k===ev?.大境界+(ev?.小境界??'前期'));
  dialog('战局设置',grid(select('hero','玩家身份',[['','旁观 · 全员 NPC'],...config.名单.map(x=>x.请求.姓名)],config.玩家名)
    +select('use','自动使用消耗品',['仅NPC','全部','关闭'],config.自动用物))+
    '<p class="hint">连续托管会在玩家及出战同伴遇险时暂停。手动推进一轮直接结算，可能致死。</p>'+
    '<h3>环境伤害</h3>'+grid(input('weather','事件名称',ev?.名称,'placeholder="留空关闭，例如落雷"')+
      select('level','威力境界',境界项,old?.[0]??2)+select('element','五行',['金','木','水','火','土','混沌'],ev?.五行??'木')+
      whole('length','持续轮数 · 0 为永久',ev?.剩余轮数===null?0:ev?.剩余轮数??3,0,999,true)+
      select('victim','受击目标',['全场','随机一人',...config.名单.map(x=>x.请求.姓名)],ev?.目标??'全场')+
      select('pos','受击位置',[random,'头部','上身','下身','足部'],ev?.部位))+
    '<p class="hint">应用设置将清空当前回放，人物样本保持不变。</p>','应用并重置',()=>{
      const next=structuredClone(config);
      next.玩家名=val('hero');next.自动用物=val('use');
      const 级=$('level').selectedOptions[0].text;
      next.环境伤害=val('weather').trim()?[{名称:val('weather').trim(),大境界:级.slice(0,2),...(级.length>2&&{小境界:级.slice(2)}),
        五行:val('element'),目标:$('victim').selectedIndex<2?val('victim'):[val('victim')],剩余轮数:+val('length')||null,...(val('pos')&&{部位:val('pos')})}]:[];
      apply(next);
    });
}
const equipped=x=>typeof x==='string'?x:x?.装备ID??x?.名称;
export function 下令(game,f,u,units,current,submit) {
  const {p,id}=u, {功法库,物品库}=f.存档;
  const active=units.filter(x=>x.在场);
  const enemy=active.filter(x=>x.队!==u.队).map(x=>x.id);
  const allies=active.filter(x=>x.队===u.队).map(x=>x.id);
  const other=allies.filter(x=>x!==id);
  const formations=Object.entries(f.阵法);
  const fields=formations.filter(([,x])=>x.阵营!==队号(u.队))
    .map(([key,x])=>[key,'阵法 · '+功法库[x.功法].名称+' · '+x.阵营+' · '+x.灵气+' 灵气']);
  const all=active.map(x=>x.id);
  const owner=f.存档.人物[u.主人??id];
  const supplies=Object.entries(owner.持有.物品).map(([k,n])=>[k,物品库[k].名称+' × '+n]);
  const item=supplies.filter(([key])=>物品库[key].类型==='消耗品');
  const cargo=[...supplies,...Object.entries(owner.持有.装备).map(([k,d])=>[k,'装备 · '+物品库[d.物品ID].名称])];
  const recipients=all.filter(n=>n!==(u.主人??id)&&!!f.存档.人物[n]);
  const arts=k=>p.持有.功法.filter(key=>功法库[key]?.类型===k).map(key=>[key,功法库[key].名称+' · '+(功法库[key].消耗??'无消耗')]);
  const a=current?.主要??{}, b=current?.额外??{}, target=current?.战斗目标;
  const auto=['','托管'];
  const controls=u.状态.map(s=>s.名称).filter(k=>行动限制.includes(k));
  const moves=[auto,'攻击','精准','留手','破甲','干扰','俘获'];
  if(other.length)moves.push('保护');
  if(arts('辅助').length)moves.push('辅助');
  if(controls.length)moves.push('挣脱');
  moves.push('跳过');
  if(game.config.玩家名===id)moves.push('以伤换伤');
  const extra=[auto];
  if(item.length)extra.push('使用');
  if(p.类别!=='傀儡')extra.push('聚气');
  extra.push('逃跑');
  const slot=formations.find(([,x])=>x.维持者.includes(id))?.[1];
  const join=arts('阵法').filter(([k])=>!slot || (slot.功法===k && slot.灵气<功法库[k].基础数值.灵气容量));
  if(join.length)extra.push('结阵');
  if(slot)extra.push('撤阵');
  if(cargo.length&&recipients.length)extra.push('传递');
  const deploy=units.find(x=>x.主人===id);
  if(deploy?.在场)extra.push('收回');
  if(deploy?.离场==='收回')extra.push('放出');
  extra.push('跳过');
  const need=(k,label,arr,value)=>select(k,label,arr.length?arr:emptyName,value,true);
  const slots=[...new Set([...Object.keys(u.装备栏),'武器一','武器二','饰品一','饰品二',...Object.values(p.持有.装备).map(x=>物品库[x.物品ID]?.类型).filter(s=>s&&!['武器','饰品'].includes(s))])];
  const prepare=current?.准备??{};
  const selectKey=(map,k,d)=>Object.hasOwn(map??{},k)?map[k]??'':d??'';
  const prepHtml=u.主人?'':`<details class="prep"><summary>轮前换装与运转功法 ${I('down')}</summary>${grid(
    select('block','格挡策略',['自动','优先武器一','优先武器二','禁止'],prepare.格挡策略??u.slot.格挡策略)+
    ['心法','身法','护体'].map(k=>select('art'+k,k,[['','停运'],...arts(k)],selectKey(prepare.运转功法,k,p.运转功法[k]))).join('')+
    slots.map(k=>select('slot'+k,k,[['','卸下'],...Object.entries(p.持有.装备).flatMap(([key,ins])=>{
      const d=物品库[ins.物品ID];
      return d?.类型===k.replace(/(武器|饰品)[一二]/,'$1')&&ins.完整度!==0?[[key,d.名称]]:[];
    })],selectKey(prepare.装备栏,k,equipped(u.装备栏[k])))).join(''))}</details>`;
  const changes=()=>{
    const out={};
    if(u.主人)return out;
    if(val('block')!==(u.slot.格挡策略??'自动'))out.格挡策略=val('block');
    for(const k of ['心法','身法','护体'])if(val('art'+k)!==(p.运转功法[k]??''))(out.运转功法??={})[k]=val('art'+k)||null;
    for(const k of slots)if(val('slot'+k)!==(equipped(u.装备栏[k])??''))(out.装备栏??={})[k]=val('slot'+k)||null;
    return out;
  };
  const content='<p class="hint">动作只执行一轮，战斗目标持续到下次修改。未指定的部分交给托管。</p>'+
    grid(select('goal','战斗目标',[['','沿用目标'],['clear','恢复自主'],'击杀',...(game.config.类型==='死斗'?['俘获']:[]),...(other.length?['护卫']:[]),'拖延','撤退'],target===null?'clear':target?.类型)+'<div id="goalTarget"></div>')+
    prepHtml+'<h3>主要行动</h3>'+grid(select('move','行动',moves,a.类型)+'<div id="modeBox"></div>')+'<div id="primary" class="grid"></div>'+
    '<h3>额外行动</h3>'+grid(select('extra','行动',extra,b.类型)+'<div id="aux"></div>')+'<div id="auxTarget" class="grid"></div>';
  dialog('下达指令 · '+id,content,'保存指令',()=>{
    const plan={};
    if(val('goal'))plan.战斗目标=val('goal')==='clear'?null:{类型:val('goal'),...(val('focus')&&{目标:val('focus')})};
    const prep=changes();
    if(Object.keys(prep).length){
      指定准备(p,u.slot,new Map(p.持有.功法.map(k=>[k,功法库[k]])),物品库,prep);
      plan.准备=prep;
    }
    if(val('move')){
      const x=plan.主要={类型:val('move')};
      for(const [k,key] of [['method','方式'],['aim','目标'],['spell','功法'],['part','部位'],['armor','目标位置'],['intent','破甲目的'],['status','状态']])if(val(k))x[key]=val(k);
      if(fields.some(([k])=>k===x.目标))x.目标类型='阵法';
      if(val('weapon'))x.装备=val('weapon')==='bare'?null:val('weapon');
      if($('burn')?.checked)x.燃血=true;
      if(x.类型==='以伤换伤'&&!confirm('本轮放弃闪避与格挡，确认以伤换伤？')) throw Error('请调整主要行动');
    }
    if(val('extra')){
      const x=plan.额外={类型:val('extra')};
      if(val('cargo'))x[Object.hasOwn(owner.持有.装备,val('cargo'))?'装备':'物品']=val('cargo');
      if(val('assist'))x.目标=val('assist');
      if(fields.some(([k])=>k===x.目标))x.目标类型='阵法';
      if(val('array'))x.功法=val('array');
      if(x.类型==='放出')Object.assign(x,game.units.get(id).p.出战配置);
    }
    submit(plan);
  },btn('clear','清除指令','danger'));
  $('clear').onclick=()=>{submit({});$('dialog').close()};
  function goal(){
    const k=val('goal');
    $('goalTarget').innerHTML=['俘获','护卫','击杀'].includes(k)?need('focus','目标单位',k==='护卫'?other:enemy,target?.目标):'';
  }
  function primary(){
    const k=val('move'), method=val('method');
    const attack=!!method;
    let body='';
    if(k==='挣脱')body=need('status','状态',controls,a.状态);
    if(attack||['干扰','俘获','保护','辅助'].includes(k)){
      const targets=method==='破阵'?fields:k==='攻击'&&method!=='幻术'?[...enemy,...fields]:enemy;
      body+=need('aim','目标',k==='保护'?other:k==='辅助'?allies:targets,a.目标);
      if(k==='辅助')body+=need('spell','功法',arts('辅助'),a.功法);
      else if(attack&&method!=='破阵'){
        const spells=arts(method==='咒术'?'咒法':method);
        body+=method==='幻术'?need('spell','功法',spells,a.功法):select('spell','功法',[['','普通攻击'],...spells],a.功法);
      }
      if(['近身','御物'].includes(method)){
        const weapons=slots.map(slot=>val('slot'+slot)??equipped(u.装备栏[slot])).filter(Boolean).flatMap(key=>{
          const item=物品库[p.持有.装备[key]?.物品ID];
          return item?.攻击动作?.[method]?[[key,item.名称]]:[];
        });
        body+=select('weapon','进攻装备',[['','自动选择'],...(method==='近身'?[['bare','徒手 / 天然攻击']]:[]),...weapons],a.装备===null?'bare':a.装备);
      }
      if(k==='精准')body+=select('part','部位',method==='神识'?['头部']:['头部','上身','下身','足部'],a.部位);
      if(k==='破甲')body+=select('armor','目标位置',['武器一','武器二','头部','上身','下身','足部','上装','下装','外套','内衣','袜装'],a.目标位置)+select('intent','目的',['损坏','挑落'],a.破甲目的);
    }
    if((attack||['干扰','俘获','挣脱'].includes(k))&&p.类别!=='傀儡')body+=check('burn','燃血 · 消耗寿命',a.燃血);
    $('primary').innerHTML=body;
  }
  function move(){
    const k=val('move'), methods=['近身','御物'];
    if(arts('咒法').length)methods.push('咒术');
    if(k!=='破甲'&&arts('神识').length)methods.push('神识');
    if(k==='攻击'&&arts('幻术').length)methods.push('幻术');
    if(k==='攻击'&&fields.length)methods.push('破阵');
    $('modeBox').innerHTML=['攻击','精准','留手','破甲','以伤换伤'].includes(k)?select('method','方式',methods,a.方式):'';
    if($('method'))$('method').onchange=primary;
    primary();
  }
  function extraChange(){
    const k=val('extra');
    $('aux').innerHTML=k==='结阵'?need('array','阵法',join,b.功法):k==='传递'?need('cargo','物品或装备',cargo,b.装备??b.物品):k==='使用'?need('cargo','消耗品',item,b.物品):'';
    const refresh=()=>{
      const allowed=物品库[val('cargo')]?.效果?.直接伤害?[...all,...fields]:all;
      const previous=val('assist')??b.目标??id;
      $('auxTarget').innerHTML=['使用','传递'].includes(k)?need('assist','目标',k==='使用'?allowed:recipients,previous):'';
    };
    if(k==='使用')$('cargo').onchange=refresh;
    refresh();
  }
  $('goal').onchange=goal;$('move').onchange=move;$('extra').onchange=extraChange;
  for(const slot of slots)if($('slot'+slot))$('slot'+slot).onchange=primary;
  goal();move();extraChange();
}
