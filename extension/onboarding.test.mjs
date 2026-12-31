import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {environment,planningStatus,storyStatus} from './cultivation-remake/src/onboarding.mjs'
import {readPreset,targetHash,approved} from './cultivation-remake/src/compatibility.mjs'
import {shellVersion} from './cultivation-remake/src/release-context.mjs'

function sample(){
  const profile={id:'p',name:'测试',api:'custom',mode:'cc',model:'ds','api-url':'https://hidden.invalid','secret-id':'private-ref'}
  const ctx={mainApi:'openai',characters:[],
    getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>'示例'}),
    chatCompletionSettings:{chat_completion_source:'makersuite',google_model:'gm',
      prompts:[{identifier:'a',name:'同名项',content:'private-body'}],prompt_order:[{character_id:100000,order:[{identifier:'a',enabled:true}]}]},
    extensionSettings:{connectionManager:{profiles:[profile]},cultivationRemakePlanD:{profileId:'p'}},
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
  assert.match(r.warnings.join(' '),/规划与核验.*正文/)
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
  assert.match(check().warnings.join(' '),/预设必关项.*手动关闭.*已知插件冲突.*检查选项/)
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
  assert.equal(storyStatus(ctx).name,'makersuite · gm')
  delete profile['secret-id']
  assert.match(inspect().issue,/独立密钥/)
  profile.api='openrouter'
  assert.match(inspect().issue,/未经首版验证/)
  profile.api='deepseek'
  assert.equal(inspect().issue,undefined)
  ctx.extensionSettings.disabledExtensions=['connection-manager']
  assert.match(inspect().issue,/连接管理器/)
  ctx.extensionSettings.connectionManager.profiles.push({...profile})
  assert.match(inspect().issue,/唯一/)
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
