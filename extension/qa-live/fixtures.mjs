// 仅用于合成测试。固定回包不读凭据、不调用外部服务，ID 从本次真实工具回执取得。
import assert from 'node:assert/strict'

const han='npc_fj_04_002',li='npc_enemy_li'
const select=(...groups)=>['load_tool_groups',{groups}]
const settle=(extra={})=>['submit_settlement',{verdict:'OK',...extra}]
const hand=(ids=[],panels=0,refs=ids)=>['submit_plan_handoff',{
  scene:{presentNpcIds:ids},refs:{characters:refs.map(id=>({id,fields:[]})),events:[]},
  elapsedSeconds:0,beats:Array.from({length:panels||1},(_,i)=>({order:i+1,summary:'稍候。',...(panels?{panelId:String(i+1)}:{})})),
  stopAt:'等候回应'}]
const story=text=>['prose',text+'\n<story_end/>']
function scripted(queue,models) {
  let index=0
  const send=async({provider,body})=>{
    const entry=queue[index++]
    if(!entry)throw Error('模拟回包不足')
    const [name,args]=typeof entry==='function'?entry(body):entry
    if(name==='prose'){
      if(provider!=='gemini'||body.tools||body.model!==models.gemini||body.messages.filter(x=>x.role==='system').length!==4)
        throw Error('正文协议错误')
      return {choices:[{message:{role:'assistant',content:args},finish_reason:'stop'}]}
    }
    if(provider!=='deepseek'||body.model!==models.deepseek||body.thinking?.type!=='disabled')throw Error('规划协议错误')
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
      tool_calls:[{id:'call_'+index,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
  }
  return send
}

function winterQueue(){
  const contact='我们相隔一里仍可感知对方，约好一日后神识传音。'
  const secret=(who,word)=>({type:'秘密',participants:['player',who],knownBy:['player',who],summary:'你只告诉一人的暗号是'+word,keywords:[word]})
  const wait=value=>['advance_scene',{step:1,mode:'wait',duration:{value,unit:'秒'}}]
  const arriving={id:han,status:'在场',quote:'韩映雪走来。'}
  return [
    select(),hand([han]),story('韩映雪走来。'),settle({presenceReviews:[arriving]}),
    select(),hand([han]),story('你说：“青瓦七声。”'),settle({memoryOps:{addEvents:[secret(han,'青瓦七声')]}}),
    select(),hand([li],0,[han,li]),story(contact+'韩映雪挥手辞别。厉无常走来。你说：“白鹭三更。”'),settle({
      presenceReviews:[{id:han,status:'离场',quote:'韩映雪挥手辞别。',contact:{channel:'神识传音',days:1,localLi:1,quote:contact}},
        {id:li,status:'在场',quote:'厉无常走来。'}],memoryOps:{addEvents:[secret(li,'白鹭三更')]}}),
    select(),wait(900),hand([li],1),story('你等了一刻钟。<panel id="1"/>'),settle(),
    select(),wait(86400),hand([li],1),story('你等了一天。<panel id="1"/><contact id="'+han+'">平安。</contact>'),settle(),
    select(),wait(7200),hand([li],1),story('你等了一时辰。<panel id="1"/>'),settle(),
    ['submit_chronicle',{chapter:{title:'山谷',summary:'你留在山谷等候。',keywords:['雪谷']}}],
    select(),hand([han,li]),story('韩映雪走来。她记得青瓦七声，厉无常记得白鹭三更。'),settle({presenceReviews:[arriving]})
  ]
}

function commissionQueue({repair=false,answer='桑沐茶道：“我收了松纹那块，竹纹留在你手上。钱也付完了。”'}={}){
  const npcName='桑沐茶',title='寻找松纹玉牌'
  const quest=(step,op,args)=>['manage_quest',{step,op,title,...args}]
  const tablet=(step,description)=>['generate_item',{step,form:'杂物',name:'旧玉牌',origin:'探索',description}]
  let id,pine
  const ready=panels=>()=>hand([id],panels)
  return [
    select(),['prepare_character',{create:{姓名:npcName,L:1}}],body=>{
      id=JSON.stringify(body.messages).match(/npc_new_\w+/)?.[0]
      return hand([id])
    },story('桑沐茶走到你面前。'),()=>settle({appearanceReviews:[{id,quote:'桑沐茶走到你面前。'}]}),
    select(),ready(0),story('桑沐茶说明想找的是一块松纹的旧玉牌。'),settle(),
    select('历练委托'),...(repair?[['inspect_quests',{}],ready(0)]:[]),quest(1,'接取',{npcName,terms:{goal:'找回松纹旧玉牌',delivery:'将松纹旧玉牌当面交给桑沐茶',currency:3}}),
    ready(1),story('你接下委托。<panel id="1"/>'),settle(),
    select(),ready(0),story('你没有拿走任何物品。'),settle(),
    select('物品交易'),...(repair?[['generate_item',{...tablet(1,'松纹')[1],name:'松纹旧玉牌'}]]:[]),
    tablet(1,'松纹'),body=>{
      const result=JSON.parse(body.messages.findLast(m=>m.role==='tool').content).result
      pine=result.背包.明细[0].物品ID
      return tablet(2,'竹纹')
    },ready(2),story('你拾起旧玉牌，分别刻有松纹和竹纹。<panel id="1"/><panel id="2"/>'),settle(),
    select('历练委托','物品交易'),quest(1,'达成',{progress:'已经找到松纹旧玉牌'}),
    ...(repair?[quest(2,'交付',{npcName:'错误的委托人'})]:[]),
    ()=>['manage_inventory',{step:2,actions:[{op:'交给',kind:'物品',id:pine,npcName}]}],
    quest(3,'交付',{npcName}),ready(3),story('你交回松纹旧玉牌，桑沐茶付清三枚灵石。<panel id="1"/><panel id="2"/><panel id="3"/>'),settle(),
    select(),ready(0),body=>{
      const prompt=body.messages.findLast(m=>m.role==='user').content
      assert.match(prompt,/上次交割「旧玉牌」：交出松纹，自留竹纹，报酬已结清/)
      return story(answer)
    },settle()
  ]
}

const debit=(step,currency,npcName)=>['change_assets',{step,currency,...(npcName?{npcName}:{}),reason:npcName?'交给'+npcName:'向深潭投出灵石'}]
function journeyQueue(){
  const ids=[han,li]
  const wait=value=>['advance_scene',{step:1,mode:'wait',duration:{value,unit:'秒'}}]
  const event={type:'约定',participants:['player',...ids],knownBy:['player',...ids],summary:'三人约好接头暗号是石桥听雨。',keywords:['石桥听雨']}
  const quote='韩映雪收了七枚，厉无常收了十三枚。'
  return [
    select(),hand(ids),story('三人约好接头暗号是石桥听雨。'),settle({memoryOps:{addEvents:[event]}}),
    select(),hand(ids),story('两人听你询价。'),settle(),
    select(),wait(900),hand(ids,1),story('一刻过去。<panel id="1"/>'),settle(),
    select(),hand(ids),story('你收起荷包。'),settle(),
    select('物品交易'),debit(1,-7,'韩映雪'),debit(2,-13,'厉无常'),hand(ids,2),story(quote+'<panel id="1"/><panel id="2"/>'),settle(),
    select(),hand(ids),story(quote),settle(),
    select(),hand(ids),story('乘风是沈青舟的灵兽，藏雪是厉无常的傀儡。'),settle(),
    select(),wait(7200),hand(ids,1),story('一个时辰过去。<panel id="1"/>'),settle(),
    select(),hand(ids),story('二人说：“石桥听雨。”'+quote),settle()
  ]
}

export { han,li,select,settle,hand,story,scripted,commissionQueue,winterQueue,journeyQueue,debit }
export function tradeSteps(){
  const quote=['show_items',{step:1,scene:'路边摊',items:[{form:'杂物',name:'空白符纸',quote:2,quantity:3}]}]
  const buy=body=>{
    const {result}=JSON.parse(body.messages.findLast(m=>m.role==='tool').content)
    const ref=result.背包.明细[0].ref
    return ['change_assets',{step:2,reason:'议定成交',currency:-6,items:[{action:'获得',ref,quantity:3}]}]
  }
  return {quote,buy}
}

export function bridgeQueue(){
  const exchange=text=>[select(),hand([han,li]),story(text),settle()]
  return [...winterQueue(),...journeyQueue(),
    ...exchange('两人分开答复。韩映雪说青瓦七声，厉无常说白鹭三更。'),
    ...exchange('众人说石桥听雨，韩映雪收到七枚，厉无常收到十三枚。')]
}

export function marketQueue({regroup=false,omitAmounts=false}={}){
  const {quote,buy}=tradeSteps()
  const ids=['player',li]
  const people=[han,li]
  const entry={type:'见闻',summary:'沈青舟的灵兽乘风与厉无常的傀儡藏雪同场。',participants:ids,knownBy:ids,keywords:['乘风']}
  const movement=(status,action)=>people.map((id,i)=>({id,status,quote:['韩映雪','厉无常'][i]+action+'。'}))
  const leave=movement('离场','告辞离开'),enter=movement('在场','走来')
  const lines=rows=>rows.map(r=>r.quote).join('')
  return [...journeyQueue(),
    select('物品交易'),quote,hand(people,1),story('你只询价。<panel id="1"/>'),settle(),
    select('物品交易'),quote,buy,hand(people,2),story('你花六枚灵石买下三张空白符纸。<panel id="1"/><panel id="2"/>'),settle(),
    select(),['advance_scene',{step:1,mode:'wait',duration:{value:900,unit:'秒'}}],hand(regroup?[]:people,1,people),
    story('一刻过去。<panel id="1"/>'+(regroup?lines(leave):'')),settle(regroup?{presenceReviews:leave}:{}),
    select(),hand(people),story((regroup?lines(enter):'')+(omitAmounts?'他们记得石桥听雨。':'众人说石桥听雨，韩映雪收到七枚，厉无常收到十三枚。')),
    settle(regroup?{presenceReviews:enter}:{}),
    select('战斗搜刮'),['create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))}],
    ['advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))}],
    hand(people,1),story('你放出灵兽乘风，厉无常放出傀儡藏雪。双方防守了一轮。<panel id="1"/>'),
    settle({memoryOps:{addEvents:[entry]}})]
}

export function fixedPrefix(id,models){
  const queue=id==='storyA'?commissionQueue():id==='storyB'?winterQueue():id==='storyC'?journeyQueue():
    id==='storyD'?bridgeQueue():id==='storyE'?marketQueue():null
  if(!queue)throw Error('该场景没有固定前置')
  return scripted(queue,models)
}
