import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {environment,entryReview,planningStatus,storyStatus} from './cultivation-remake/src/onboarding.mjs'
import {versionedEntry,entryRevision} from './cultivation-remake/src/entry-template.mjs'
import {prepareEntry,deliverEntry,importIssue} from './cultivation-remake/src/entry-import.mjs'
import {readPreset,targetHash,approved} from './cultivation-remake/src/compatibility.mjs'
import {shellVersion} from './cultivation-remake/src/release-context.mjs'

function sample(){
  const profile={id:'p',name:'测试',api:'custom',mode:'cc',model:'ds','api-url':'https://hidden.invalid','secret-id':'private-ref'}
  const ctx={mainApi:'openai',characters:[],
    getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>'示例'}),
    chatCompletionSettings:{chat_completion_source:'makersuite',google_model:'gm',
      prompts:[{identifier:'a',name:'同名项',content:'private-body'}],prompt_order:[{character_id:100000,order:[{identifier:'a',enabled:true}]}]},
    extensionSettings:{connectionManager:{selectedProfile:'w',profiles:[profile,{id:'w',name:'写作',api:'makersuite',model:'gm','secret-id':'writer-ref'}]},cultivationRemakePlanD:{profileId:'p',storyProfileId:'w'}},
    ConnectionManagerRequestService:{sendRequest(){assert.fail('不可请求模型')}},
    remakeCompatibility:{host:'模拟 1.0',plugins:[{id:'third',version:'1.0',enabled:true,features:{x:true}}]}}
  const m={releaseId:'new',engineVersion:'2.0',generation:2,rulesVersion:'r2',saveSchema:3,entryRevision:'0.1',contentVersion:'abcdefghijk'}
  const releases={describe(ref){
    if(!ref)return m
    if(ref.releaseId!=='old')throw Error('找不到旧版')
    return {...m,releaseId:'old',engineVersion:'1.0',generation:1}
  }}
  const preset=readPreset(ctx)
  const catalog={presets:[{name:preset.name,version:preset.version,release:'new',host:'模拟 1.0',revision:1,
    targets:[{id:'prompt/a',hash:targetHash(preset.rows[0]),required:true,name:'同名项',reason:'测试原因',action:'手动关闭'}]}],
    plugins:[{id:'third',name:'测试扩展',reason:'测试原因',action:'检查选项',release:'new',version:'1.0',feature:'x'}]}
  const snapshot={bound:false}
  return {ctx,profile,catalog,snapshot,releases}
}
test('插件自身版本与交付清单一致，无卡缺配置时显示未验证，不出兼容承诺',()=>{
  const manifest=JSON.parse(readFileSync(new URL('./cultivation-remake/manifest.json',import.meta.url)))
  assert.equal(manifest.version,shellVersion)
  const r=environment({ctx:{},snapshot:{bound:false}})
  assert.match(r.warnings.join(' '),/Agent 模型.*正文模型/)
  assert.match(r.unknown.join(' '),/酒馆版本.*内核.*预设.*插件/)
  assert.doesNotMatch(JSON.stringify(r),/已验证|通过|已兼容/)
  const partial=environment({ctx:{},releases:{describe:()=>({releaseId:'missing'})},snapshot:{bound:false}})
  assert.match(partial.unknown.join(' '),/无法核对新局/)
})
test('检测只使用新局发行，原存档版本单列。旧局缺失时不可冒用默认版',()=>{
  const s=sample()
  Object.assign(s.snapshot,{bound:true,slot:{remake_meta:{}},ref:{releaseId:'old'}})
  const res=environment(s,s.catalog),rows=Object.fromEntries(res.rows)
  assert.match(rows.新局版本,/内核 2.0.*规则 r2.*内容 abcdefghij.*存档 v3/)
  assert.match(rows.当前存档,/内核 1.0/)
  assert.equal(res.warnings.length,2)
  for(const ref of [undefined,{releaseId:'missing'}]){
    s.snapshot.ref=ref
    assert.match(environment(s).unknown.join(' '),/当前存档/)
    assert.equal(Object.fromEntries(environment(s).rows).当前存档,undefined)
  }
})
test('精确适配及插件冲突各自判定，未收录、内容变动、禁用和不明开关不误报',()=>{
  const s=sample(),check=()=>environment(s,s.catalog)
  const before=JSON.stringify(approved)
  assert.match(check().warnings.join(' '),/可能干扰正文生成.*预设处理.*已知插件冲突.*检查选项/)
  assert.equal(environment(s,{plugins:[],presets:[]}).warnings.length,0)
  s.ctx.chatCompletionSettings.prompts[0].content='other'
  assert.equal(check().warnings.length,1)
  assert.match(check().warnings[0],/插件冲突/)
  const env=s.ctx.remakeCompatibility,p=env.plugins[0]
  for(const plugins of [[{...p,enabled:false}],[{...p,version:'2.0'}],[{...p,features:{x:false}}]]){
    env.plugins=plugins
    assert.equal(check().warnings.length,0)
    assert.doesNotMatch(check().unknown.join(' '),/无法完整核实/)
  }
  for(const plugins of [null,{},[],[null],[p,p],[{...p,features:{}}]]){
    env.plugins=plugins
    assert.equal(check().warnings.length,0)
    assert.match(check().unknown.join(' '),/无法完整核实/)
  }
  assert.equal(JSON.stringify(approved),before)
})
test('同名插头、预设、请求正文、服务地址和密钥引用均不得把敏感值带入报告',()=>{
  const s=sample()
  s.profile.name='sk-fixture-credential'
  s.ctx.getPresetManager=()=>({apiId:'openai',getSelectedPresetName:()=>'https://private.invalid'})
  s.ctx.chatCompletionSettings.google_model='api_key=private'
  s.ctx.characters.push({data:{extensions:{cultivation_remake_opening:true}}})
  const before=JSON.stringify(s.ctx),report=JSON.stringify(environment(s))
  assert.match(report,/已有本格修仙入口卡/)
  assert.match(report,/已隐藏/)
  assert.doesNotMatch(report,/fixture|private|hidden|https|secret-id|api_key/)
  assert.equal(JSON.stringify(s.ctx),before)
})
test('两路配置分开，检查沿用规划路由的限制且不触发工具调用',()=>{
  const {ctx,profile}=sample(),inspect=()=>planningStatus(ctx,'p')
  assert.equal(inspect().issue,undefined)
  assert.equal(storyStatus(ctx).name,'写作 · makersuite · gm')
  delete profile['secret-id']
  assert.match(inspect().issue,/独立密钥/)
  profile.api='openrouter'
  assert.equal(inspect().code,'ROUTE_MISSING_SECRET_ID')
  profile['secret-id']='agent-ref'
  assert.match(inspect().hint,/未实测/)
  profile.api='deepseek'
  assert.equal(inspect().issue,undefined)
  ctx.extensionSettings.disabledExtensions=['connection-manager']
  assert.match(inspect().issue,/连接管理器/)
  ctx.extensionSettings.connectionManager.profiles.push({...profile})
  assert.match(inspect().issue,/唯一/)
  assert.equal(storyStatus(ctx).code,'NO_HOST_TRANSPORT')
  ctx.extensionSettings.disabledExtensions=[]
  assert.equal(storyStatus(ctx).issue,undefined)
  ctx.onlineStatus='no_connection'
  assert.match(storyStatus(ctx).issue,/未连接/)
})

test('未绑定时排除其他角色的专属正则。绑定后核对已授权的本卡正则',()=>{
  const s=sample()
  s.ctx.characterId=0
  s.ctx.characters=[{avatar:'other.png',data:{extensions:{regex_scripts:[{id:'other',findRegex:'text'}]}}}]
  s.ctx.extensionSettings.character_allowed_regex=['other.png']
  const status=()=>Object.fromEntries(environment(s,s.catalog).rows).当前预设
  assert.match(status(),/正则 0 项/)
  s.snapshot.bound=true
  assert.match(status(),/正则 1 项/)
  s.ctx.extensionSettings.disabledExtensions=['regex']
  assert.match(status(),/正则 0 项/)
})

test('切换选版只核对目标发行，缺失或校验失败不以默认版代替',()=>{
  const s=sample(),base=s.releases.describe()
  s.releases.describe=id=>{
    if(id==='new'||id==null)return base
    if(id==='other')return {...base,releaseId:id,engineVersion:'1.9'}
    throw Error('未安装')
  }
  const check=(id,verified=true)=>environment({...s,selectedRelease:id,verified},s.catalog)
  const state=r=>Object.fromEntries(r.rows.map(([key,,status])=>[key,status]))
  const first=check('new'),other=check('other')
  assert.equal(state(first).预设兼容,'fail')
  assert.equal(state(first).插件冲突,'fail')
  assert.equal(state(other).预设兼容,'unknown')
  assert.equal(state(other).插件冲突,'unknown')
  assert.equal(state(other).新局版本,'ok')
  assert.equal(state(check('new',false)).新局版本,'fail')
  assert.equal(state(check('missing')).新局版本,'fail')
  assert.equal(other.warnings.length,0)
  assert.match(Object.fromEntries(other.rows).新局版本,/内核 1.9/)
})

test('导入复核绑定实际路由、预设启用顺序和适用插件，不输出配置明文',()=>{
  const s=sample(),{ctx,profile}=s,settings=ctx.chatCompletionSettings
  const m=ctx.extensionSettings.connectionManager
  m.profiles.push({...profile,id:'p2'})
  Object.assign(settings,{chat_completion_source:'custom',custom_model:'m',custom_url:'https://one.invalid'})
  const read=()=>entryReview(s,s.catalog)
  const change=fn=>{
    const before=read()
    fn()
    const after=read()
    assert.notEqual(after.revision,before.revision)
    assert.equal(read().revision,after.revision)
    assert.doesNotMatch(JSON.stringify(after),/private|https?:|hidden\.invalid/)
  }
  change(()=>ctx.extensionSettings.cultivationRemakePlanD.profileId='p2')
  change(()=>m.profiles[2]['api-url']='https://two.invalid')
  change(()=>m.profiles[2]['secret-id']='private-ref-2')
  change(()=>settings.custom_url='https://other.invalid')
  change(()=>m.selectedProfile='p2')
  settings.prompts.push({...settings.prompts[0],identifier:'b'})
  const order=settings.prompt_order[0].order
  order.push({identifier:'b',enabled:false})
  change(()=>{order[0].enabled=false;order[1].enabled=true})
  change(()=>order.reverse())
  change(()=>{ctx.remakeCompatibility.plugins[0].features.x=false})
  const after=read()
  m.profiles[0].model='未选插头'
  ctx.remakeCompatibility.plugins.push({id:'not-in-catalog',enabled:true})
  assert.deepEqual(read(),after)
})

test('导入复核包含占位、序位和可读正文，管理器不可用时不伪造预设识别结果',()=>{
  for(const mode of ['normal','absent','throws']){
    const s=sample(),{ctx}=s,o=ctx.chatCompletionSettings
    if(mode==='absent')delete ctx.getPresetManager
    if(mode==='throws')ctx.getPresetManager=()=>{throw Error('不可用')}
    const order=o.prompt_order[0].order
    o.prompts.push({identifier:'chatHistory',marker:true},{identifier:'b',content:'private-b'})
    order.push({identifier:'chatHistory',enabled:true},{identifier:'b',enabled:false})
    const read=()=>entryReview(s,s.catalog)
    const change=fn=>{
      const before=read()
      fn()
      const after=read()
      assert.notEqual(after.revision,before.revision,mode)
      assert.deepEqual(read(),after)
      assert.doesNotMatch(JSON.stringify(after),/private|hidden\.invalid/)
      if(mode!=='normal')assert.equal(after.report.rows.find(([k])=>k==='当前预设')[2],'unknown')
    }
    change(()=>order[1].enabled=false)
    change(()=>order[1].enabled=true)
    change(()=>order.unshift(order.splice(1,1)[0]))
    change(()=>{order[1].enabled=false;order[2].enabled=true})
    change(()=>o.prompts[2].content='private-replacement')
    change(()=>o.prompts[2].role='system')
    change(()=>o.prompts[2].injection_order=2)
    const before=read()
    o.prompts.reverse()
    o.prompt_order.push({character_id:453,order:[{identifier:'x',enabled:true}]})
    o.prompts.push({identifier:'x',content:'private-other'})
    assert.deepEqual(read(),before)
    ctx.characterId=453
    change(()=>o.prompt_order.at(-1).order[0].enabled=false)
    if(mode!=='normal'){
      delete o.prompt_order
      change(()=>o.prompts.at(-1).content='private-without-order')
    }
  }
})

test('精简列表的同名角色只提示先核对，不宣称已核准发行',()=>{
  const s=sample(),hash='a'.repeat(64)
  const m={...s.releases.describe(),entryRevision,manifestHash:hash,releaseId:'official/'+hash}
  s.releases.describe=()=>m
  const card=versionedEntry(m)
  s.ctx.characters=[{name:card.name,shallow:true,data:card}]
  const warnings=environment({...s,selectedRelease:m.releaseId,verified:true}).warnings.join(' ')
  assert.match(warnings,/同名角色.*先打开原卡/)
  assert.doesNotMatch(warnings,/已存在所选版本/)
})

test('原生交卡只补读新增头像，旧卡、错误回包、异常和挂起不得冒充回执',async t=>{
  const hash='b'.repeat(64),expected='official/'+hash
  const m={entryRevision,manifestHash:hash,releaseId:expected}
  const releases={describe:()=>m,load:async()=>{}}
  const name=versionedEntry(m).name,key='cultivation_remake_import_id'
  const png=readFileSync(new URL('./art/雪谷三式/画稿/玉阙.png',import.meta.url))
  t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:async()=>png}))
  const full=avatar=>({name,avatar,data:{extensions:{cultivation_remake_bound:true,
    cultivation_remake_opening:true,cultivation_remake_release:expected}}})
  const old=full('old.png'),original=structuredClone(old)
  let ctx,reads,delivered,clock=0,onPoll
  const input={type:'file',files:[],matches:()=>false,dispatchEvent(){
    delivered++
    input.files=[]
    ctx.characters.push({name:'其他',avatar:'other.png',shallow:true},
      {name,avatar:'new.png',shallow:true})
  }}
  const previous={document:globalThis.document,DataTransfer:globalThis.DataTransfer}
  t.after(()=>{for(const [key,value] of Object.entries(previous)){
    if(value===undefined)delete globalThis[key]
    else globalThis[key]=value
  }})
  globalThis.document={getElementById:()=>input}
  globalThis.DataTransfer=class{files=[];items={add:file=>this.files.push(file)}}
  t.mock.method(Date,'now',()=>clock)
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{clock+=ms;onPoll?.();queueMicrotask(fn)})
  const ids=new Set()
  const batch=['duplicate','different','manual','delayedWrite','temporaryGap','resolveOnly','hungSecond','failedSecond',
    'refreshDifferent','refreshDuplicate']
  for(const mode of ['ok','index','wrong','unbound','noOpening','throws','hang','returnedOnly','missing','removed',
    'noReceipt','stale','rename','renamedData','twoMatches',...batch]){
    reads=[];delivered=0
    onPoll=null
    ctx={characters:[old],characterId:0}
    const file=await prepareEntry(releases,expected)
    const bytes=Buffer.from(await file.arrayBuffer())
    const start=bytes.indexOf('tEXtchara\0')
    assert(start>0)
    const encoded=bytes.toString('latin1',start+10,start+4+bytes.readUInt32BE(start-4))
    const {data}=JSON.parse(Buffer.from(encoded,'base64').toString('utf8'))
    assert.match(data.extensions[key],/^[0-9a-f]{32}$/)
    assert(!ids.has(data.extensions[key]))
    ids.add(data.extensions[key])
    assert.equal(versionedEntry(m).extensions[key],undefined)
    const load=async avatar=>{
      reads.push(avatar)
      const card={name,avatar,data}
      if(mode.startsWith('refresh')){
        if(avatar==='new.png'&&reads.length===1){
          const other=structuredClone(card)
          other.data.extensions[key]='other'
          ctx.characters[2]=other
          let polls=0
          onPoll=()=>{
            if(++polls!==6)return
            // TT 再导入一张卡会重建精简列表。第一次的完整详情不能代替第二次回读。
            ctx.characters=[old,{name,avatar:'other-new.png',shallow:true},{name,avatar,shallow:true}]
          }
          return
        }
        if(avatar==='new.png'&&mode==='refreshDifferent'){
          card.data=structuredClone(data)
          card.data.extensions[key]='other'
        }
      }else if(batch.includes(mode)){
        if(avatar==='new.png')ctx.characters.push({name,avatar:'other-new.png',shallow:true})
        else{
          if(mode==='failedSecond')throw Error('读取失败')
          if(mode==='hungSecond')return new Promise(()=>{})
          if(mode==='resolveOnly')return card
          // 详情返回、角色库更新与排序可能分别发生。先临时移走、先写临时值均不得提前确认。
          const other=structuredClone(card)
          other.data.extensions[key]='other'
          if(mode==='temporaryGap')ctx.characters.pop()
          if(mode==='delayedWrite')ctx.characters[3]=other
          let polls=0
          const gate=Promise.withResolvers()
          onPoll=()=>{
            if(++polls!==6)return
            const final=mode==='different'?other:mode==='manual'?full(avatar):card
            ctx.characters.splice(3,1,final)
            ctx.characters=[old,...ctx.characters.slice(1).reverse()]
            gate.resolve()
          }
          if(mode==='temporaryGap')return
          return gate.promise
        }
      }
      if(mode==='throws')throw Error('不可用')
      if(mode==='hang')return new Promise(()=>{})
      if(mode==='returnedOnly')return card
      if(mode==='removed'){ctx.characters.pop();return}
      if(mode==='wrong')card.data.extensions.cultivation_remake_release='other'
      if(mode==='noReceipt')delete data.extensions[key]
      if(mode==='stale')data.extensions[key]=[...ids][0]
      if(mode==='rename')card.name='改名'
      if(mode==='renamedData')data.name='改名'
      if(mode==='twoMatches')ctx.characters.push({...card,avatar:'duplicate.png'})
      if(mode==='unbound')card.data.extensions.cultivation_remake_bound=false
      if(mode==='noOpening')delete card.data.extensions.cultivation_remake_opening
      ctx.characters[ctx.characters.findIndex(c=>c.avatar===avatar)]=card
    }
    if(mode==='index')ctx.unshallowCharacter=i=>load(ctx.characters[i].avatar)
    else if(mode!=='missing')ctx.getOneCharacter=load
    await assert.rejects(deliverEntry(()=>ctx,new File(['qa'],name+'.png'),expected),/重新生成/)
    await assert.rejects(deliverEntry(()=>ctx,file,'other'),/重新生成/)
    const startTime=clock
    const ok=await deliverEntry(()=>ctx,file,expected)
    assert.equal(ok,['ok','index','different','manual','refreshDifferent'].includes(mode),mode)
    if(batch.includes(mode)){
      const timeout=['hungSecond','failedSecond','resolveOnly'].includes(mode)
      assert.ok(clock-startTime>=(timeout?10000:900)&&clock-startTime<10150,mode)
      if(!timeout)assert.ok(clock-startTime<2000,mode)
    }
    await assert.rejects(deliverEntry(()=>ctx,file,expected),/重新生成/)
    assert.equal(importIssue(),undefined)
    const expectedReads=mode==='missing'?[]:['new.png']
    if(batch.includes(mode))expectedReads.push('other-new.png')
    if(mode.startsWith('refresh'))expectedReads.push('new.png')
    assert.deepEqual(reads,expectedReads)
    assert.equal(delivered,1)
    assert.equal(ctx.characterId,0)
    assert.deepEqual(ctx.characters[0],original)
  }
})
