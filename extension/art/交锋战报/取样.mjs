// 在仓库根目录运行 node extension/art/交锋战报/取样.mjs。仅做离线结算和写入相邻样例。
// 试阅用叙述、人物起始读数和剪影选择均独立于面板。战报文字直接来自 advance_battle。
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {读数,人物气血上限} from '../../../extension/cultivation-remake/lib/combat/rules.mjs'
import {单位集群} from '../../../extension/cultivation-remake/lib/combat/companions.mjs'
import {原型库} from '../../../extension/cultivation-remake/lib/companions/catalog.mjs'
import {建立功法索引} from '../../../extension/cultivation-remake/lib/combat/arts.mjs'
import {最近展示} from '../../../extension/cultivation-remake/lib/inventory/panels.mjs'
import {搜刮意向} from '../../../extension/cultivation-remake/lib/inventory/loot-panel.mjs'

import {生成定义} from '../../../extension/cultivation-remake/lib/inventory/generate.mjs'
import {搜刮遗留} from '../../../extension/cultivation-remake/lib/inventory/loot.mjs'
import {执行背包} from '../../../extension/cultivation-remake/lib/inventory/tools.mjs'
import {实际精华} from '../../../extension/cultivation-remake/lib/combat/equipment.mjs'
import {估值} from '../../../extension/cultivation-remake/lib/economy/value.mjs'
import {hashText} from '../../../extension/cultivation-remake/lib/settlement/mvu-commit.mjs'
import {摘录词条} from './摘录词条.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('../../../extension/cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const make=previousStat=>createPlanDTurnSession(data,{previousStat})
const state=s=>s.exportRecoveryDraft().stagedSave
const han='npc_fj_04_002',li='npc_enemy_li',player='player'
const skip=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
function tool(s,name,args){
  const r=s.execPlannerTool(name,args)
  assert.ok(name==='advance_battle'?r.panelId:r.accepted,r.error)
  return r
}
function open(ids,battleType='切磋',save,teams){
  const s=make(save)
  const participants=ids.map((id,i)=>({id,team:teams?.[i]??i+1}))
  tool(s,'create_battle',{battleType,participants})
  return s
}
function actor(save,{name,team}){
  const p=save.人物[name]
  const idx=建立功法索引({人物:{[name]:p},参战:{[name]:{}},功法库:save.功法库}).get(name)
  const max=读数(p,p.战斗配装,idx,save.物品库).气血上限
  const hp=Math.max(0,max-(p.资源池.气血损失||0))
  const sex=p.性别||(p.体质.元阴!=null&&p.体质.元阳==null?'女':'男')
  return {name,team:'队伍'+team,hp,max,sex}
}
// 只为已经出现在本段战报中的招式取色。来源是本次结算前的离线样本，不读当前存档。
function images(before,teams,allies,panel){
  const moves=new Map()
  const record=(def,kind,name=def?.名称)=>{
    if(!name||!panel.rawText.includes(name))return
    const {名称,类型,形式,子类,品质,五行,五行精华}=def
    const entry={kind,名称,类型,形式,子类,品质,五行,五行精华}
    // 同名异物仅凭日志无法区分，留原文字。
    if(moves.has(name)&&JSON.stringify(moves.get(name))!==JSON.stringify(entry))moves.set(name,null)
    else moves.set(name,entry)
  }
  for(const {name} of teams){
    const h=before.人物[name].持有
    for(const id of h.功法)record(before.功法库[id],'功法')
    for(const id of Object.keys(h.物品))record(before.物品库[id],'物品')
    for(const item of Object.values(h.装备)){
      const weapon=before.物品库[item.物品ID]
      for(const action of Object.values(weapon.攻击动作??{}))record(weapon,'装备',action)
    }
  }
  for(const ally of allies){
    const unit=before.人物[ally.owner].持有[ally.kind][ally.name]
    for(const id of unit.技能)record(before.功法库[id],'功法')
    ally.rank=unit.品质
    ally.element=unit.成长?.五行
    ally.prototypeName=unit.成长?.原型||unit.种族
  }
  return Object.fromEntries(moves)
}
// 续战使用战况中的实际损失。新出战的单体按主人持有记录转换，傀儡的 hp/max 表示结构。
function companion(before,owner,team,{名称:name,类别:kind},panel){
  const deployed=before.战况?.人物?.[name]
  let body=deployed,pool=deployed?.资源池
  if(deployed){
    assert.equal(before.战况.出战记录[name].主人,owner)
  }else{
    assert.ok(panel.rounds[0].includes('[准备] '+owner+'：放出'+name))
    const group=单位集群(kind,before.人物[owner].持有[kind][name],team)
    assert.equal(group.数量,1)
    body=group.人物模板
    pool=group.资源池
  }
  const max=body.结构上限??人物气血上限(body)
  const hp=Math.max(0,max-pool.气血损失)
  return {name,team,owner,kind,hp,max}
}
// 仅取本段开始时已存在的阵法实例。维持者、人名和阵营均与 inspect_battle 交叉验证。
function formations(before,roster){
  return roster.阵法.map(({id,team,维持者})=>{
    const f=before.战况.阵法[id],art=before.功法库[f.功法]
    assert.equal(f.阵营,'队伍'+team)
    assert.deepEqual(f.维持者,维持者.map(key=>roster.participants.find(p=>p.id===key).name))
    return {id,name:art.名称,team:f.阵营,owners:f.维持者,kind:'阵法',rank:art.品质,element:art.五行,
      mp:f.灵气,max:art.基础数值.灵气容量,active:f.已结阵,toughness:art.基础数值.坚韧度}
  })
}
// 仅在取样时从同一战斗结算的副本摘录公开详情。逐项对照原主、实例和签名，
// 不把详情写回遗留清单，原始序号、搜刮标记及下一楼校验均沿用正式回执。
function lootDetail(save,row){
  if(row.类别==='灵石')return null
  const gear=row.类别==='装备'
  const instance=gear?save.人物[row.原主].持有.装备[row.id]:null
  const def=row.素材??save.物品库[gear?instance.物品ID:row.id]
  assert.equal(def.名称,row.名称)
  if(!row.素材){
    assert.equal(save.人物[row.原主].人物ID,row.人物ID)
    assert.equal(hashText(JSON.stringify(gear?[instance,def]:def)),row.签名)
  }
  const {完整度}=row
  const {类型,形式,子类,五行,五行精华,攻击动作,消耗}=def
  const detail={类型,形式,子类,五行,五行精华,攻击动作,消耗,...摘录词条(def),
    参考价:估值(def,{完整度}).单价}
  if(def.效果||def.触发效果)assert.ok(detail.词条?.length,row.名称+' 缺少词条')
  if(def.代价||def.副作用)assert.ok(detail.代价说明,row.名称+' 缺少代价说明')
  if(gear&&完整度<100){
    detail.实际精华=实际精华({...def,完整度})
    const costs=执行背包(save,row.原主,'inspect_inventory',{kind:'维修',search:row.id})
    detail.维修费=costs.列表.find(item=>item.装备ID===row.id).费用
  }
  return detail
}
// 可选的战况单页取样。共持阵法取破阵前，其他战例与回放末帧对齐。只导出展示所需的当场读数。
const fieldSamples=process.argv.includes('--field')?{}:null
function sampleField(save,units){
  return Object.fromEntries(units.map(({name,owner,kind})=>{
    const p=owner?save.战况.人物[name]:save.人物[name]
    const idx=建立功法索引({人物:{[name]:p},参战:{[name]:{}},功法库:save.功法库}).get(name)
    const v=读数(p,p.战斗配装??save.战况.参战[name],idx,save.物品库)
    const {大境界,小境界}=p.修炼进度
    const row={realm:大境界+小境界,hp:v.气血,mp:v.灵气,capacity:v.灵气上限}
    // 破甲只列本帧实际穿戴的槽位，不带出未使用的背包或备用装备。
    if(v.配装.按槽.size)row.slots=[...v.配装.按槽].map(([slot,g])=>[slot,g.装备.名称||g.名称])
    if(owner){
      const pet=save.人物[owner].持有[kind][name]
      const 原型=pet.成长?.原型||pet.种族
      const 形=原型库.find(x=>x.类别===kind&&x.名.includes(原型))?.形
      row.companion={形,体型:p.体型,描述:pet.描述,五行精华:p.五行精华,
        ...(kind==='灵兽'?{属性:p.属性,天然攻击:p.天然攻击,天然防御:p.天然防御}:{})}
    }
    return [name,row]
  }))
}
function sample(meta,s,args){
  const before=state(s)
  const roster=tool(s,'inspect_battle',{}).result
  const teams=roster.participants.filter(u=>!u.id.startsWith('unit:')).map(p=>actor(before,p))
  const result=tool(s,'advance_battle',args)
  const panel=s.getStats().panelsById[result.panelId]
  assert.equal(panel.type,'battle')
  assert.equal(result.elapsedSeconds,meta.seconds)
  assert.ok(panel.rawText.endsWith(panel.rounds.join('\n')))
  const allies=[]
  for(const {name,team} of teams){
    const {curHp,maxHp}=result.postStatus[name]
    assert.ok(panel.rounds.at(-1).includes(name+'(气血'+curHp+'/'+maxHp))
    assert.ok(panel.summary.includes(team+'·'+name+' '+curHp+'/'+maxHp+'（'))
    const unit=before.人物[name].出战配置
    if(unit && panel.rounds.some(text=>text.includes(unit.名称+'('))){
      allies.push(companion(before,name,team,unit,panel))
    }
  }
  for(const member of [...teams,...allies]){
    const slot=roster.participants.find(p=>p.name===member.name)
    if(slot?.离场)member.离场=slot.离场
  }
  const {ended,stopReason}=result
  const {结束原因,胜方,求饶方}=result.ending??{}
  const after=state(s)
  const pending=after.战况?.待回应
  if(fieldSamples&&['clash','formation','siege','free'].includes(meta.id))
    fieldSamples[meta.id]=sampleField(meta.id==='formation'?before:after,[...teams,...allies])
  assert.deepEqual(pending,result.待回应)
  return {...meta,battleType:roster.battleType,spectator:!roster.participants.some(x=>x.id===player),panel,teams,allies,
    ...(panel.loot && {lootDetails:panel.loot.条目.map(row=>lootDetail(after,row))}),
    ended,stopReason,ending:ended?{结束原因,胜方,求饶方}:null,event:args.event,previousPending:roster.待回应,pending,
    ...(roster.阵法?.length && {formations:formations(before,roster)}),images:images(before,teams,allies,panel),lootCount:panel.loot?.条目.length??0}
}

function continued(ids,type='切磋'){
  const s=open(ids,type)
  tool(s,'advance_battle',{orders:ids.map(skip)})
  const save=state(s)
  save.presentNpcIds=ids.filter(id=>id!==player)
  return save
}
// 按 extension/loot.test.mjs 在内存中结束战斗楼，下一楼从最近展示提取遗留并重新验证意向。
function pickup(s,panel){
  tool(s,'submit_plan_handoff',{scene:{presentNpcIds:[]},elapsedSeconds:0,
    refs:{characters:[]},beats:[{order:1,summary:'雪谷雷落',panelId:panel.id}],stopAt:'雪停'})
  s.buildSettlementUserMessage('风雪消散。<panel id="'+panel.id+'"/>')
  const verdict=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(verdict.accepted,verdict.error)
  const {panels,commitVersion,finalSave}=s.getCommitCandidate()
  const loot=panels[panel.id].loot
  assert.deepEqual(loot,panel.loot)
  const index=key=>1+loot.条目.findIndex(x=>x.类别===key||x.id===key)
  const picks=[[index('灵石'),100],[index('厉无常/武器一'),1],[index('厉无常/随身1'),1]]
  const input=搜刮意向(loot,picks)
  const recentPanels=最近展示([{variables:[{remake_meta:{panels,commitVersion}}]}])
  const next=createPlanDTurnSession(data,{previousStat:finalSave,playerInput:input,recentPanels,floor:3})
  const receipt=tool(next,'collect_loot',{step:1})
  const scene=next.getStats().panelsById[receipt.panelId]
  assert.equal(scene.type,'scene')
  assert.equal(scene.data.标题,'战后搜刮')
  assert.equal(receipt.result.背包.灵石变化,100)
  assert.equal(scene.data.变化.length,picks.length)
  return {picks,input,panel:scene}
}
function thunder(meta){
  const save=continued([player,li],'死斗')
  save.战况.环境伤害=[{名称:'落雷',大境界:'大乘',目标:['厉无常']}]
  const s=make(save)
  const c=sample(meta,s,{orders:[skip(player),skip(li)]})
  return {...c,pickup:pickup(s,c.panel)}
}

function marathon(){
  const save=state(make())
  save.presentNpcIds=[han,li]
  for(const name of ['韩映雪','厉无常']){
    const p=save.人物[name]
    delete p.出战配置
    p.战斗配装.装备栏={}
    p.运转功法={}
    p.持有.装备={}
  }
  return open([han,li],'切磋',save)
}

function siege(teamSize=3){
  const save=state(make())
  const names=['阮青竹','秦无争','沈知秋','陆栖迟','南渡旧药庐的守夜人','顾十七','裴雪衣','贺云深','苏渔','云岭巡山弟子','何清月','范白石']
  const ids=names.map((name,i)=>{
    const p=structuredClone(save.人物[i%2?'厉无常':'韩映雪'])
    p.人物ID='trial_siege_'+i
    p.npc信息.称呼=name
    delete p.出战配置
    p.战斗配装.装备栏={}
    p.持有.装备={}
    // 为参战者复制同型功法的定义，战报里的触发来源也显示本人姓名。
    const remap=id=>id.replace(/^[^/]+/,name)
    p.持有.功法=p.持有.功法.map(id=>{
      save.功法库[remap(id)]=structuredClone(save.功法库[id])
      return remap(id)
    })
    for(const slot of Object.keys(p.运转功法)) p.运转功法[slot]=remap(p.运转功法[slot])
    save.人物[name]=p
    return p.人物ID
  })
  save.presentNpcIds=ids
  return open(ids,'切磋',save,ids.map((_,i)=>Math.floor(i/teamSize)+1))
}

// 守山阵定义和凝神测试状态沿用 extension/battle.test.mjs。先实际结阵，再跨楼指定阵法 ID。
function guard(meta,solo){
  const save=state(make())
  const defenders=solo?[han]:[han,li]
  save.presentNpcIds=defenders
  save.功法库.守山阵={名称:'守山阵',描述:'借山势化解冲击。',类型:'阵法',五行:'土',大境界:'炼气',品质:'凡',
    基础数值:{灵气容量:20,坚韧度:4},特殊效果:[{触发:'运转时',修正:'减免',数值:'+3'}]}
  for(const name of solo?['韩映雪']:['韩映雪','厉无常'])save.人物[name].持有.功法.push('守山阵')
  const s=open([player,...defenders],'切磋',save,[1,...defenders.map(()=>2)])
  const build=id=>({...skip(id),额外:{类型:'结阵',功法:'守山阵'}})
  tool(s,'advance_battle',{orders:[skip(player),...defenders.map(build)]})
  let next=state(s)
  if(!solo){
    const second=make(next)
    tool(second,'advance_battle',{orders:[player,...defenders].map(skip)})
    next=state(second)
    next.人物.沈青舟.资源池.常规状态.push({名称:'强化',类型:'强化',显示名:'凝神',层数:2,效果:{命中:'+100'}})
  }
  const t=make(next)
  const [{id}]=tool(t,'inspect_battle',{}).result.阵法
  const attack={...skip(player),主要:{类型:'攻击',目标:id,方式:'破阵'}}
  const c=sample(meta,t,{orders:[attack,...defenders.map(skip)]})
  const f=state(t).战况.阵法?.[id]
  assert.equal(c.formations[0].owners.length,defenders.length)
  assert.equal(c.formations[0].mp,solo?20:18)
  assert.ok(c.panel.rawText.includes('破阵 → '+id+'·守山阵'))
  if(solo){
    assert.equal(f.灵气,18)
    assert.ok(f.已结阵 && c.panel.rawText.includes('守山阵 灵气−2，剩余 18'))
  }else{
    assert.equal(f,undefined)
    assert.ok(c.panel.rawText.includes('守山阵 · 阵破'))
  }
  return c
}

// 沿用 extension/battle.test.mjs 的惜命、致残测试档。先由引擎产生交涉，再从同一存档分叉。
function negotiations(){
  const s=open([player,han],'死斗')
  const first=tool(s,'advance_battle',{orders:[skip(player),skip(han)]})
  const save=state(s),p=save.人物.韩映雪
  save.战况.参战.韩映雪.战斗意愿='惜命'
  p.资源池.战斗状态.push({名称:'致残',层数:3,效果:{}})
  p.属性.机敏=5
  p.资源池.气血损失=Math.round(first.postStatus.韩映雪.maxHp/2)
  const ask=make(save)
  const plea=sample({
    id:'plea',label:'临阵求饶',seconds:1,
    hint:'死斗续战 · 测试档中韩映雪惜命、负伤。她逃跑失败，轮末由引擎发起求饶，等待下一楼回应。',
    before:'你抬手放出折扇。韩映雪拖着伤腿往后退，乘风已从她头顶扑下。',
    after:'一片鸦羽落在脚边。韩映雪把重剑搁在雪地上，哑声道：“饶我一命。”'
  },ask,{})
  assert.equal(plea.pending.求饶者,'韩映雪')
  const branch=state(ask)
  const mercy=sample({
    id:'mercy',label:'获准后续',seconds:0,
    hint:'求饶分支 · 各方同意，轮间结束战斗，不再推进时间。乘风已在上一楼阵亡。',
    before:'你垂下折扇，给韩映雪让开了路。',
    after:'韩映雪扶着剑站起来，朝你深深一揖。'
  },make(structuredClone(branch)),{event:'接受求饶'})
  const refuse=sample({
    id:'refuse',label:'拒绝后续',seconds:1,
    hint:'求饶分支 · 从同一楼末拒绝求饶，再结算一秒。韩映雪干扰成功，趁无人追击时脱战。',
    before:'你没有收扇。韩映雪握紧剑柄，忽然扬起一片碎雪。',
    after:'等你重新看清谷口，雪地上只剩一道断断续续的血迹。'
  },make(structuredClone(branch)),{event:'拒绝求饶'})
  for(const c of [mercy,refuse]){
    assert.deepEqual(c.previousPending,plea.pending)
    assert.equal(c.pending,undefined)
  }
  assert.equal(mercy.ending.结束原因,'求饶获准')
  assert.ok(refuse.panel.rawText.includes('无人能追击，逃跑成功'))
  return [plea,mercy,refuse]
}

function flight(meta,runner){
  const save=state(make())
  save.presentNpcIds=[li]
  delete save.人物.沈青舟.出战配置
  delete save.人物.厉无常.出战配置
  const ids=[player,li]
  const orders=ids.map(id=>id===runner?{...skip(id),额外:{类型:'逃跑'}}:skip(id))
  const c=sample(meta,open(ids,'死斗',save),{orders})
  assert.match(c.panel.rawText,runner===li?/追击 [\d.]+，成功/:/追击 [\d.]+，失败/)
  return c
}

// 多名原主、损坏装备、玩家被俘的只读清单。沿用战斗测试的擒拿状态和落雷环境。
function spoils(meta){
  const save=state(make())
  const extra=JSON.parse(JSON.stringify(save.人物.韩映雪).replaceAll('韩映雪/','苏渔/'))
  for(const db of [save.物品库,save.功法库])for(const [id,def] of Object.entries(db)){
    if(id.startsWith('韩映雪/'))db[id.replace('韩映雪/','苏渔/')]=structuredClone(def)
  }
  extra.人物ID='trial_spoils'
  extra.npc信息.称呼='苏渔'
  save.人物.苏渔=extra
  const ids=[player,han,li,extra.人物ID]
  save.presentNpcIds=ids.slice(1)
  delete save.人物.沈青舟.出战配置
  delete save.人物.厉无常.出战配置
  const first=open(ids,'死斗',save)
  tool(first,'advance_battle',{orders:ids.map(skip)})
  const next=state(first)
  next.人物.韩映雪.资源池.常规状态.push({名称:'强化',类型:'强化',显示名:'擒拿',层数:2,效果:{俘获判定:'+100'}})
  const second=make(next)
  tool(second,'advance_battle',{orders:ids.map(id=>id===han?{...skip(id),主要:{类型:'俘获',目标:player}}:skip(id))})
  const last=state(second)
  assert.equal(last.战况.参战.沈青舟.离场,'被俘获')
  last.战况.环境伤害=[{名称:'落雷',大境界:'大乘',目标:['厉无常','苏渔']}]
  const c=sample(meta,make(last),{orders:ids.slice(1).map(skip)})
  assert.ok(c.panel.loot.只读)
  assert.equal(new Set(c.panel.loot.条目.map(x=>x.原主)).size,2)
  assert.ok(c.panel.loot.条目.some(x=>x.完整度===0))
  return c
}


// 压力档在战前给四人安排额外随身装备。原主、数量、顺序与签名都交由战斗结算生成。
function treasure(meta){
  const save=state(make())
  const names=['韩映雪','厉无常','苏渔','顾十七']
  const ids=[player,han,li]
  delete save.人物.沈青舟.出战配置
  names.slice(2).forEach((name,i)=>{
    const base=names[i]
    const p=JSON.parse(JSON.stringify(save.人物[base]).replaceAll(base+'/',name+'/'))
    for(const db of [save.物品库,save.功法库]){
      for(const [key,def] of Object.entries(db)){
        if(key.startsWith(base+'/'))db[key.replace(base+'/',name+'/')]=structuredClone(def)
      }
    }
    p.人物ID='trial_hoard_'+i
    p.npc信息.称呼=name
    save.人物[name]=p
    ids.push(p.人物ID)
  })
  const kinds=['刀剑','长兵','轻甲','项链','扇类','阵器','耳饰','法衣','软兵','拳套','戒指','射器','幡类','盾牌','乐器','手饰','重甲','术器','佩饰','重器']
  for(const [i,name] of names.entries()){
    const p=save.人物[name]
    delete p.出战配置
    p.持有.灵石+=i*1223
    for(const id of Object.keys(p.持有.物品))p.持有.物品[id]=3+i
    for(const [j,subtype] of kinds.entries()){
      const id=生成定义(save,{form:'装备',subtype,realm:['元婴','金丹','筑基'][(i+j)%3],
        quality:'玄黄地凡玄黄天'[(2*j+i)%7],element:'金木水火土'[(j+i)%5]})
      p.持有.装备[name+'/备用'+j]={物品ID:id,来源:'正式',完整度:[100,83,100,49,95,100,67,100,0][(j+i)%9]}
    }
  }
  save.presentNpcIds=ids.slice(1)
  const first=open(ids,'死斗',save,[1,2,2,2,2])
  const orders=ids.map(skip)
  tool(first,'advance_battle',{orders})
  const next=state(first)
  next.战况.环境伤害=[{名称:'落雷',大境界:'大乘',目标:names}]
  const s=make(next)
  const c=sample(meta,s,{orders})
  const loot=c.panel.loot
  assert.ok(!loot.只读&&loot.条目.length>=100)
  assert.equal(new Set(loot.条目.map(r=>r.原主)).size,4)
  const all=loot.条目.flatMap((r,i)=>r.锁定?[]:[[i+1,r.数量]])
  const sentence=搜刮意向(loot,all)
  const verify=搜刮遗留(state(s),'沈青舟',[loot],sentence)
  assert.equal(verify.背包.明细.length,all.length)
  return c
}

const cases=[
  sample({
    id:'duel',label:'雪谷交锋',seconds:2,
    hint:'双人切磋 · 乘风与藏雪出战。请求推进二十轮，第二秒因玩家重伤暂停。',
    before:'谷口的风卷起一蓬雪。你抖开折扇，厉无常已将塔盾横在身前。',
    after:'你退了半步，脚下新雪洇出几点红。对面那柄塔盾仍悬在半空。'
  },open([player,li]),{rounds:20}),
  sample({
    id:'clash',label:'三方混战',seconds:3,
    hint:'三队混战 · 乘风与藏雪也在场，第三秒有单位离场。傀儡以结构计损。',
    before:'三串脚印从不同方向延伸到雪坪中央。韩映雪抬剑时，厉无常的盾沿也已经亮了起来。',
    after:'风把雪雾吹散了一线，露出藏雪陷在雪里的半截机身。'
  },open([player,han,li]),{rounds:20}),
  sample({
    id:'watch',label:'旁观切磋',seconds:5,
    hint:'旁观切磋 · 两人一傀儡。韩映雪落败时还剩一点气血，百分比按原回执四舍五入。',
    before:'你站在石阶外。韩映雪和厉无常隔着三丈积雪互行一礼，随后一同出手。',
    after:'韩映雪收剑拱手。厉无常也垂下盾牌，让出下山的路。'
  },open([han,li]),{rounds:20}),
  thunder({
    id:'thunder',label:'落雷终局',seconds:1,
    hint:'跨楼续战 · 本段仅推进一秒，接续上段的第一秒。用环境落雷检验大额伤害、死亡与战场遗留。',
    before:'雷声自山脊滚落。两人刚在雪中站稳，一道电光便照亮了整座山谷。',
    after:'雷声散去，谷底只剩雪粒落在残甲上的细响。'
  }),
  sample({
    id:'truce',label:'轮间停战',seconds:0,
    hint:'轮间交涉 · 双方同意停战。保留交涉记录，战斗时钟没有前进。',
    before:'交锋间隙，韩映雪收剑问道：“今日到此为止，如何？”',
    after:'厉无常点头退开。你看见两人各自掸去肩上的薄雪。'
  },make(continued([han,li])),{event:'停战'}),
  sample({
    id:'siege',label:'十二人阵',seconds:1,
    hint:'压力试阅 · 四队十二人同场，包含长称呼和多重状态。以雪谷人物为底本构造测试档。',
    before:'雪坪四角各站着三人。你倚着山门外的石栏，听见场边的铜锣响了一声。',
    after:'头一阵符光未散，场边已经有人举手示意暂停。'
  },siege(),{rounds:20}),
  sample({
    id:'marathon',label:'二十轮',seconds:20,
    hint:'压力试阅 · 两人卸下装备、停运功法，不携伙伴，连续切磋二十轮。抵达本次推进上限，战斗仍在继续。',
    before:'韩映雪解下重剑，厉无常也把塔盾搁在石台上。两人约定，这一场只在术法上见高下。',
    after:'雪地上尽是烧焦和结冰的痕迹。两人隔着一道水汽，谁也没有认输。'
  },marathon(),{rounds:20}),
  guard({
    id:'formation',label:'守山阵',seconds:1,
    hint:'双人合阵 · 韩映雪与厉无常共同维持，乘风与藏雪各随其主。沿用测试档的凝神加成，第三秒破阵。',
    before:'韩映雪长剑指地，厉无常按住盾沿。两缕土黄的光在雪地上接成一圈，阵眼正落在两人之间。',
    after:'阵纹从中断开。你还没来得及收扇，藏雪已从扑面的雪雾里撞了出来。'
  },false),
  guard({
    id:'soloformation',label:'独守山门',seconds:1,
    hint:'单人持阵 · 韩映雪独自维持守山阵。第二秒破阵未中，轮末维持耗去两点灵气，阵法仍在运转。',
    before:'韩映雪一人立在山门前。石阶上的阵纹已经合拢，你向乘风打了个手势。',
    after:'乘风擦着剑尖掠过，落回你肩头。石阶上的光暗了几分，阵纹依旧首尾相接。'
  },true),
  sample({
    id:'free',label:'十二人混战',seconds:2,
    hint:'压力试阅 · 十二人各自为战，十二支队伍。沿用四队切磋的人物测试档，只改分队，第二秒有人落败。',
    before:'这回雪坪上没有划线。十二个人各自选了落脚处，谁也不肯把后背留给旁人。',
    after:'秦无争率先跌出了圈外。场边铜锣一响，众人暂时收了手。'
  },siege(1),{rounds:20}),
  ...negotiations(),
  flight({
    id:'escape',label:'脱身',seconds:1,
    hint:'追逃成功 · 厉无常与沈青舟都没有携带伙伴。厉无常在额外行动中逃跑，追击未能拦住他。',
    before:'厉无常瞥了一眼山道尽头，忽然抽身掠向谷口。',
    after:'你追到拐角时，最后一缕遁光已经没入林间。'
  },li),
  flight({
    id:'chase',label:'追逃受阻',seconds:1,
    hint:'逃跑失败 · 同样的两名参战者，这次由沈青舟试图脱身。厉无常追上，战斗仍在继续。',
    before:'你趁着风雪转急，提气朝谷口掠去。',
    after:'刚绕过山石，前路便被一面塔盾截住了。'
  },player),
  spoils({
    id:'spoils',label:'俘后遗留',seconds:1,
    hint:'只读遗留 · 四方死斗测试档。你在上一楼被俘，本楼落雷击中两名对手。两人的遗留合并列出，含损坏装备。',
    before:'韩映雪扣着你的手腕。谷口雷光一闪，厉无常与苏渔的身影都消失在白光里。',
    after:'雪地上散着两人的衣甲。你试着动了动手腕，仍旧挣不脱。'
  }),
  treasure({
    id:'treasure',label:'百件遗留',seconds:1,
    hint:'四名原主各携二十件备用装备。试着筛选玄品装备，再跨页勾选。只有确认后才会写入下方输入栏。',
    before:'四人围着阵眼散开，山巅的劫云忽然沉了下来。',
    after:'雪谷重归寂静。几只裂开的储物袋落在石阶下，剑穗、符纸和碎玉散了一地。'
  })
]
assert.equal(cases.find(c=>c.id==='thunder').lootCount,7)
assert.equal(cases.find(c=>c.id==='siege').teams.length,12)
assert.equal(new Set(cases.find(c=>c.id==='free').teams.map(x=>x.team)).size,12)
assert.equal(cases.find(c=>c.id==='marathon').panel.rounds.length,20)

const text='// 由取样.mjs 生成。仅用于交锋战报离线试阅。\nconst battleCases = '+JSON.stringify(cases,null,2)+'\n'
if(fieldSamples){
  assert.equal(text,fs.readFileSync(new URL('样例.js',import.meta.url),'utf8').replaceAll('\r\n','\n'),'请先核对交锋战报版本')
  fs.writeFileSync(new URL('../山河人物志/战况读数.js',import.meta.url),
    '// node extension/art/交锋战报/取样.mjs --field 生成。\nconst battleReadings = '+JSON.stringify(fieldSamples,null,2)+'\n')
}else fs.writeFileSync(new URL('样例.js',import.meta.url),text)
for(const c of cases) console.log(c.id,c.teams.length,c.allies.length,c.panel.rounds.length,c.panel.rounds.join('\n').split('\n').length,c.panel.title)
