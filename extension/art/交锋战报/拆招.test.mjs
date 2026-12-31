import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const script=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const cases=runInNewContext(script('样例.js')+'\nbattleCases')
const parse=runInNewContext(script('拆招.js')+'\nparseBattle')
const frame=raw=>parse({panel:{rounds:[raw]}}).frames[0]

test('全部离线战例保留当楼文字与参战者，读数不受初始状态影响',()=>{
  assert.ok(cases.length)
  for(const c of cases){
    const before=JSON.stringify(c)
    const result=parse(c)
    assert.equal(result.frames.length,c.panel.rounds.length,c.id)
    assert.equal(result.duration,c.seconds,c.id)
    assert.ok(result.reason,c.id)
    for(const fighter of c.teams){
      const end=result.final.find(x=>x.name===fighter.name)
      assert.ok(end,c.id+' '+fighter.name)
      assert.equal(end.team,fighter.team)
      assert.ok(c.panel.summary.includes(end.name+' '+end.hp+'/'+end.max))
    }
    for(const [i,f] of result.frames.entries()){
      assert.equal(f.raw,c.panel.rounds[i])
      assert.ok(f.raw.startsWith('--- '+f.label+' ---'))
      const lines=new Set(f.raw.split(/\r?\n/))
      for(const event of f.events){
        for(const line of event.text.split('\n'))assert.ok(lines.has(line),c.id+' '+line)
        if(!event.value)continue
        assert.match(event.value,/^[+−]\d+$/)
        assert.ok(event.text.includes(event.resource+event.value)||event.text.includes(event.resource+event.value.replace('−','-')))
      }
    }
    assert.equal(JSON.stringify(c),before)
  }
})

test('逐秒回放的实际收支与本批离线战例轮末完全相符',()=>{
  for(const c of cases){
    const hp=new Map(c.teams.map(p=>[p.name,p.hp]))
    for(const frame of parse(c).frames){
      for(const event of frame.events){
        if(!event.value||!hp.has(event.target))continue
        hp.set(event.target,hp.get(event.target)+Number(event.value.replace('−','-')))
      }
      for(const unit of frame.units){
        // 初次放出的灵兽或傀儡只有轮末数据，从下一秒起核对变化。
        if(hp.has(unit.name))assert.equal(hp.get(unit.name),unit.hp,[c.id,frame.label,unit.name].join(' '))
        hp.set(unit.name,unit.hp)
      }
    }
  }
})

test('暴击判定和实际扣除配对，排除试算、护盾和偏转',()=>{
  const f=frame([
    '--- 第 4 秒 ---',
    '[主要] 藏雪：机体攻击 → 韩映雪  d20(20)+24=44 对 d20(18)+28+0=46，暴击',
    '[主要] 藏雪：韩映雪 护盾吸收 1750',
    '[主要] 藏雪：上身·无甲 攻击11521 穿透1992 减免750 ×生克1 ×暴击1.5 ×受伤1.0692 = 18477，偏转923，灵气−923，气血−15804',
    '[主要] 藏雪：韩映雪·星斗纹劲装 试算伤害 15993 > 承力 1775，完整度 100% → 21%，严重破损',
    '[轮末] 韩映雪：灼烧 气血-1068',
    '轮末：韩映雪(气血2214/41207·灼烧)｜藏雪(结构19303/19303)'
  ].join('\n'))
  const [attack,guard,burn]=f.events
  assert.equal(attack.kind,'crit')
  assert.equal(attack.value,'−15804')
  assert.equal(guard.kind,'guard')
  assert.equal(guard.value,'')
  assert.equal(burn.value,'−1068')
  assert.equal(f.units[0].status,'灼烧')
  assert.equal(f.units[1].structure,true)
})

test('命中与未命中互不串联，保留治疗和傀儡结构的真实变化',()=>{
  const f=frame([
    '[主要] 沈青舟：赤霞玉折扇·玄冰牵丝诀 → 藏雪  d20(9)+22=31 对 d20(3)+26+0=29，命中',
    '[主要] 沈青舟：头部·机体 攻击5294 穿透742 减免1401 ×生克1 ×暴击1 ×范围1 = 4635，偏转0，灵气−0，结构−4635',
    '[主要] 沈青舟：霁月御灵法 → 厉无常  d20(10)+22=32 对 d20(8)+28+0=36，未命中',
    '[主要] 沈青舟：厉无常/足部 · 闪避后',
    '[主要] 沈青舟：厉无常 气血+3750',
    '[额外] 藏雪：沧浪活血丹 → 厉无常',
    '[额外] 藏雪：厉无常 气血+2625',
    '轮末：厉无常(气血15944/25358·流血)｜藏雪(结构19303/19303)'
  ].join('\n'))
  const [first,miss,passive,heal]=f.events
  assert.equal(first.target,'藏雪')
  assert.equal(first.resource,'结构')
  assert.equal(first.value,'−4635')
  assert.equal(miss.kind,'miss')
  assert.equal(miss.value,'')
  assert.equal(passive.actor,'厉无常')
  assert.equal(heal.kind,'heal')
  assert.equal(heal.skill,'沧浪活血丹')
  assert.equal(heal.value,'+2625')
})

test('第二秒开头的续战与不计时停战，保留未知消息',()=>{
  const s=parse({panel:{rawText:[
    '【真实战斗结算 · 共 1 秒（停止原因：战斗结束）】',
    '--- 第 2 秒 ---',
    '[环境] ：厉无常 死亡',
    '[环境] ：落雷(L=8) → 厉无常 头部·无甲 攻击35000000 穿透0 减免500 ×生克1 ×暴击1 = 34999500，偏转0，灵气−0，气血−25358',
    '轮末：厉无常(气血0/25358·死亡)',
    '--- 轮间交涉 · 不计时 ---',
    '[结束] ：停战',
    '附言原文'
  ].join('\n')}})
  assert.equal(s.duration,1)
  assert.equal(s.frames[0].label,'第 2 秒')
  const [bolt]=s.frames[0].events
  assert.equal(bolt.kind,'thunder')
  assert.equal(s.frames[0].events.length,1)
  assert.match(bolt.text,/死亡\n.*落雷/)
  assert.equal(bolt.value,'−25358')
  assert.equal(bolt.target,'厉无常')
  assert.equal(s.frames[1].label,'轮间交涉 · 不计时')
  assert.equal(s.frames[1].events[0].skill,'停战')
  assert.match(s.frames[1].raw,/附言原文/)
  assert.equal(parse({panel:{}}).frames.length,0)
})

test('双人合阵只扣本阵灵气，命中、实扣与阵破对应同一式',()=>{
  const c=cases.find(x=>x.id==='formation')
  const [field]=c.formations
  const [f]=parse(c).frames
  const moves=f.events.filter(e=>e.target===field.id)
  assert.equal(moves.length,1)
  const [strike]=moves
  assert.equal(strike.kind,'hit')
  assert.equal(strike.skill,'破阵')
  assert.equal(strike.resource,'灵气')
  assert.equal(strike.value,'−18')
  assert.equal(strike.remaining,0)
  assert.equal(strike.status,'阵破')
  assert.match(strike.text,/，命中\n.*灵气−18，剩余 0\n.*守山阵 · 阵破$/)
  const [broken]=f.formations
  assert.equal(broken.id,field.id)
  assert.equal(broken.mp,0)
  assert.equal(broken.active,false)
  assert.equal(broken.status,'阵破')
  assert.equal(broken.owners.length,2)
  assert.ok(broken.owners.every(name=>f.units.some(u=>u.name===name&&u.team===broken.team)))
  assert.ok(!f.units.some(u=>u.name===broken.name||u.name===broken.id))
})

test('单人守阵未被命中，轮末维持费另记',()=>{
  const c=cases.find(x=>x.id==='soloformation')
  const [f]=parse(c).frames
  const [field]=f.formations
  assert.equal(field.owners.length,1)
  const [miss,upkeep]=f.events.filter(e=>e.target===field.id)
  assert.equal(miss.kind,'miss')
  assert.equal(miss.value,'')
  assert.equal(upkeep.phase,'轮末')
  assert.equal(upkeep.actor,'')
  assert.equal(upkeep.skill,'维持阵法')
  assert.equal(upkeep.resource,'灵气')
  assert.equal(upkeep.value,'−2')
  assert.equal(upkeep.remaining,18)
  assert.equal(field.mp,18)
  assert.equal(field.active,true)
})

test('同名阵法按实例分开，无法识别归属的记录只保留原文',()=>{
  const formations=['甲','乙'].map(id=>({id,name:'守山阵',team:id,owners:[id+'方'],mp:20,max:20,active:true}))
  const rounds=[
    '[轮末] ：守山阵 灵气−2，剩余 18',
    [
      '[主要] 甲方：剑诀 → 乙·守山阵  d20(20)+8=28 对 d20(2)+8+0=10，暴击',
      '[主要] 甲方：乙·守山阵 原伤120，坚韧度4，灵气−20，剩余 0',
      '[主要] 甲方：守山阵 · 阵破',
      '[轮末] ：守山阵 灵气−2，剩余 18'
    ].join('\n')
  ]
  const [first,last]=parse({formations,panel:{rounds}}).frames
  assert.equal(first.raw,rounds[0])
  assert.equal(first.events.length,0)
  assert.equal(first.formations[1].mp,20)
  assert.equal(first.formations[1].active,true)
  assert.equal(last.events.length,2)
  assert.equal(last.events[0].kind,'crit')
  assert.equal(last.events[0].target,'乙')
  assert.equal(last.events[0].value,'−20')
  assert.equal(last.events[1].target,'甲')
  assert.equal(last.formations[0].mp,18)
  assert.equal(last.formations[1].status,'阵破')
})

test('个人求饶、未获接受与认输分别只读当次交涉',()=>{
  const [plea]=frame('[轮末] 厉无常：厉无常为自己求饶').events
  assert.equal(plea.action,'plea')
  assert.equal(plea.scope,'个人')
  assert.equal(plea.actor,'厉无常')
  const [refused]=frame('[准备] ：厉无常求饶，未获各方接受').events
  assert.equal(refused.action,'refuse')
  assert.equal(refused.actor,'厉无常')
  const [exit]=frame('[准备] ：厉无常 认输\n轮末：厉无常(气血125/25358·认输)').events
  assert.equal(exit.target,'厉无常')
  assert.equal(exit.status,'认输')
})

test('追逃分数不计气血，判定成功也可能在脱战前因流血死亡',()=>{
  const f=frame([
    '[额外] 韩映雪：逃跑 0 对 沈青舟 追击 52724.1038625，失败',
    '[额外] 厉无常：无人能追击，逃跑成功',
    '[额外] 厉无常：厉无常 死亡',
    '[额外] 厉无常：流血 气血-12',
    '轮末：厉无常(气血0/25358·死亡)｜韩映雪(气血100/41207)｜沈青舟(气血8000/27000)'
  ].join('\n'))
  const [chase,escape,death,loss]=f.events
  assert.equal(chase.result,'失败')
  assert.equal(chase.target,'沈青舟')
  assert.equal(chase.run,0)
  assert.equal(chase.chase,52724.1038625)
  assert.equal(chase.value,'')
  assert.equal(escape.result,'成功')
  assert.equal(escape.target,'')
  assert.equal(escape.chase,undefined)
  assert.equal(death.skill,'死亡')
  assert.equal(loss.target,'厉无常')
  assert.equal(loss.value,'−12')
  assert.ok(!f.events.some(e=>e.status==='脱战'))
})

test('行动受阻、挣脱和俘获的对抗结果不充当攻击伤害',()=>{
  const f=frame([
    '[主要] 韩映雪：冻结，跳过本轮行动',
    '[主要] 沈青舟：失能 d20(9) 总分22 对 18，成功',
    '[主要] 厉无常：干扰 → 沈青舟 d20(14) 总分32 对 d20(4) 含难度8 总分20，成功',
    '[主要] 苏渔：俘获 → 韩映雪 d20(7) 总分25 对 d20(8) 含难度15 总分39，失败'
  ].join('\n'))
  assert.equal(f.events.map(e=>e.action).join(','),'control,control,interfere,capture')
  assert.equal(f.events[1].result,'成功')
  assert.equal(f.events[2].target,'沈青舟')
  assert.equal(f.events[3].result,'失败')
  assert.ok(f.events.every(e=>!e.value))
})

test('十二队逐秒保留各自阵营，战前已被俘的人不再生成俘获事件',()=>{
  const free=parse(cases.find(c=>c.id==='free'))
  assert.equal(new Set(free.final.map(p=>p.team)).size,12)
  for(const f of free.frames){
    assert.equal(f.units.length,12)
    for(const u of f.units)assert.equal(u.team,free.final.find(p=>p.name===u.name).team)
  }
  const spoils=parse(cases.find(c=>c.id==='spoils'))
  assert.equal(spoils.final.find(p=>p.name==='沈青舟').status,'被俘获')
  assert.equal(spoils.frames[0].events.filter(e=>e.kind==='thunder').length,2)
  assert.ok(!spoils.frames[0].events.some(e=>e.action==='capture'))
})

test('真实求饶三种楼层分别保留请求、获准和拒绝续战的日志边界',()=>{
  const c=cases.find(c=>c.id==='plea')
  const events=parse(c).frames[0].events
  assert.equal(events.find(e=>e.action==='escape').result,'失败')
  assert.equal(events.at(-1).action,'plea')
  assert.equal(events.at(-1).actor,c.pending.求饶者)
  assert.equal(events.at(-1).scope,c.pending.求饶范围)
  const mercy=parse(cases.find(c=>c.id==='mercy'))
  assert.equal(mercy.duration,0)
  assert.equal(mercy.frames[0].events[0].action,'mercy')
  const continued=cases.find(c=>c.id==='refuse')
  assert.equal(continued.event,'拒绝求饶')
  const moves=parse(continued).frames[0].events
  assert.ok(!moves.some(e=>e.action==='refuse'))
  assert.equal(moves.find(e=>e.action==='interfere').result,'成功')
  assert.equal(moves.at(-3).action,'escape')
  assert.equal(moves.at(-2).skill,'流血')
  assert.equal(moves.at(-2).value,'−282')
  assert.equal(moves.at(-1).status,'脱战')
})

test('同一组追逃对抗交换主动方，分别判为脱战和未能脱战',()=>{
  const [run,exit]=parse(cases.find(c=>c.id==='escape')).frames[0].events
  const chase=parse(cases.find(c=>c.id==='chase')).frames[0].events
  assert.equal(run.result,'成功')
  assert.equal(exit.status,'脱战')
  assert.equal(chase.length,1)
  assert.equal(chase[0].result,'失败')
  assert.equal(chase[0].actor,run.target)
  assert.equal(chase[0].target,run.actor)
  assert.equal(chase[0].chase,run.run)
  assert.equal(chase[0].run,run.chase)
})
