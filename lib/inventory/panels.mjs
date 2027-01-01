// 只读当前分支上最近十二条已提交的候选回复，旧楼的显示不受此限制。
export function 最近展示(chat){
  const list=[];
  let n=0;
  for(let i=chat.length-1;i>=0&&n<12;i--){
    const msg=chat[i];
    if(!msg||msg.is_user||msg.is_system) continue;
    const meta=msg.variables?.[msg.swipe_id??0]?.remake_meta;
    if(!meta?.commitVersion) continue;
    n++;
    list.unshift(...Object.values(meta.panels??{}).flatMap(p=>p.type==='items'?[p]:
      p.type==='battle'&&p.loot?[p.loot]:[]));
  }
  return list;
}

const 转义=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const 文本=v=>Array.isArray(v)?v.map(文本).join('、'):
  v&&typeof v==='object'?Object.entries(v).map(([k,x])=>k+' '+文本(x)).join(' · '):String(v);
export function 展示卡(panel,renderIcon){
  const {标题,条目}=panel.data;
  return '<section class="remake-items"><strong>'+转义(标题)+'</strong>'+条目.map(row=>{
    const x=row.定义;
    const lines=['五行精华','效果','触发效果','代价','副作用','消耗','攻击动作','生产特长','生产词条']
      .filter(k=>x[k]!=null).map(k=>'<div>'+k+'　'+转义(文本(x[k]))+'</div>').join('');
    const 说明=[x.大境界,x.品质&&x.品质+'品',x.器型名,x.子类??x.形式??x.类型,row.完整度!=null?'完整度 '+row.完整度:'',row.持有者,row.保留?'已保留':''].filter(Boolean);
    const 价=[row.报价!=null?'报价 '+row.报价.toLocaleString('zh-CN')+' 灵石':'',
      row.参考价!=null?'参考价 '+row.参考价.toLocaleString('zh-CN')+' 灵石':''].filter(Boolean);
    return '<article><details><summary>'+(renderIcon?.(x)??'')+转义(x.名称)+' ×'+row.剩余+'　'+转义(说明.join(' · '))+'</summary>'+
      '<p>'+转义(x.描述)+'</p>'+lines+'</details><footer><span>'+转义(价.join('　'))+'</span>'+
      '<button type="button" data-item-intent="'+转义(row.意图)+'" data-item-ref="'+转义(row.ref)+'">填写'+转义(row.意图)+'意向</button></footer></article>';
  }).join('')+'<small>展示时的快照 · 点击只填入输入框，发送后按剧情结算。</small></section>';
}
export function 绑定展示(root,panels,input){
  const rows=Object.values(panels??{}).filter(p=>p.type==='items').flatMap(p=>p.data.条目);
  for(const b of root.querySelectorAll?.('.remake-items button[data-item-ref]')??[]){
    const row=rows.find(r=>r.ref===b.dataset.itemRef && r.意图===b.dataset.itemIntent);
    if(!row) continue;
    b.addEventListener('click',()=>{
      const box=input();
      if(!box) return;
      const 句='我想'+row.意图+'「'+row.定义.名称+'」'+(row.意图==='询问'?'的详情':row.数量>1?'一份':'')+'【展示 '+row.ref+'】。';
      if(!box.value.includes(句)){
        box.value+=(box.value?'\n':'')+句;
        box.dispatchEvent(new Event('input',{bubbles:true}));
      }
      box.focus();
    });
  }
}
