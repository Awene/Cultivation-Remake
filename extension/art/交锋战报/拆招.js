// 只拆读当前战报。姓名、判定、轮末和实扣取自 slice-session 的原文，未识别的行保留在 raw。
function parseBattle(c={}){
  const panel=c.panel??{}
  const title=String(panel.title??'').match(/^(.+?)\s*·\s*(\d+)\s*秒[（(](.+)[）)]$/)
  const source=String(panel.rawText??'').replace(/\r\n?/g,'\n')
  const header=source.match(/^【真实战斗结算 · 共 (\d+) 秒（停止原因：(.+?)）】\n?/)
  const body=source.slice(header?.[0].length??0)
  const rounds=Array.isArray(panel.rounds)&&panel.rounds.length
    ? panel.rounds : body?body.split(/\n(?=--- (?:第 \d+ 秒|轮间交涉 · 不计时) ---)/):[]
  const roster=new Map([...(c.teams??[]),...(c.allies??[])].map(x=>[x.name,x]))
  // 同名阵法可分属不同阵营。以实例 ID 记账，维持者只提供归属，不分摊阵法的灵气。
  const formations=new Map((c.formations??[]).map(f=>[f.id,{...f,status:f.status??''}]))
  const fieldLabels=new Map([...formations.values()].map(f=>[f.id+'·'+f.name,f]))
  const final=[]
  for(const part of String(panel.summary??'').split('｜')){
    const m=part.trim().match(/^([^·]+)·(.+?)\s+(\d+)\/(\d+)[（(](\d+)%·(.+)[）)]$/)
    if(!m)continue
    const [,team,name,hp,max,,status]=m
    final.push({name,team,hp:Number(hp),max:Number(max),status})
    if(!roster.has(name))roster.set(name,{name,team})
  }

  function readUnits(text){
    const units=[]
    for(const part of text.split('｜')){
      const m=part.trim().match(/^(.+?)\((气血|结构)(\d+)\/(\d+)(?:·(.*))?\)$/)
      if(!m)continue
      const [,name,resource,hp,max,status='']=m
      const meta=roster.get(name)
      units.push({name,hp:Number(hp),max:Number(max),status,structure:resource==='结构',
        team:meta?.team??'',owner:meta?.owner??''})
    }
    return units
  }
  const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):''
  function frame(raw){
    const lines=raw.split(/\r?\n/)
    const label=lines[0].match(/^--- (.+) ---$/)?.[1]??''
    const units=readUnits(lines.find(x=>x.startsWith('轮末：'))?.slice(3)??'')
    const names=new Set([...roster.keys(),...units.map(u=>u.name)])
    const longest=[...names].sort((a,b)=>b.length-a.length)
    const targetName=(label,divider)=>longest.find(n=>label===n||label.startsWith(n+divider))??label.split(divider)[0]
    const events=[]
    let strike,cast,trigger,escaping
    for(const text of lines){
      const line=text.match(/^\[([^\]]+)\] *([^：]*)：(.*)$/)
      if(!line)continue
      const [,phase,actor,detail]=line
      function add(kind,target,skill,value='',resource=''){
        const event={actor,target,kind,phase,skill,value,resource,text}
        events.push(event)
        return event
      }
      function notice(action,skill,target='',extra){
        return Object.assign(add('other',target,skill),{action},extra)
      }
      if(strike&&(strike.actor!==actor||strike.phase!==phase))strike=null
      if(cast&&(cast.actor!==actor||cast.phase!==phase))cast=null
      if(trigger&&(trigger.actor!==actor||trigger.phase!==phase))trigger=null
      if(escaping&&(escaping.actor!==actor||escaping.phase!==phase))escaping=null

      // 轮末请求、交涉结果分属不同楼。拒绝后可能直接续战，不能从后续出手反推决定。
      const plea=detail.match(/^(.+?)(代表全队|为自己)求饶$/)
      if(plea){
        notice('plea',plea[2]+'求饶','',{actor:plea[1],scope:plea[2]==='代表全队'?'全队':'个人'})
        continue
      }
      if(detail==='求饶获准'){notice('mercy',detail);continue}
      const refused=detail.match(/^(.+?)求饶，未获各方接受$/)
      if(refused){notice('refuse','求饶未获接受','',{actor:refused[1]});continue}

      // 追逃的两个分数不是伤害。通过判定后还可能死于流血，实际脱战另有一行。
      const race=detail.match(/^逃跑 (\S+) 对 (.+?) 追击 (\S+)，(成功|失败)$/)
      if(race&&Number.isFinite(+race[1])&&Number.isFinite(+race[3])){
        const [,run,chaser,chase,result]=race
        const event=notice('escape','逃跑'+result,chaser,{run:Number(run),chase:Number(chase),result})
        escaping=result==='成功'?event:null
        continue
      }
      if(detail==='无人能追击，逃跑成功'){
        escaping=notice('escape','逃跑成功','',{result:'成功'})
        continue
      }
      const exit=detail.match(/^(.+?) (脱战|认输|寿尽|损坏|归器)$/)
      if(exit&&names.has(exit[1])){
        notice('exit',exit[2],exit[1],{actor:actor||exit[1],status:exit[2]})
        continue
      }
      const contest=detail.match(/^(俘获|干扰) → (.+?) d20\(\d+\) 总分\d+ 对 d20\(\d+\) 含难度\d+ 总分\d+，(成功|失败)$/)
      if(contest){
        const [,type,target,result]=contest
        notice(type==='俘获'?'capture':'interfere',type+result,target,{result})
        continue
      }
      const resist=detail.match(/^(.+?) d20\(\d+\) 总分\d+ 对 \d+，(成功|失败)$/)
      if(resist){notice('control','挣脱'+resist[1]+resist[2],actor,{result:resist[2]});continue}
      if(/^(冻结|眩晕)，跳过本轮行动$/.test(detail)){notice('control',detail,actor);continue}

      // 同一次出手的判定和伤害可被格挡、离场等消息隔开。下一次判定必须重新指定对象。
      const roll=detail.match(/^(.+?) → (.+?)\s+d20\(.+，(命中|暴击|未命中)$/)
      if(roll){
        const [,action,destination,result]=roll
        const target=fieldLabels.get(destination)?.id??targetName(destination,'·')
        const kind=result==='暴击'?'crit':result==='命中'?'hit':'miss'
        const event=add(kind,target,action.split('·').at(-1))
        strike=kind==='miss'?null:event
        cast=trigger=null
        continue
      }
      if(formations.size){
        const damage=detail.match(/^(.+?) 原伤\d+，坚韧度\d+，灵气−(\d+)，剩余 (\d+)$/)
        const upkeep=phase==='轮末'&&!actor&&detail.match(/^(.+?) 灵气−(\d+)，剩余 (\d+)$/)
        const loss=damage||upkeep
        if(loss){
          // 无人署名的维持费没有实例 ID，有多个同名在场阵法时仅保留原文。
          const candidates=upkeep?[...formations.values()].filter(f=>f.name===upkeep[1]&&f.active):[]
          const field=damage?fieldLabels.get(damage[1]):candidates.length===1?candidates[0]:null
          if(!field)continue
          const event=upkeep?add('other',field.id,'维持阵法')
            :strike?.target===field.id?strike:add('hit',field.id,'攻阵')
          if(event===strike)event.text+='\n'+text
          event.resource='灵气'
          event.value=signed(-Number(loss[2]))
          event.remaining=field.mp=Number(loss[3])
          strike=null
          continue
        }
        // 紧跟实扣的消散没有实例 ID，只与同一出手、同一阵名、灵气归零的事件合并。
        const prev=events.at(-1)
        const broken=formations.get(prev?.target)
        const status=prev?.skill==='维持阵法'?'灵气耗尽':'阵破'
        if(broken&&prev.actor===actor&&prev.phase===phase&&prev.remaining===0&&detail===broken.name+' · '+status){
          prev.text+='\n'+text
          prev.status=broken.status=status
          broken.active=false
          continue
        }
      }
      // 试算伤害、偏转、屏障吸收与灵气扣除均不能冒充掉血量。
      const loss=detail.match(/，(气血|结构)−(\d+)$/)
      if(loss&&detail.includes('，偏转')){
        const value=signed(-Number(loss[2]))
        const arrow=detail.indexOf(' → ')
        if(arrow>=0){
          const skill=detail.slice(0,arrow).replace(/\(L=\d+\)$/,'')
          const target=targetName(detail.slice(arrow+3),' ')
          // 环境结算有时先打印死亡通知，再打印致命伤。回放合为一击，证据仍按原行序。
          const note=events.at(-1)
          const terminal=note?.phase===phase&&note.actor===actor&&note.target===target&&/^(死亡|落败)$/.test(note.skill)
          if(terminal)events.pop()
          const event=add(/雷|闪电/.test(skill)?'thunder':'hit',target,skill,value,loss[1])
          if(terminal)event.text=note.text+'\n'+text
        }else if(strike){
          strike.resource=loss[1]
          strike.value=value
          strike.text+='\n'+text
        }
        strike=null
        continue
      }
      const summon=detail.match(/^(?:收回.+，)?放出(.+)$/)
      if(summon&&names.has(summon[1])){
        add('summon',summon[1],'放出'+summon[1])
        continue
      }
      const block=detail.match(/^(.+?)·.+ 格挡加值.+，成功$/)
      if(block){add('guard',block[1],'格挡');continue}
      const shield=detail.match(/^(.+?) 护盾(吸收)? (\d+)$/)
      if(shield){
        const skill=shield[2]?'护盾吸收':cast?.target===shield[1]?cast.skill:'护盾'
        add('guard',shield[1],skill)
        continue
      }
      const gain=detail.match(/^(.+?) (气血|结构)([+−-]\d+)$/)
      if(gain){
        const [,name,resource,delta]=gain
        const n=Number(delta.replace('−','-'))
        const periodic=phase==='轮末'||(escaping&&!names.has(name))
        const target=periodic?actor:name
        if(!n||!names.has(target))continue
        const supportSkill=cast?.target===target?cast.skill:trigger?.target===target?trigger.skill:''
        const skill=periodic?name:supportSkill||(resource==='结构'?'修复结构':'恢复气血')
        const event=add(n>0?'heal':'hit',target,skill,signed(n),resource)
        // 例如敌方进攻触发己方闪避恢复，日志行动者仍是敌方。
        if(trigger?.target===target&&!periodic)event.actor=target
        continue
      }
      const effect=detail.match(/^(.+?)\/.+ · (.+)$/)
      if(effect){trigger={phase,actor,target:effect[1],skill:effect[2]};continue}
      const support=detail.match(/^(.+?) → (.+)$/)
      if(support&&names.has(support[2])){
        cast={phase,actor,skill:support[1],target:support[2]}
        continue
      }
      const status=detail.match(/^(.+?) (获得.+|死亡|落败|被俘获|逃离|收回)$/)
      if(status&&names.has(status[1]))add('other',status[1],status[2])
      else if(phase==='结束'||phase==='交涉'||detail.includes('求饶'))add('other','',detail)
    }
    const result={label,units,events,raw}
    if(formations.size)result.formations=Array.from(formations.values(),f=>({...f}))
    return result
  }
  return {
    title:title?.[1]||panel.title||'交锋战报',
    duration:Number(title?.[2]??header?.[1]??0),
    reason:title?.[3]??header?.[2]??'',
    final,
    frames:rounds.filter(x=>typeof x==='string'&&x.trim()).map(frame)
  }
}
