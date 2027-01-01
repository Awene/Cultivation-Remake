import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createPlanDTurnSession, PLAN_D_PLANNER_TOOLS, PLAN_D_SETTLEMENT_TOOLS } from './cultivation-remake/src/slice-session.mjs'
import { currentRoster, fillManagementCommand } from './cultivation-remake/src/ui.mjs'
import { renderProseWithBattlePanels } from './cultivation-remake/src/host-tt.mjs'
import { parseInlineProfiles } from './cultivation-remake/lib/settlement/mvu-commit.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const make=(opts={})=>createPlanDTurnSession(data,opts)
const copy=x=>JSON.parse(JSON.stringify(x))
const han='npc_fj_04_002', bai='npc_fj_04_004', gong='npc_fj_11_003'
const grade=(id,target='核心人物',source='本轮',evidence='拜师礼成')=>({id,target,source,evidence})
const block=(id,n,text)=>'<character_profile id="'+id+'" panelId="'+n+'">'+text+'</character_profile>'
const sel=(s,id)=>s.execPlannerTool('get_character',{id}).result
function prep(s,id) {
  const out=s.execPlannerTool('prepare_character',id?{id}:{create:{姓名:'林小满',L:1}})
  assert.ok(out.accepted,out.error)
  return out.result
}
function plan(s,ids=[],promotions=[],presentNpcIds=ids) {
  return s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds},
    refs:{characters:ids.map(id=>({id,fields:[]}))},stopAt:'等待回应',beats:[{order:1,summary:'药铺内交谈。'}],promotions})
}
function verify(s,extra={}) {
  return s.execSettlementTool('submit_settlement',{verdict:'OK',...extra})
}
function finish(s,text,extra={}) {
  s.buildSettlementUserMessage(text)
  const out=verify(s,extra)
  assert.ok(out.accepted,JSON.stringify(out))
  return copy(s.getCommitCandidate())
}
function base() {
  const s=make(), {id}=prep(s)
  assert.ok(plan(s,[id]).accepted)
  const pkg=finish(s,'林小满回头。'+block(id,1,'<appearance>左眉有疤</appearance><identity>药铺学徒</identity><aspiration>越权</aspiration>'),
    {appearanceReviews:[{id,quote:'林小满回头'}]})
  return {id,previousStat:pkg.finalSave,previousProse:pkg.cleanProse,baseCommitVersion:pkg.commitVersion}
}
const render=pkg=>{
  const el={}
  renderProseWithBattlePanels(el,pkg.cleanProse,'系统',1,pkg.panels)
  return el.innerHTML
}
const npc=pkg=>pkg.finalSave.人物.林小满.npc信息

test('正式交接工具公开升级与核验协议，T1/T2/T3 首次建档读各自初值，旧档有等级优先',()=>{
  assert.ok(PLAN_D_PLANNER_TOOLS.find(t=>t.function.name==='submit_plan_handoff').function.parameters.properties.promotions)
  assert.ok(PLAN_D_SETTLEMENT_TOOLS.at(-1).function.parameters.properties.promotionReviews)
  const s=make(), a=data.npcCatalog.find(c=>c.name==='阿团')
  assert.equal(sel(s,han).重要性,'核心人物')
  assert.equal(prep(s,bai).重要性,'核心人物')
  assert.equal(prep(s,gong).重要性,'重要人物')
  assert.equal(prep(s,a.id).重要性,'普通人物')
  assert.ok(plan(s,[bai,gong,a.id]).accepted)
  const pkg=finish(s,'白秋禾推门。公输绫进屋。'+block(gong,2,'<goal>修好机关</goal><aspiration>未授权</aspiration>')+'阿团招手。',
    {appearanceReviews:[{id:bai,quote:'白秋禾推门'},{id:gong,quote:'公输绫进屋'},{id:a.id,quote:'阿团招手'}]})
  assert.deepEqual(['1','2','3'].map(k=>pkg.panels[k].grade),['核心人物','重要人物','普通人物'])
  assert.match(render(pkg),/修好机关/)
  assert.doesNotMatch(JSON.stringify(pkg),/未授权|秘而不宣/)
  delete pkg.finalSave.人物.公输绫.npc信息.重要性
  pkg.finalSave.人物.白秋禾.npc信息.重要性='普通人物'
  const t=make({previousStat:pkg.finalSave})
  assert.equal(sel(t,gong).重要性,'重要人物')
  assert.equal(sel(t,bai).重要性,'普通人物')
})

test('同楼先初见后收徒，面板按人物和位置匹配，补录不能自行证明升级或覆盖初见',()=>{
  const s=make(),{id}=prep(s)
  assert.ok(plan(s,[id],[grade(id)]).accepted)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/panelId="1"/)
  assert.match(brief,/panelId="2"/)
  const raw='林小满进屋。'+block(id,1,'<appearance>左眉有疤</appearance><identity>药童</identity><plans>不应出现</plans>')+
    '你接了林小满的拜师茶。'+block(id,2,'<habit>先煎甘草</habit><aspiration>悬壶济世</aspiration><appearance>易容</appearance><values>暗中想法</values>')
  const t=make({restoredDraft:copy(s.exportRecoveryDraft({rawProse:raw}))})
  const msg=t.buildSettlementUserMessage(raw)
  assert.doesNotMatch(msg,/不应出现|易容/)
  const appearanceReviews=[{id,quote:'林小满进屋'}]
  assert.equal(verify(t,{appearanceReviews,promotionReviews:[{id,quote:'悬壶济世'}]}).accepted,false)
  const pkg=finish(t,raw,{appearanceReviews,promotionReviews:[{id,quote:'你接了林小满的拜师茶',discard:['values']}]})
  assert.equal(pkg.panels[1].grade,'普通人物')
  assert.equal(pkg.panels[2].grade,'核心人物')
  assert.equal(pkg.panels[1].data.人生心愿,undefined)
  assert.equal(pkg.panels[2].history.可见身份,'药童')
  assert.equal(pkg.panels[1].characterId,id)
  assert.equal(pkg.panels[2].characterId,id)
  assert.equal(npc(pkg).公开档案.人生心愿,'悬壶济世')
  assert.equal(npc(pkg).公开档案.行事习惯,'先煎甘草')
  assert.equal(npc(pkg).重要性,'核心人物')
  assert.doesNotMatch(JSON.stringify(pkg),/暗中想法|易容|不应出现/)
  const html=render(pkg)
  assert.match(html,/此前已知/)
  assert.ok(html.indexOf('普通人物')<html.indexOf('拜师茶') && html.indexOf('拜师茶')<html.indexOf('核心人物'))
  assert.equal(s.exportRecoveryDraft().stagedSave.人物.林小满,undefined)
})

test('初见即有关系只展示一个目标级面板，未成立时只保留原级公开字段',()=>{
  for (const yes of [true,false]) {
    const s=make(),{id}=prep(s)
    assert.ok(plan(s,[id],[grade(id,'核心人物','初见','已有师徒关系')]).accepted)
    const text=(yes?'林小满向师父行礼。':'林小满进屋。')+block(id,1,'<identity>学徒</identity><plans>一同下山</plans>')
    const pkg=finish(s,text,{appearanceReviews:[{id,quote:'林小满'}],promotionReviews:[{id,quote:yes?'林小满向师父行礼':''}]})
    assert.equal(npc(pkg).重要性,yes?'核心人物':'普通人物')
    assert.equal(pkg.panels[1].grade,npc(pkg).重要性)
    assert.equal(pkg.panels[2],undefined)
    assert.equal(npc(pkg).公开档案.可见身份,'学徒')
    assert.equal(JSON.stringify(pkg).includes('一同下山'),yes)
  }
})

test('拒绝拜师或漏出场撤回补录与面板，不丢原档，隐藏面板不能越权通过核验',()=>{
  const b=base(),{id}=b,s=make(b)
  assert.ok(plan(s,[id],[grade(id)]).accepted)
  const text='你婉拒了拜师请求。'+block(id,1,'<aspiration>孤身出诊</aspiration>')
  s.buildSettlementUserMessage(text)
  assert.equal(verify(s).accepted,false)
  assert.equal(verify(s,{promotionReviews:[{id:han,quote:'婉拒'}]}).accepted,false)
  const pkg=finish(s,text,{promotionReviews:[{id,quote:''}]})
  assert.deepEqual(npc(pkg),b.previousStat.人物.林小满.npc信息)
  assert.equal(pkg.panels[1],undefined)
  assert.doesNotMatch(JSON.stringify(pkg),/孤身出诊|越权/)
  assert.doesNotMatch(render(pkg),/<panel\b|remake-character|补录/)
  const d=make(),who=prep(d)
  assert.ok(plan(d,[who.id],[grade(who.id)]).accepted)
  const dropped=finish(d,'无人前来。'+block(who.id,2,'<plans>伪造</plans>'),{appearanceReviews:[{id:who.id,quote:''}]})
  assert.equal(dropped.finalSave.人物.林小满,undefined)
  assert.doesNotMatch(JSON.stringify(dropped),/伪造/)
})

test('上轮临场组队只记关系，下一轮凭原句补升。错候选、伪引和复用旧事都不允许',()=>{
  const b=base(),{id}=b,s=make(b)
  assert.ok(plan(s,[id]).accepted)
  const quote='你和林小满结队南下'
  const pkg=finish(s,quote+'。',{npcUpdates:[{name:'林小满',fields:{关系:'组队同行'}}]})
  assert.equal(npc(pkg).重要性,'普通人物')
  const opts={previousStat:pkg.finalSave,previousProse:pkg.cleanProse,baseCommitVersion:pkg.commitVersion}
  const t=make(opts)
  assert.equal(plan(t,[id],[grade(id,'重要人物','上轮','约定拜师')]).accepted,false)
  assert.equal(plan(t,[id],[grade(id,'重要人物','旧档','师徒')]).accepted,false)
  assert.ok(plan(t,[id],[grade(id,'重要人物','上轮',quote)]).accepted)
  assert.equal(t.checkGradeSource('',pkg.commitVersion,'已改文'),false)
  assert.equal(t.checkGradeSource('','另一分支',pkg.cleanProse),false)
  assert.ok(t.checkGradeSource('',pkg.commitVersion,pkg.cleanProse))
  const after=finish(t,'今日你们在河边歇脚。'+block(id,1,'<goal>过河</goal><plans>未经授权</plans>'),
    {promotionReviews:[{id,quote}]})
  assert.equal(npc(after).重要性,'重要人物')
  assert.equal(npc(after).公开档案.眼前所求,'过河')
  assert.doesNotMatch(JSON.stringify(after),/未经授权/)
  const again=make({...opts,previousStat:after.finalSave})
  assert.equal(plan(again,[id],[grade(id,'核心人物','上轮',quote)]).accepted,false)
  assert.equal(plan(again,[id],[grade(id,'核心人物','旧档','组队同行')]).accepted,false)
  assert.ok(plan(again,[id]).accepted)
  assert.match(again.getGeminiBriefText(),/过河/)
  assert.doesNotMatch(again.getGeminiBriefText(),/character_profile/)
})

test('手动降级必须独立发送，仅目标降一档，不能越权改另一人、关联数值、旧快照或自动反弹',()=>{
  const s=make()
  prep(s,bai)
  assert.ok(plan(s,[bai,han]).accepted)
  const old=finish(s,'白秋禾回来了。',{appearanceReviews:[{id:bai,quote:'白秋禾回来了'}]})
  const cmd='（降级韩映雪人物重要性）'
  const opts={previousStat:old.finalSave,baseCommitVersion:old.commitVersion}
  const denied=make({...opts,playerInput:'她说“'+cmd+'”。'})
  assert.equal(plan(denied,[han],[grade(han,'重要人物')]).accepted,false)
  assert.ok(plan(denied,[han]).accepted)
  assert.equal(finish(denied,'风雪如旧。').finalSave.人物.韩映雪.npc信息.重要性,'核心人物')
  const t=make({...opts,playerInput:cmd+'\n'+cmd})
  assert.ok(plan(t,[han,bai]).accepted)
  assert.ok(!t.checkGradeSource('',old.commitVersion,''))
  assert.ok(t.checkGradeSource(cmd,old.commitVersion,''))
  const raw='风雪如旧。'
  t.buildSettlementUserMessage(raw)
  assert.equal(verify(t,{npcUpdates:[{name:'白秋禾',fields:{重要性:'普通人物'}}]}).accepted,false)
  assert.equal(verify(t,{npcUpdates:[{name:'韩映雪',affinityDelta:-5}]}).accepted,false)
  const retry=make({restoredDraft:copy(t.exportRecoveryDraft({rawProse:raw}))})
  const after=finish(retry,raw)
  const p=after.finalSave.人物.韩映雪, original=old.finalSave.人物.韩映雪
  assert.equal(p.npc信息.重要性,'重要人物')
  assert.equal(original.npc信息.重要性,'核心人物')
  assert.equal(after.finalSave.人物.白秋禾.npc信息.重要性,'核心人物')
  assert.deepEqual(p.持有,original.持有)
  assert.equal(p.npc信息.好感度,original.npc信息.好感度)
  assert.equal(after.panels[1],undefined)
  const u=make({previousStat:after.finalSave,previousProse:raw})
  assert.equal(sel(u,han).重要性,'重要人物')
  assert.equal(plan(u,[han],[grade(han,'核心人物','旧档',original.npc信息.关系)]).accepted,false)
  assert.equal(plan(u,[han],[grade(han,'核心人物','上轮',raw)]).accepted,false)
})

test('核心可明确指定普通并同时锁定，跨档仍需独立指令，保留旧档且拒绝多目标',()=>{
  const s=make()
  assert.ok(plan(s,[han]).accepted)
  const old=finish(s,'积雪未融。')
  const slot={stat_data:old.finalSave,remake_meta:{swipe:0,commitVersion:old.commitVersion}}
  const {actions}=currentRoster([{variables:[slot],swipe_id:0}]).find(x=>x.id===han)
  const down=actions.find(a=>a.target==='普通人物').command
  const lock=actions.find(a=>a.lock===true).command
  assert.equal(down,'（将韩映雪的人物重要性降低为普通人物）')
  const original='我提到“（降级韩映雪人物重要性）”。\n（降级林小满人物重要性）'
  const input={value:original,dispatchEvent(){},focus(){}}
  fillManagementCommand(input,actions.find(a=>a.target==='重要人物').command,actions)
  fillManagementCommand(input,lock,actions)
  fillManagementCommand(input,down,actions)
  assert.equal(input.value,original+'\n'+down+'\n'+lock)
  const turn=playerInput=>make({previousStat:old.finalSave,baseCommitVersion:old.commitVersion,playerInput})
  assert.throws(()=>turn(down+'\n（降级韩映雪人物重要性）'),/冲突/)
  const quoted=turn('写下'+down)
  assert.ok(plan(quoted,[han]).accepted)
  assert.equal(finish(quoted,'风雪如旧。').finalSave.人物.韩映雪.npc信息.重要性,'核心人物')
  const t=turn(input.value)
  assert.ok(plan(t,[han],[grade(han)]).accepted)
  const info=finish(t,'风雪如旧。').finalSave.人物.韩映雪.npc信息
  const before=old.finalSave.人物.韩映雪.npc信息
  assert.equal(before.重要性,'核心人物')
  assert.equal(info.重要性,'普通人物')
  assert.equal(info.重要性锁定,true)
  assert.equal(info.降级时关系,before.关系)
  assert.deepEqual(info.公开档案,before.公开档案)
  assert.equal(info.好感度,before.好感度)
})

test('玩家直升、锁定、解锁和离场重逢，只读已选候选，点按钮保留输入框草稿',()=>{
  const b=base(), {id}=b
  const slot={stat_data:b.previousStat,remake_meta:{swipe:1,commitVersion:b.baseCommitVersion}}
  const msg={variables:[null,slot],swipe_id:1}
  assert.deepEqual(currentRoster([{...msg,swipe_id:0}]),[])
  const a=currentRoster([msg]).find(x=>x.id===id)
  let inputs=0
  const input={value:'我出门。',dispatchEvent(e){assert.equal(e.type,'input');inputs++},focus(){}}
  const cmd=a.actions.find(x=>x.target==='核心人物').command
  fillManagementCommand(input,cmd)
  fillManagementCommand(input,cmd)
  assert.equal(input.value,'我出门。\n（将林小满的人物重要性提升为核心人物）')
  assert.equal(inputs,1)
  const canceled=make({...b,playerInput:'我出门。'})
  assert.ok(plan(canceled,[]).accepted)
  assert.equal(npc(finish(canceled,'出门。')).重要性,'普通人物')
  const locked=make({...b,playerInput:'（锁定林小满人物重要性）'})
  assert.ok(plan(locked,[id]).accepted)
  const lockedSave=finish(locked,'林小满告辞。').finalSave
  assert.equal(lockedSave.人物.林小满.npc信息.重要性锁定,true)
  assert.equal(plan(make({previousStat:lockedSave}),[id],[grade(id)]).accepted,false)
  const t=make({previousStat:lockedSave,playerInput:input.value+'\n（解锁林小满人物重要性）'})
  assert.ok(plan(t,[],[grade(id,'重要人物')]).accepted)
  const pkg=finish(t,'林小满告辞。你独自出门。',{presenceReviews:[{id,status:'离场',quote:'林小满告辞'}]})
  assert.equal(npc(pkg).重要性,'核心人物')
  assert.equal(npc(pkg).重要性锁定,false)
  assert.equal(npc(pkg).关系,'初见')
  assert.equal(pkg.panels[1].grade,'核心人物')
  assert.deepEqual(pkg.finalSave.presentNpcIds,[])
  const u=make({previousStat:pkg.finalSave})
  assert.ok(plan(u,[id]).accepted)
  assert.match(u.getGeminiBriefText(),/重逢/)
  const again=finish(u,'林小满来了。<panel id="1"/>')
  assert.equal(again.panels[1].kind,'return')
  assert.equal(again.panels[1].characterId,id)
  assert.match(render(again),/重逢 · 林小满/)
  assert.doesNotMatch(render(again),/data-grade="核心人物" open/)
})

test('多时点档案禁止按顺序猜测，重复、缺编号、非法字段和跨 ID 都不导入',()=>{
  const req=[{id:'x',panelId:'1',fields:['identity']},{id:'x:up',characterId:'x',panelId:'2',fields:['plans']}]
  const raw=block('x',2,'<identity>假身份</identity><plans>南下</plans>')+block('x',1,'<identity>学徒</identity>')
  assert.deepEqual(parseInlineProfiles(raw,req).profiles,[{id:'x:up',近期打算:'南下'},{id:'x',可见身份:'学徒'}])
  assert.deepEqual(parseInlineProfiles(raw+raw,req).profiles,[])
  assert.deepEqual(parseInlineProfiles(raw.replaceAll(/ panelId="."/g,''),req).profiles,[])
  assert.deepEqual(parseInlineProfiles(block('x',3,'<plans>北上</plans>')+block('y',2,'<plans>北上</plans>'),req).profiles,[])
})

test('靠称呼结识的定稿人物在重逢和管理名单里不曝光隐藏姓名与预设外貌',()=>{
  const s=make()
  prep(s,bai)
  assert.ok(plan(s,[bai],[],[]).accepted)
  const pkg=finish(s,'蒙面女子走进药铺。<panel id="1"/>片刻后她独自离去。',{
    appearanceReviews:[{id:bai,label:'蒙面女子',quote:'蒙面女子走进药铺'}],
    presenceReviews:[{id:bai,status:'离场',quote:'片刻后她独自离去'}]
  })
  const t=make({previousStat:pkg.finalSave})
  assert.ok(plan(t,[bai]).accepted)
  const again=finish(t,'蒙面女子走来。<panel id="1"/>')
  assert.equal(again.panels[1].data.称呼,'蒙面女子')
  assert.equal(again.panels[1].data.外貌,undefined)
  const roster=currentRoster([{variables:[{stat_data:pkg.finalSave,remake_meta:{commitVersion:pkg.commitVersion,swipe:0}}]}])
  assert.doesNotMatch(JSON.stringify([roster,again.panels]),/白秋禾|荒古圣体/)
})

test('升级和精选可同轮结算，升级未成立时只记原事件，玩家降级后暂停自动放行',()=>{
  const b=base(),{id}=b
  const quote='你接过林小满的拜师茶'
  const event={summary:quote,type:'关系转折',participants:['player',id],knownBy:['player',id],keywords:['师徒']}
  const picks=s=>s.settlementTools().find(t=>t.function.name==='submit_settlement').function.parameters.properties.memoryOps.properties.milestones
  const request={addEvents:[event],milestones:[{npcId:id,newEvent:1}]}
  const s=make(b)
  assert.ok(plan(s,[id],[grade(id)]).accepted)
  const raw=quote+'。'
  assert.match(s.buildSettlementUserMessage(raw),/0\/10条，0\/400字/)
  assert.deepEqual(picks(s).items.properties.npcId.enum,[id])
  assert.equal(picks(s).items.properties.newEvent.maximum,2)
  const failed=verify(s,{promotionReviews:[{id,quote:''}],memoryOps:request})
  assert.equal(failed.accepted,false)
  assert.equal(failed.errors[0].path,'memoryOps.milestones')
  const pkg=finish(s,raw,{promotionReviews:[{id,quote}],memoryOps:request})
  assert.equal(npc(pkg).重要性,'核心人物')
  const {milestones:[ms],newEvents:events}=pkg.memoryDelta
  const memoryArchive={events,npcMilestones:{[id]:[{...ms,eventIds:[ms.eventId]}]}}
  const lower=make({previousStat:pkg.finalSave,memoryArchive,playerInput:'（降级林小满人物重要性）'})
  assert.ok(plan(lower,[id]).accepted)
  assert.match(lower.getGeminiBriefText(),/拜师茶/)
  const down=finish(lower,'他在晒药。')
  assert.equal(npc(down).重要性,'重要人物')
  const ordinary=make({previousStat:down.finalSave,memoryArchive,playerInput:'（降级林小满人物重要性）'})
  assert.ok(plan(ordinary,[id]).accepted)
  assert.doesNotMatch(ordinary.getGeminiBriefText(),/拜师茶/)
  assert.equal(picks(ordinary).maxItems,0)
  const old=finish(ordinary,'他收起药篓。')
  assert.equal(npc(old).重要性,'普通人物')
  const up=make({previousStat:old.finalSave,memoryArchive,playerInput:'（将林小满的人物重要性提升为核心人物）'})
  assert.ok(plan(up,[id]).accepted)
  assert.match(up.getGeminiBriefText(),/拜师茶/)
  assert.deepEqual(picks(up).items.properties.npcId.enum,[id])
})

test('手动提升在场人物也需审核面板，旧档不重写，未授权外貌和不公开的心愿都丢弃',()=>{
  const b=base(),{id}=b
  const s=make({...b,playerInput:'（将林小满的人物重要性提升为核心人物）'})
  assert.ok(plan(s,[id],[grade(id,'重要人物')]).accepted)
  const raw='林小满低头晒药。'+block(id,1,'<identity>亲传弟子</identity><habit>总会掰开药材查看</habit><aspiration>秘密心愿</aspiration>')
  s.buildSettlementUserMessage(raw)
  assert.equal(verify(s).accepted,false)
  const pkg=finish(s,raw,{promotionReviews:[{id,quote:'',discard:['aspiration']}]})
  assert.equal(npc(pkg).重要性,'核心人物')
  assert.equal(npc(pkg).关系,'初见')
  assert.equal(npc(pkg).公开档案.行事习惯,'总会掰开药材查看')
  assert.equal(npc(pkg).公开档案.可见身份,'药铺学徒')
  assert.doesNotMatch(JSON.stringify(pkg),/亲传弟子|秘密心愿/)
})

test('宿主控制器串联模拟三段，保存失败后重试不重发正文，事件与等级只提交一次',async t=>{
  const {EventEmitter}=await import('node:events')
  const {createPlanDController}=await import('./cultivation-remake/src/host-tt.mjs')
  const {createLocalRecoveryStore}=await import('./cultivation-remake/src/slice-session.mjs')
  const {id,previousStat,previousProse,baseCommitVersion}=base()
  const bus=new EventEmitter(),events=new Proxy({},{get:(_,key)=>String(key)})
  const chat=[{mes:previousProse,swipe_id:0,variables:[{stat_data:previousStat,remake_meta:{commitVersion:baseCommitVersion,swipe:0}}]}]
  const input={},el={},storage=new Map(),calls=[]
  const store=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
  const profile={id:'test',name:'DS',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
  const quote='你接过林小满递来的拜师茶'
  let saveCount=0,disk
  const ctx={
    characterId:0,characters:[{name:'雪谷'}],getCurrentChatId:()=>'chat',
    mainApi:'openai',chatCompletionSettings:{chat_completion_source:'openai',openai_model:'writer'},
    extensionSettings:{connectionManager:{selectedProfile:'story',profiles:[profile,{id:'story',api:'openai',model:'writer','secret-id':'story-ref'}]},cultivationRemakePlanD:{storyProfileId:'story',profileId:'test',boundCharacters:{雪谷:true}}},
    ConnectionManagerRequestService:{async sendRequest(_,messages) {
      const choosing=calls.length===0,planning=calls.length===1
      const name=choosing?'load_tool_groups':planning?'submit_plan_handoff':'submit_settlement'
      calls.push(name)
      if (!choosing && !planning) assert.match(messages[1].content,/一生行医/)
      const args=choosing?{groups:[]}:planning?{elapsedSeconds:0,scene:{presentNpcIds:[id]},refs:{characters:[{id,fields:[]}]},
        stopAt:'等待回应',beats:[{order:1,summary:'拜师礼成'}],promotions:[grade(id)]}:
        {verdict:'OK',promotionReviews:[{id,quote}],npcUpdates:[{name:'林小满',fields:{关系:'正式师徒'}}],
          memoryOps:{addEvents:[{type:'关系转折',participants:['player',id],knownBy:['player',id],keywords:['拜师'],summary:quote}]}}
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
        tool_calls:[{id:'call'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }}
  }
  const st={chat,eventSource:bus,event_types:events,
    async saveChatConditional(){ disk=structuredClone(chat);if (++saveCount===2) throw Error('模拟断线') },
    async Generate() {
      calls.push('Gemini')
      const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input.value}]}
      bus.emit(events.CHAT_COMPLETION_SETTINGS_READY,payload)
      assert.match(payload.messages[0].content,/拜师礼成/)
      assert.match(payload.messages[0].content,/panelId="1"/)
      const mes=quote+'。'+block(id,1,'<aspiration>一生行医</aspiration>')+'<story_end/>'
      chat.push({is_user:true,mes:input.value},{mes,swipe_id:0,swipes:[mes]})
      bus.emit(events.MESSAGE_RECEIVED,chat.length-1,'normal')
      return mes
    }}
  const original={document:globalThis.document,st:globalThis.SillyTavern}
  globalThis.document={querySelector:key=>key==='#send_textarea'?input:el}
  globalThis.SillyTavern={getContext:()=>ctx}
  t.after(()=>{globalThis.document=original.document;globalThis.SillyTavern=original.st})
  const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore:store})
  await assert.rejects(controller.runFullTurn('我收他为徒。'),/模拟断线/)
  assert.equal(controller.hasPendingDraft(),true)
  await assert.rejects(controller.retrySettlementOnly(),{code:'SAVE_UNCONFIRMED'})
  chat.splice(0,chat.length,...disk)
  const out=await controller.retrySettlementOnly()
  assert.equal(saveCount,2)
  assert.equal(out.ok,true,JSON.stringify(out))
  assert.equal(out.alreadyCommitted,true)
  assert.deepEqual(calls,['load_tool_groups','submit_plan_handoff','Gemini','submit_settlement'])
  assert.equal(chat.length,3)
  assert.doesNotMatch(chat[2].mes,/character_profile|一生行医/)
  const v=chat[2].variables[0]
  assert.equal(v.stat_data.人物.林小满.npc信息.重要性,'核心人物')
  assert.equal(v.stat_data.人物.林小满.npc信息.关系,'正式师徒')
  assert.equal(v.remake_meta.panels[1].data.人生心愿,'一生行医')
  assert.equal(v.remake_meta.memoryDelta.newEvents.length,1)
  assert.equal(previousStat.人物.林小满.npc信息.重要性,'普通人物')
  assert.match(el.innerHTML,/一生行医/)
  assert.equal(controller.hasPendingDraft(),false)
})
