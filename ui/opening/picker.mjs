import { icon } from './icons.mjs';
import { insignia } from './insignia.mjs';

const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const trigger='[data-picks]';
const attrs=(label,parts)=>' role="combobox" aria-expanded="false" aria-haspopup="listbox" aria-label="'+esc(label)+'" data-picks="'+esc(JSON.stringify(parts))+'"';

// 每个选项依次为值、题字、可选图标。原型保留自由输入，仅用候选册提供提示。
export function choiceField(key,label,parts,current,kit=true){
  if(kit&&(key==='quality'||key==='study_quality')){
    return '<div class="qualityRail" role="group" aria-label="品质"><span>品质</span>'+
      parts.map(([k,title])=>'<label data-rank="'+esc(k)+'"><input type="radio" name="'+key+'" data-spec="'+key+
        '" value="'+esc(k)+'" aria-label="'+esc(title)+'"'+(current===k?' checked':'')+'><b>'+esc(title)+'</b></label>').join('')+'</div>';
  }
  const [value,title]=parts.find(([k])=>k===current)??parts[0];
  return '<button type="button" class="pickControl '+(kit?'kitField':'practicePick')+'" '+
    (kit?'data-spec':'data-f')+'="'+key+'" value="'+esc(value)+'"'+attrs(label,parts)+'>'+
    (kit?'<span>'+esc(label)+'</span>':'')+'<b>'+esc(title)+'</b>'+icon('select')+'</button>';
}
export function suggestionAttrs(label,choices){
  return attrs(label,choices.map(name=>[name,name]))+' aria-autocomplete="list"';
}

export function bindPickers(art){
  let current;
  function close(){
    if(!current)return;
    const {field,panel}=current;
    current=null;
    field.setAttribute('aria-expanded','false');
    field.removeAttribute('aria-controls');
    field.removeAttribute('aria-activedescendant');
    panel.remove();
  }
  function position(){
    if(!current)return;
    const {field,panel,anchor,columns}=current;
    if(!field.isConnected||field.closest('dialog:not([open])'))return close();
    const r=anchor.getBoundingClientRect();
    const viewport=window.visualViewport;
    const top=viewport?.offsetTop||0,left=viewport?.offsetLeft||0;
    const bottom=top+(viewport?.height||innerHeight),right=left+(viewport?.width||innerWidth);
    if(r.bottom<=top||r.top>=bottom)return close();
    const width=Math.min(right-left-20,Math.max(r.width,columns===2?272:178));
    const below=bottom-r.bottom-16,above=r.top-top-16;
    panel.style.width=width+'px';
    const height=Math.min(350,panel.scrollHeight+2);
    const up=below<height&&above>below;
    const h=Math.min(height,Math.max(60,up?above:below));
    const x=Math.max(left+10,Math.min(right-width-10,r.left));
    const y=up?r.top-h-6:r.bottom+6;
    panel.dataset.side=up?'above':'below';
    panel.style.maxHeight=h+'px';
    panel.style.left=x+'px';
    panel.style.top=Math.max(top+8,Math.min(bottom-h-8,y))+'px';
  }
  function mark(index,scroll){
    const {panel,field}=current;
    const children=panel.children;
    panel.querySelector('.cursor')?.classList.remove('cursor');
    current.index=index;
    const row=children[index];
    if(!row)return field.removeAttribute('aria-activedescendant');
    row.classList.add('cursor');
    field.setAttribute('aria-activedescendant',row.id);
    if(scroll){
      if(row.offsetTop<panel.scrollTop+7)panel.scrollTop=row.offsetTop-7;
      const bottom=row.offsetTop+row.offsetHeight+7;
      if(bottom>panel.scrollTop+panel.clientHeight)panel.scrollTop=bottom-panel.clientHeight;
    }
  }
  function fill(filter){
    const {panel,field,all,editable}=current;
    const rows=all.filter(([,title])=>title.includes(filter));
    if(!rows.length)return close();
    current.rows=rows;
    current.columns=all.length>6?2:1;
    panel.style.setProperty('--cols',current.columns);
    const selected=rows.findIndex(([k])=>k===field.value);
    panel.innerHTML=rows.map(([key,title,symbol],i)=>
      '<div role="option" data-index="'+i+'" id="ink-option-'+i+'" aria-selected="'+(i===selected)+'">'+
      (symbol?(typeof symbol==='string'?icon(symbol):insignia(symbol)):'<i aria-hidden="true"></i>')+'<span>'+esc(title)+'</span>'+icon('check','pickTick')+'</div>').join('');
    panel.scrollTop=0;
    position();
    if(current)mark(editable?-1:selected,true);
  }
  function show(field,filter=''){
    close();
    const panel=document.createElement('div');
    panel.className='inkOptions';
    panel.id='opening-options';
    panel.setAttribute('role','listbox');
    panel.setAttribute('aria-label',field.getAttribute('aria-label'));
    panel.style.setProperty('--ink-hills','url("'+art('cloud')+'")');
    const dialog=field.closest('dialog');
    if(panel.showPopover)panel.popover='manual';
    (dialog||document.body).append(panel);
    panel.showPopover?.();
    current={field,panel,all:JSON.parse(field.dataset.picks),anchor:field.closest('.kitField')||field,editable:field.tagName==='INPUT'};
    field.setAttribute('aria-expanded','true');
    field.setAttribute('aria-controls',panel.id);
    fill(filter);
  }
  function select(index){
    const {field,rows,editable}=current;
    if(!rows[index])return;
    const [value,title]=rows[index];
    close();
    field.value=value;
    if(!editable)field.querySelector('b').textContent=title;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const key=field.dataset.spec?'spec':'f';
    const replacement=field.isConnected?field:document.querySelector('[data-'+key+'="'+field.dataset[key]+'"]');
    replacement?.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown',event=>{
    if(!current)return;
    if(current.panel.contains(event.target)){
      if(event.pointerType==='mouse'&&event.target.closest('[role=option]'))event.preventDefault();
    }else if(!current.anchor.contains(event.target))close();
  },true);
  document.addEventListener('click',event=>{
    const option=event.target.closest('.inkOptions [role=option]');
    if(option&&current)return select(+option.dataset.index);
    const field=event.target.closest(trigger);
    if(!field)return;
    if(current?.field===field)close();
    else show(field);
  });
  document.addEventListener('input',event=>{
    const field=event.target;
    if(!event.isTrusted||!field.matches('input[data-picks]'))return;
    if(current?.field===field)fill(field.value.trim());
    else show(field,field.value.trim());
  });
  document.addEventListener('focusin',event=>{
    if(current&&current.field!==event.target&&!current.panel.contains(event.target))close();
  });
  document.addEventListener('keydown',event=>{
    const field=event.target.closest(trigger);
    if(!field||event.isComposing)return;
    const key=event.key;
    if(!current&&['ArrowUp','ArrowDown'].includes(key)){
      event.preventDefault();show(field);
      if(current?.index<0)mark(key==='ArrowDown'?0:current.rows.length-1,true);
      return;
    }
    if(!current||current.field!==field)return;
    if(key==='Tab')return close();
    const {index,columns,rows,editable}=current;
    if(editable&&['ArrowRight','ArrowLeft','Home','End',' '].includes(key))return;
    const step={ArrowDown:columns,ArrowUp:-columns,ArrowRight:1,ArrowLeft:-1}[key];
    if(!step&&!['Enter',' ','Escape','Home','End'].includes(key))return;
    event.preventDefault();
    event.stopPropagation();
    if(key==='Escape'||(key==='Enter'&&index<0))return close();
    if(key==='Enter'||key===' ')return select(index);
    const next=key==='Home'?0:key==='End'?rows.length-1:index<0?(step<0?rows.length-1:0):index+step;
    mark(Math.max(0,Math.min(rows.length-1,next)),true);
  },true);
  document.addEventListener('close',close,true);
  document.addEventListener('scroll',event=>{
    if(current&&!current.panel.contains(event.target))close();
  },true);
  window.addEventListener('resize',position);
  window.visualViewport?.addEventListener('resize',position);
  window.visualViewport?.addEventListener('scroll',position);
}
