import { 生成定义 } from '../../generate.mjs'
import { 战后遗留 } from '../../loot.mjs'
import { 执行资产 } from '../../assets.mjs'
import { 绑定遗留, 遗留卡 } from '../../loot-panel.mjs'

const $=id=>document.getElementById(id)
const who='沈青舟'
function 人物(人物ID,灵石,大境界) {
  return {人物ID,...(人物ID&&{npc信息:{}}),属性:{根骨:16},寿元:{年龄:35,寿命:200},
    修炼进度:{大境界,小境界:'前期'},资源池:{气血损失:人物ID?10000000:0,常规状态:[]},
    持有:{灵石,物品:{},装备:{}}}
}
const initial={地点:{世界:'凡界',节点:'snow',具体地点:'剑麓外山雪谷'},物品库:{},
  人物:{沈青舟:人物(null,160,'元婴'),厉无常:人物('npc_li',1530,'元婴'),青衣散修:人物('npc_yi',85,'筑基')}}
const li=initial.人物.厉无常, other=initial.人物.青衣散修
const sword=生成定义(initial,{form:'装备',subtype:'刀剑',realm:'元婴',quality:'玄',name:'碎雪剑'})
li.持有.装备.sword={物品ID:sword,来源:'正式',完整度:63}
li.战斗配装={装备栏:{武器一:'sword'}}
const pill=生成定义(initial,{form:'丹药',realm:'金丹',quality:'黄',name:'回春丹',keywords:['恢复气血']})
li.持有.物品[pill]=2
const herb=生成定义(initial,{form:'素材',realm:'筑基',quality:'黄',name:'雪岭苍术',element:'木'})
other.持有.物品[herb]=4
const loot=战后遗留(initial,who,{结局:{胜方:'队伍1'},逐轮:[{轮后:{厉无常:{离场:'死亡'},青衣散修:{离场:'死亡'}}}]},'offline')
const history=[initial]
function render(message) {
  const save=history.at(-1), h=save.人物[who].持有
  $('draft').value=''
  $('drops').innerHTML=遗留卡(loot,save.展示已取,false,def=>RemakeIcons.icon(def,{size:30}))
  绑定遗留($('drops'),[{loot}],()=>$('draft'))
  $('status').textContent=message
  $('undo').disabled=history.length===1
  $('wallet').innerHTML='<span>灵石</span>'+h.灵石.toLocaleString('zh-CN')
  $('bag').replaceChildren()
  function line(name,n) {
    const el=document.createElement('div')
    for (const value of [name,n]) {
      const span=document.createElement('span')
      span.textContent=value
      el.append(span)
    }
    $('bag').append(el)
  }
  for (const v of Object.values(h.装备)) line(save.物品库[v.物品ID].名称,'完整度 '+v.完整度+'%')
  for (const [id,n] of Object.entries(h.物品)) line(save.物品库[id].名称,'×'+n)
  if (!$('bag').children.length) line('还没有拾取物品','')
}
$('send').onclick=()=>{
  try {
    const r=执行资产(history.at(-1),who,'collect_loot',{step:1},{panels:[loot],玩家输入:$('draft').value})
    history.push(r.save)
    render(r.背包.摘要)
  } catch(e) { $('status').textContent=e.message }
}
$('reset').onclick=()=>{history.length=1;render('已重置战场。')}
$('undo').onclick=()=>{if(history.length>1) history.pop();render('已退回上一楼。')}
render('尚未搜刮。')
