import { 字段, 境界项, 随机姓名 } from '../../lib/character/profile/model.mjs';
import { createNpcRegistry, installNpc } from '../../lib/npc/registry.mjs';
import { 已故 } from '../../src/reincarnation.mjs';
import { icon } from './icons.mjs';
import { suggestionAttrs } from './picker.mjs';

// 与人物分级的初见条件一致。只有明确写作「道侣」才登记道侣和对应的好感门槛。
const bonds=new Map([
  ['师尊', ['scroll','曾为我授业',45,'核心人物']],
  ['弟子', ['飞羽','拜入我门下',45,'核心人物']],
  ['亲属', ['珮','一脉相牵',40,'重要人物']],
  ['道侣', ['和合','已与我结契',60,'核心人物']],
  ['同门', ['sword','同出一门',25,'重要人物']],
  ['好友', ['leaf','故人重逢',35,'重要人物']]
]);
const sexes=new Map([['女',[true,null]],['男',[null,true]],['双性人',[true,true]],['无性征',[null,null]]]);
const ranks=new Map(境界项);
const lengths={name:10,relation:16,appearance:120,personality:120};
const keys=[...Object.keys(lengths),'sex','race','L'];
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalized=name=>name.normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff]/gu,'');
function taken(s,catalog){
  return new Set([s.name,'厉无常','韩映雪','玩家','player',...catalog.flatMap(n=>[n.name,n.title,...(n.aliases||[])])]
    .filter(Boolean).map(normalized));
}

export function validatePartners(s,catalog=[]){
  if(!Array.isArray(s.partners))throw Error('初始伙伴名录格式有误。');
  const names=taken(s,catalog);
  for(const p of s.partners){
    if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==keys.length||
      !keys.every(k=>Object.hasOwn(p,k)))throw Error('初始伙伴资料有误，请重新填写。');
    for(const [key,max] of Object.entries(lengths)){
      const text=p[key];
      if(typeof text!=='string'||text.length>max||text!==text.trim()||/[<>\u0000-\u0008\u000b-\u001f]/u.test(text))
        throw Error('请检查伙伴资料的长度、首尾空白及特殊符号。');
    }
    const name=normalized(p.name);
    if(!name||name in Object.prototype||name==='prototype'||/[\/\\()\n]/.test(name)||/\n/.test(p.name))
      throw Error('请为伙伴填写有效姓名。');
    if(names.has(name))throw Error('「'+p.name+'」与自己、其他伙伴或已有角色重名，请换个名字。');
    names.add(name);
    if(!normalized(p.relation)||/\n/.test(p.relation))throw Error('请写下「'+p.name+'」与你的关系。');
    if(!sexes.has(p.sex)||!字段.种族.enum.includes(p.race)||!ranks.has(p.L))
      throw Error('请核对「'+p.name+'」的性别、种族与境界。');
  }
}

function outfit(save,name){
  const p=save.人物[name];
  return ['上装','下装','足部','武器一'].flatMap(slot=>{
    const id=p.战斗配装?.装备栏?.[slot];
    const def=save.物品库[p.持有.装备[id]?.物品ID];
    return def?[slot+':'+def.名称]:[];
  }).join('、');
}

// 试选只存姓名等输入。和游戏中的新人物共用 prepare_character，随身功法、物品均归各人所有。
export function applyPartners(s,save,data={}){
  const catalog=data.npcCatalog??[];
  validatePartners(s,catalog);
  if(!s.partners.length)return;
  const registry=createNpcRegistry({catalog,save,seed:'开篇/'+s.seed,outfit,dead:已故});
  for(const {name,sex,race,L,relation,appearance,personality} of s.partners){
    const [元阴,元阳]=sexes.get(sex);
    const create={姓名:name,种族:race,L,元阴,元阳,生平:[]};
    const {id,已故:dead}=registry.execute('prepare_character',{create},save);
    if(dead)throw Error('「'+name+'」已寿尽或身亡，无法加入开篇。');
    const draft=registry.drafts.get(id);
    const [, ,好感度,重要性]=bonds.get(relation)??[null,null,20,'重要人物'];
    draft.人物.性别=sex;
    Object.assign(draft.人物.npc信息,{
      关系:relation,好感度,道侣:relation==='道侣',重要性,外貌:appearance,性格:personality,
      公开档案:{可见身份:race+' · '+sex}
    });
    installNpc(save,draft);
    save.presentNpcIds.push(id);
  }
}

export function partnerLabel(s){
  const list=s.partners;
  if(!list.length)return '未添伙伴';
  return list.slice(0,2).map(p=>p.name+'（'+p.relation+'）').join('、')+(list.length>2?' 等 '+list.length+' 人':'');
}

function action(key,text,value='',label=''){
  return '<button type="button" data-a="partner-'+key+'" data-v="'+esc(value)+'"'+
    (label?' aria-label="'+esc(label)+'"':'')+'>'+text+'</button>';
}

function entry(p,index){
  return '<li><i aria-hidden="true">'+esc([...p.name][0])+'</i><div><div class="bondName"><b>'+esc(p.name)+'</b><em>'+esc(p.relation)+'</em></div>'+
    '<small>'+[p.sex,p.race,ranks.get(p.L)].map(esc).join(' · ')+'</small></div>'+
    '<div class="bondOps">'+action('edit',icon('edit')+'编辑',index,'编辑'+p.name)+
    action('remove','移除',index,'移除'+p.name)+'</div></li>';
}

export function renderPartners(s){
  const list=s.partners;
  const choices=[...bonds].map(([label,[symbol,detail]])=>action('add',
    icon(symbol)+'<span><b>'+label+'</b><small>'+detail+'</small></span>'+icon('plus'),label,'添加'+label)).join('');
  return '<section class="bondPage" aria-label="初始伙伴名录">'+
    '<header><h2>'+(list.length?'同行名录 · '+list.length+' 人':'与谁同行')+'</h2>'+
    action('add',icon('edit')+(list.length?'添加伙伴':'自定关系'))+'</header>'+
    (list.length?'<ul>'+list.map(entry).join('')+'</ul>':'<div class="bondChoices">'+choices+'</div>')+
    '<p>伙伴会与你一同在开篇登场，不花点数。'+(list.length?'灵兽与傀儡请在「初始资材」里选择。':'若想独行，留空即可。')+'</p></section>';
}

function editor(p,index){
  const select=(key,title,rows)=>'<label>'+title+'<span class="select"><select name="'+key+'">'+
    rows.map(([value,label])=>'<option value="'+esc(value)+'"'+(p[key]===value?' selected':'')+'>'+esc(label)+'</option>').join('')+
    '</select>'+icon('select')+'</span></label>';
  const paragraph=(key,title,cue)=>'<label class="bondWide"><span>'+title+'<small>选填 · '+lengths[key]+' 字</small></span>'+
    '<textarea rows="2" name="'+key+'" maxlength="'+lengths[key]+'" placeholder="'+cue+'">'+esc(p[key])+'</textarea></label>';
  return '<form class="bondForm" autocomplete="off">'+
    '<label for="bondFullName">姓名<span class="bondText"><input id="bondFullName" name="name" required maxlength="'+lengths.name+'" value="'+esc(p.name)+'" placeholder="写下姓名…">'+
    action('roll',icon('dice'),'','随机姓名')+'</span></label>'+
    '<label>与我的关系<input name="relation" required maxlength="'+lengths.relation+'" value="'+esc(p.relation)+'" '+
    suggestionAttrs('与我的关系',[...bonds.keys()])+' placeholder="如师姐、义兄…"></label>'+
    '<div class="bondWide bondDetails">'+select('sex','性别',[...sexes.keys()].map(x=>[x,x]))+
    select('race','种族',字段.种族.enum.map(x=>[x,x]))+select('L','境界',境界项)+'</div>'+
    paragraph('appearance','外貌','如左眉有一道浅疤，常用青竹簪束发。')+
    paragraph('personality','性情与做派','如平日寡言，见我练剑却爱挑错。')+
    '<p class="bondWide" role="alert" hidden></p>'+
    '<div class="bondWide pair"><button type="button" data-a="close">取消</button>'+
    action('save',icon('check')+(index<0?'加入同行':'保存修改'),index)+'</div></form>';
}

export function handlePartner(s,a,v,{open,modal,toast,render,catalog=[]}){
  const list=s.partners;
  const form=modal.querySelector('.bondForm');
  const index=a==='partner-add'?-1:Number(v);
  if(a==='partner-add'||a==='partner-edit'){
    const p=list[index]??{name:'',sex:'女',race:'人族',L:s.L,relation:v,appearance:'',personality:''};
    open(index<0?'添加伙伴':'编辑伙伴',editor(p,index),'缘');
    modal.dataset.panel='partners';
    const current=modal.querySelector('.bondForm');
    current.addEventListener('submit',event=>{
      event.preventDefault();
      current.querySelector('[data-a="partner-save"]').click();
    });
    current.elements.namedItem('name').focus({preventScroll:true});
    return;
  }
  if(a==='partner-roll'&&form){
    const names=taken(s,catalog);
    for(const p of list)names.add(normalized(p.name));
    const field=form.elements.namedItem('name');
    names.add(field.value.trim());
    try{field.value=随机姓名(names);field.focus();}catch(e){toast(e.message);}
    return;
  }
  if(a==='partner-remove'&&list[index]){
    open('移除伙伴','<p class="bondRemove">将「'+esc(list[index].name)+'」从本次开局的同行名录中移除？</p>'+
      '<div class="pair"><button type="button" data-a="close">保留</button>'+action('delete','确认移除',index)+'</div>','别');
    modal.dataset.panel='partners';
    return;
  }
  let next=index;
  if(a==='partner-delete'&&list[index]){
    list.splice(index,1);
    next=Math.min(index,list.length-1);
  }else if(a==='partner-save'&&form){
    const p=Object.fromEntries([...new FormData(form)].map(([k,t])=>[k,k==='L'?Number(t):t.trim()]));
    next=index<0?list.length:index;
    const partners=[...list];
    partners[next]=p;
    try{validatePartners({...s,partners},catalog);}
    catch(e){
      const error=form.querySelector('[role=alert]');
      error.textContent=e.message;
      error.hidden=false;
      form.elements.namedItem(!p.relation&&p.name?'relation':'name').focus();
      return;
    }
    s.partners=partners;
  }else return;
  modal.close();
  render();
  const selector=next<0?'[data-a="partner-add"]':'[data-a="partner-edit"][data-v="'+next+'"]';
  modal.ownerDocument.querySelector(selector)?.focus();
}
