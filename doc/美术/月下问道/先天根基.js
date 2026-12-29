// 仅供单页美术预览，选项和预算为示例，不会读写酒馆或正式存档。
(() => {
  'use strict';
  const collection=['金','木','水','火','土','混沌'];
  const raceInfo={人族:'五维分配均衡，无额外偏向。',神族:'先天分点偏向神魂。',巫族:'先天分点偏向根骨。',妖族:'可自拟原身，五维分配均衡。',灵族:'先天分点偏向气感。',冥族:'闪避提升，受到的神识伤害也更高。',物化生灵:'先天分点偏向气感。',魔族:'先天分点偏向根骨。',域外异类:'原身为域外天魔时，提升精神与状态抵抗。'};
  const bodies={'凡骨':[0,'无额外加成'],'先天剑体':[3,'命中 +1'],'通透玲珑心':[3,'精神抵抗 +1'],'天雷殛体':[6,'遁速 +8%'],'荒古圣体':[6,'受伤倍率 −6%'],'虚空幻灭体':[10,'闪避 +2'],'不死不灭躯':[10,'受伤倍率 −10%']};
  const realNames={男:['陆长青','顾行远','江怀瑾','沈青舟','谢临渊'],女:['苏照月','顾知微','叶疏桐','秦明霜','林晚棠']};
  const sample=()=>({sex:'女',name:'苏照月',race:'人族',els:collection.slice(0,4),body:'凡骨',realm:'炼气前期',birth:'散修出身',dark:false});
  const designs=[sample(),{...sample(),sex:'男',name:'陆长青',body:'先天剑体',els:['金','水'],birth:'名门弟子'},{...sample(),name:'叶疏桐',body:'通透玲珑心',race:'灵族',els:['木','水','土'],birth:'世家子弟'}];
  let s=sample();
  const cost=()=>s.els.includes('混沌')?12:[0,10,6,3,0][s.els.length];
  const remain=()=>20-cost()-bodies[s.body][0];
  const group=(q,fn)=>document.querySelectorAll(q).forEach(fn);
  const portrait = {女:'../朱砂开局/画稿/女剑修.webp',男:'../朱砂开局/画稿/男剑修.webp'};
  const apply=()=>{
    const d=document.documentElement;
    d.dataset.theme=s.dark?'dark':'light';d.dataset.gender=s.sex;d.style.colorScheme=s.dark?'dark':'light';
    d.style.setProperty('--root-portrait','url("'+portrait[s.sex]+'")');
    const t={...s,theme:s.dark?'日间':'夜间',rootCost:cost(),elements:s.els.join(''),root:s.els.includes('混沌')?'混沌灵根':['','单','双','三','四'][s.els.length]+'灵根',bodyCost:bodies[s.body][0],bodyHint:bodies[s.body][1],raceHint:raceInfo[s.race],left:remain(),total:20};
    group('[data-text]',e=>{let v=t[e.dataset.text];if(v!==undefined&&e.textContent!==String(v))e.textContent=v});
    group('[data-portrait]',e=>{
      if(e.tagName==='IMG'){if(e.getAttribute('src')!==portrait[s.sex])e.setAttribute('src',portrait[s.sex]);e.alt=s.sex+'剑修半身像'}
      else e.style.backgroundImage='var(--root-portrait)';
    });
    group('input[data-name]',e=>{if(e.value!==s.name)e.value=s.name;e.maxLength=10});
    for(const k of ['race','sex','el','body'])group('[data-'+k+']',e=>{
      const active=k==='el'?s.els.includes(e.dataset[k]):e.dataset[k]===s[k];
      e.setAttribute('aria-pressed',String(active));e.classList.toggle('selected',active);
    });
    group('[data-action=theme]',e=>e.setAttribute('aria-label','切换至'+t.theme+'模式'));
    group('[data-action=dice]',e=>e.setAttribute('aria-label','随机姓名'));
    document.dispatchEvent(new CustomEvent('rootchange',{detail:t}));
  };
  const style=document.createElement('style');
  style.textContent=`
    #compare-message,#compare-detail{--fg:#29262b;--bg:#fffefa;--accent:#a22c28;--line:#e3dbd1;color:var(--fg);background:var(--bg);border:none;box-shadow:0 12px 65px #21191d28;border-radius:10px;font:15px/1.65 "Microsoft YaHei",sans-serif;letter-spacing:0}
    [data-theme=dark] :is(#compare-message,#compare-detail){--fg:#f3ebe6;--bg:#23242b;--accent:#ffaba2;--line:#42434e}
    #compare-detail{position:fixed;padding:22px;margin:auto;width:min(375px,88vw);max-height:88vh;text-align:left}
    #compare-detail::backdrop{background:#1e191e52;backdrop-filter:blur(4px)}
    #compare-detail .cmp-title{display:flex;align-items:center;justify-content:space-between;font:600 21px "STZhongsong",serif;margin:0 0 15px}
    #compare-detail button{font:inherit;letter-spacing:0;line-height:1.4;display:flex;justify-content:flex-start;align-items:center;flex-wrap:wrap;width:100%;color:inherit;padding:10px 4px;text-align:left;border-radius:0;cursor:pointer;border:none;border-bottom:1px solid var(--line);background:none}
    #compare-detail button:hover,#compare-detail button[aria-pressed=true],#compare-detail em{color:var(--accent);font-style:normal}
    #compare-detail .cmp-title button{justify-content:center;width:36px;height:36px;border:0;margin:-4px;font:22px Arial}
    #compare-detail p{margin:2px 0;padding:8px 0;font:15px/1.6 "Microsoft YaHei",sans-serif;display:flex;justify-content:space-between;white-space:pre-line}
    #compare-detail label{display:flex;gap:12px;align-items:center;margin:10px 0}
    #compare-detail select{flex:1;min-width:0;display:block;padding:8px;background:var(--bg);color:var(--fg);border:1px solid var(--line);font:inherit}
    #compare-message{position:fixed;z-index:5000;bottom:5vh;left:50%;width:max-content;max-width:88%;padding:9px 16px;transform:translateX(-50%);border:1px solid var(--line);pointer-events:none}
    #compare-message[hidden],#compare-detail:not([open]){display:none!important}
    `;
  document.head.append(style);
  const dialog=document.createElement('dialog'),msg=document.createElement('aside');
  dialog.id='compare-detail';msg.id='compare-message';msg.hidden=true;msg.setAttribute('role','status');document.body.append(msg,dialog);
  let timer;
  const toast=text=>{clearTimeout(timer);msg.textContent=text;msg.hidden=false;timer=setTimeout(()=>msg.hidden=true,2200)};
  const popup=(title,html)=>{
    dialog.innerHTML='<div class="cmp-title" id="compare-title">'+title+'<button aria-label="关闭" data-close>×</button></div>'+html;
    dialog.setAttribute('aria-labelledby','compare-title');dialog.showModal();
  };
  const row=(a,b)=>'<p>'+a+'<span>'+b+'</span></p>';
  const select=(k,label,options)=>'<label>'+label+'<select data-field="'+k+'">'+options.map(o=>'<option '+(s[k]===o?'selected':'')+'>'+o+'</option>').join('')+'</select></label>';
  const actions={
    theme(){RemakeTheme.toggle()},
    dice(){let n=realNames[s.sex].filter(n=>n!==s.name);s.name=n[Math.floor(Math.random()*n.length)]},
    preset(){popup('开局预设',designs.map((a,i)=>'<button data-set="'+i+'">'+a.name+'　'+a.race+' · '+a.body+'</button>').join(''))},
    budget(){popup('开局预算',row('寻常修行','20 点')+row(s.els.join('')+'灵根','− '+cost()+' 点')+row(s.body,'− '+bodies[s.body][0]+' 点')+row('剩余点数','<em>'+remain()+' 点</em>'))},
    realm(){popup('出身与境界',select('birth','出身',['散修出身','名门弟子','世家子弟','家道中落'])+select('realm','境界',['炼气前期','炼气中期','炼气后期','筑基前期','金丹前期','元婴前期'])+'<button data-close>完成</button>')},
    guide(){popup('灵根点数',row('四灵根','0 点')+row('三灵根','3 点')+row('双灵根','6 点')+row('单灵根','10 点')+row('混沌灵根 · 单独选择','12 点'))},
    prev(){toast('单页预览 · 上一步为难度选择')}, next(){toast('单页预览 · 下一步为出生地')},
    steps(){popup('开局目录',['封面','环境检查','难度选择','先天根基','出生地','开局故事','初始资材','确认'].map((n,i)=>row('0'+(i+1)+'　'+n,i===3?'<em>当前页</em>':'')).join(''))}
  };
  document.addEventListener('input',e=>{
    if(e.target.matches('input[data-name]')){s.name=e.target.value;apply()}
    if(e.target.dataset.field){s[e.target.dataset.field]=e.target.value;apply()}
  });
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-action],[data-sex],[data-body],[data-race],[data-el],[data-close],[data-set]');
    if(!b){if(ev.target===dialog)dialog.close();return}
    const p=b.dataset,old=structuredClone(s);
    if(p.close!==undefined){dialog.close();return}
    if(p.set!==undefined){s=structuredClone({...designs[+p.set],dark:s.dark});dialog.close()}
    else if(p.action&&Object.hasOwn(actions,p.action))actions[p.action]();
    else if(p.sex){if(realNames[s.sex].includes(s.name))s.name=realNames[p.sex][0];s.sex=p.sex}
    else if(p.race)s.race=p.race;
    else if(p.body)s.body=p.body;
    else if(p.el){
      const e=p.el;
      if(e==='混沌'||s.els.includes('混沌'))s.els=[e];
      else if(s.els.includes(e)){
        if(s.els.length===1)return toast('至少保留一种灵根');
        s.els=s.els.filter(x=>x!==e)
      }else{
        if(s.els.length===4)return toast('最多选择四种五行，请先取消一项');
        s.els=collection.filter(x=>x===e||s.els.includes(x))
      }
    }
    if(remain()<0){s=old;toast('可用点数不足，请先调整灵根或体质')}
    apply();
  });
  RemakeTheme.subscribe(dark=>{s.dark=dark;apply()});
})();
