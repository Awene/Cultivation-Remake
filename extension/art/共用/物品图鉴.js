// 沿用自定义开局的星轨窗。展示和交割共用同一份画面，由调用方另配操作和注记。
const 物品图鉴=(()=>{
  const fmt=n=>n.toLocaleString('zh-CN')
  const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const text=v=>Array.isArray(v)?v.map(text).join('、'):typeof v==='object'&&v?
    Object.entries(v).map(([key,x])=>key+' '+text(x)).join('　'):String(v)
  const number=s=>esc(s).replace(/[+-]?\d[\d,.]*%?/g,'<strong>$&</strong>')
  const icon=(x,size)=>RemakeIcons.icon(x,{size})
  const elements=['金','木','水','火','土']
  const sum=x=>Object.values(x).reduce((n,v)=>n+v,0)
  // 图鉴沿用开局的星轨、品阶和五行比例。受损装备只按实有效值绘制色带。
  const tones={金:'#b58946',木:'#43967b',水:'#488bc4',火:'#cc5841',土:'#a57254',混沌:'#936da5'}
  function essence(x,info){
    const values=info.实际精华||x.五行精华
    if(!values)return ''
    const parts=elements.filter(k=>values[k]>0)
    const full=sum(x.五行精华),actual=sum(values)
    const title=actual===full?'五行精华':'实有精华 '+fmt(actual)+' / '+fmt(full)
    return '<div class="essenceLine"><span>'+title+'</span><div><div class="essenceBand" aria-hidden="true">'+
      parts.map(k=>'<i style="flex:'+Number(values[k])+';background:'+tones[k]+'"></i>').join('')+
      '</div><div class="essenceKeys">'+parts.map(k=>'<span><i style="background:'+tones[k]+'"></i>'+k+' '+fmt(values[k])+'</span>').join('')+'</div></div></div>'
  }
  function effects(x,info){
    const list=[]
    if(info.词条?.length)for(const [,s] of info.词条)list.push([s,''])
    else for(const k of ['效果','触发效果'])if(x[k])list.push([text(x[k]),''])
    if(info.代价说明)list.push([info.代价说明,'loss'])
    else for(const k of ['代价','副作用'])if(x[k])list.push([k+'　'+text(x[k]),'loss'])
    for(const k of ['生产特长','生产词条','内容'])if(x[k])list.push([k+'　'+text(x[k]),''])
    return list
  }
  function create(solo=false){
    const root=document.createElement(solo?'article':'dialog')
    root.id='dialog'
    root.setAttribute('aria-labelledby','itemName')
    root.innerHTML=`
      <div class="glassHead">
        <button class="dismiss close" aria-label="关闭物品详情" autofocus>
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div class="glassBody" tabindex="0">
        <section class="treasure">
          <div class="treasureSky">
            <div class="grandSeal" aria-hidden="true">
              <svg viewBox="0 0 170 148" class="starTracks" fill="none" stroke="currentColor">
                <circle cx="85" cy="74" r="68" stroke-dasharray="1 5"/><circle cx="85" cy="74" r="65" stroke-width=".55"/>
                <ellipse cx="85" cy="74" rx="89" ry="32" transform="rotate(-32 85 74)" stroke-width=".7"/>
                <path fill="currentColor" stroke="none" d="M18 92Q19 100 27 101 19 102 18 110 17 102 9 101 17 100 18 92M142 20Q143 29 152 30 143 31 142 40 141 31 132 30 141 29 142 20M128 122l3 4-3 4-3-4Z"/>
              </svg>
              <i class="relic" id="seal"></i>
            </div>
            <div class="treasureTitle"><div id="rank"></div><h4 id="itemName"></h4><span id="form"></span></div>
          </div>
          <div class="treasureBody" id="facts"></div>
        </section>
      </div>
      <div class="treasureFoot" id="purchase"></div>`
    return root
  }
  function draw(dialog,{def:x,info,row},note){
    const $=id=>dialog.querySelector("#"+id)
    const element=RemakeIcons.ref(x).element
    const category=info.装备?'装备':x.类型
    const type=[info.装备&&x.类型,x.子类||x.形式].filter(Boolean).join(' · ')
    dialog.querySelector('.treasure').dataset.rank=x.品质||''
    $('seal').innerHTML=icon(x,120)
    $('itemName').textContent=x.名称
    $('rank').innerHTML=(x.品质?'<b>'+esc(x.品质)+'品</b>':'')+(x.大境界?esc(x.大境界)+'<i></i>':'')+esc(category)
    $('form').innerHTML=esc(type)+(tones[element]?(type?'<i></i>':'')+'<span class="elementSign" style="--ess:'+tones[element]+'">'+element+'</span>':'')
    const stats=Object.entries(x.攻击动作??{})
    if(x.消耗!=null)stats.push(['消耗',text(x.消耗)])
    const condition=row.完整度??x.完整度
    if(condition!=null)stats.push(['完整度',condition+'% '+(info.状态||'')])
    const lines=effects(x,info)
    const heading=info.装备?'装备效果':x.类型==='工具'?'生产加成':x.类型==='典籍'?'典籍内容':'使用效果'
    $('facts').innerHTML=(stats.length?'<dl class="treasureStats">'+stats.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':'')+
      (lines.length?'<h5>'+heading+'</h5><ul>'+lines.map(([s,cls])=>'<li class="'+cls+'">'+number(s)+'</li>').join('')+'</ul>':'')+
      essence(x,info)+(x.描述?'<p class="flavour">'+esc(x.描述)+'</p>':'')+
      '<div class="origin"><span>'+esc(note)+'</span></div>'
    return $("facts").querySelector(".origin")
  }
  return {create,draw,fmt,esc,text,number,icon,elements,sum,effects}
})()
