import {drawArrival,ArrivalCSS} from './library.mjs'
import '../private-profile.js'
import {node} from './common.mjs'

// 身份只在当前候选快照和经核验的回执之间传递，不从正文、DOM 属性或称谓解析。
const receipts=new WeakMap()
const esc=value=>{const el=node('span','',value);return el.innerHTML.replaceAll('"','&quot;').replaceAll("'",'&#39;')}
const extra=`
.arrival{--thin:var(--line);--rule:var(--edge);--red:var(--seal);--earth:var(--gold);--blue:var(--moonlight);
  --fang:FangSong,STFangsong,var(--kai);--tint:var(--hover);--number:system-ui;margin:0}
.arrival :is(.personLabel,.intro,header,.excerpt,.identity,dd){min-width:0;overflow-wrap:anywhere}
.arrival header,.arrival .personLabel,.arrival .again>summary{flex-wrap:wrap}
.arrival .seal,.arrival .importance{border:1px solid currentColor;color:var(--seal);padding:1px 5px;border-radius:3px}
.arrival .importance[data-level="普通人物"]{color:var(--soft)}
.arrival .importance[data-level="重要人物"]{color:var(--jade)}
.arrival dl,.arrival dl>div{display:grid;margin:0}
.arrival dd{margin:0}
.arrival dt{color:var(--gold)}
.arrival .possessions{padding-block:4px;gap:0 1cqi}
.arrival .collection{display:inline-flex;align-items:center;padding:5px 9px}
.arrival .collection small{font:14px system-ui}
.arrival .ic{display:inline-block;text-align:center;line-height:1}
.arrival .bio{padding:2px 0}
.arrival dialog{max-height:80dvh;max-width:min(90vw,35em);overflow:auto;background:var(--sheet);color:var(--ink);border:1px solid var(--line);padding:1em}
.arrival dialog::backdrop{background:#11192488}
.arrival dialog p{white-space:pre-line;padding:.4em 0}
.arrival .scope{font-size:14px;color:var(--soft)}
`
function profile(card,person){
  const dialog=node('dialog'),api=globalThis.RemakePrivateProfile
  dialog.setAttribute('aria-label','本楼人物资料')
  const close=node('button','','关闭')
  close.type='button'
  close.onclick=()=>dialog.close()
  const lines=api.rows(person,person.寿元?.年龄,person.性别)
  for(const [title,value] of [...api.traits.map(({path,label})=>[label,api.read(person,path)]),...lines]){
    dialog.append(node('strong','',title),node('p','',value))
  }
  dialog.append(close)
  card.append(dialog)
  dialog.onclose=()=>dialog.remove()
  dialog.showModal()
}
function arrival(panel){
  const template=document.createElement('template')
  template.innerHTML=drawArrival(panel,esc,()=>'<span class="ic" aria-hidden="true">⌄</span>')
  const card=template.content.firstElementChild
  if(card && panel.characterId && !card.querySelector('.line'))receipts.set(card,panel)
  return card
}
export const arrivalLayout=[[ArrivalCSS,extra],arrival]
const hydrated=new WeakMap()
export function linkArrivals(el,slot,load,open,current,readPerson){
  for(const host of el.querySelectorAll('.remake-event[data-event=character]')){
    const card=host.shadowRoot?.querySelector('.arrival'),panel=receipts.get(card)
    if(!panel)continue
    const bound=hydrated.get(card)
    if(bound?.slot===slot && bound?.hash===slot?.remake_meta?.statHash)continue
    card.querySelector('.possessions')?.remove()
    card.querySelector('.bio')?.remove()
    card.querySelector('dialog')?.remove()
    hydrated.delete(card)
    if(!slot || slot.remake_expired || slot.remake_meta.panels?.[panel.id]!==panel)continue
    const token={slot,hash:slot.remake_meta.statHash}
    hydrated.set(card,token)
    const valid=()=>host.isConnected&&hydrated.get(card)===token&&current()&&
      slot.remake_meta.statHash===token.hash&&slot.remake_meta.panels?.[panel.id]===panel
    const group=node('div','possessions')
    group.setAttribute('role','group')
    group.setAttribute('aria-label','本楼人物资料')
    card.querySelector('.sheetBody').parentElement.append(group)
    const button=(title,fn)=>{
      const b=node('button','collection',title)
      b.type='button'
      b.onclick=()=>{if(valid())fn()}
      group.append(b)
      return b
    }
    async function show(){
      if(!valid())return
      group.replaceChildren(node('span','','正在读取本楼…'))
      try{
        const model=await load()
        if(!valid())return
        const hits=model.people.filter(p=>p.actor===panel.characterId && p.actor!=='player')
        if(hits.length!==1){group.remove();return}
        const [p]=hits, target={id:p.id,present:p.present}
        const bio=[p.race,p.rank,p.apparent!=null?'外观约'+p.apparent+'岁':''].filter(Boolean)
        const counts={属性:null,装备:p.gear?.filter(([,name])=>name).length,
          行囊:(p.bag?.filter(x=>x[2]>0).length??0)+(p.spares?.length??0),功法:p.moves?.length,随行:p.entourage?.length}
        group.replaceChildren(node('span','scope','本楼末'),node('span','bio',bio.join(' · ')))
        if(globalThis.RemakePrivateProfile.adult(p.age?.[0])){
          const b=button('性征',async()=>{
            try{
              const person=await readPerson(panel.characterId)
              if(valid() && globalThis.RemakePrivateProfile.adult(person?.寿元?.年龄))profile(card,person)
            }catch{if(valid())b.textContent='本楼资料不可用'}
          })
          b.setAttribute('aria-haspopup','dialog')
        }
        for(const [k,n] of Object.entries(counts)){
          if(!n&&['功法','随行'].includes(k))continue
          const tab=({属性:'详情',功法:'修行'})[k]??k
          const b=button(k,()=>open(target,tab))
          b.setAttribute('aria-label','查看本楼'+panel.data.称呼+'的'+k)
          if(n)b.append(node('small','',n))
        }
      }catch{if(valid())group.replaceChildren(node('small','','本楼快照不可读，仅显示当时回执'))}
    }
    // 压缩旧楼在请求时才读取，避免滚动遍历全部历史。
    if(slot.stat_data)void show()
    else button('查看本楼资料',show)
  }
}
