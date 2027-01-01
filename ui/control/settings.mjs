import {presetStatus} from './presets.mjs'
import {connections,onboarding} from './onboarding.mjs'
import {add,button,field,fold,note} from './dom.mjs'

import {getCharacterKey,isBoundSingleChat} from '../../src/host-tt.mjs'

function toggle(env,parent,id,title,hint,checked,save){
  const line=add(parent,'div',null,'pref-line')
  const desc=add(line,'label')
  desc.htmlFor='pref-'+id
  add(desc,'strong',title)
  const help=add(desc,'small',hint,'pref-note')
  help.id='pref-note-'+id
  const box=field(line,'',checked(),'checkbox')
  box.id=desc.htmlFor
  box.name=id
  box.autocomplete='off'
  box.setAttribute('aria-label',title)
  box.setAttribute('aria-describedby',help.id)
  box.disabled=env.controller.isRunning()
  box.onchange=async()=>{
    try{
      env.guard()
      if(env.controller.isRunning())throw Error('请等当前回合结束后再操作。')
      save(box.checked)
      env.refresh()
      if(id==='bind_char')await env.go('game')
    }catch(error){box.checked=checked();env.notice(error.message,true)}
  }
}
export function setup(env){onboarding(env)}
export function game(env){
  const {root,cfg,preferences,controller}=env
  root.classList.add('pref-page')
  const scale=field(root,'面板字号',cfg.controlScale??100,'range')
  Object.assign(scale,{name:'controlScale',min:85,max:125,step:5,value:cfg.controlScale??100})
  const out=add(root,'output',scale.value+'%')
  scale.oninput=()=>{out.textContent=scale.value+'%';preferences({controlScale:Number(scale.value)})}
  const motion=field(root,'界面动效',cfg.controlMotion!==false,'checkbox')
  motion.name='controlMotion'
  motion.onchange=()=>preferences({controlMotion:motion.checked})
  button(root,'环境检测与角色卡导入',()=>env.go('home',true))
  add(root,'h2','所有绑定卡共用')
  toggle(env,root,'auto_chapters','自动章节总结与封卷','回合保存后按需整理记忆，可能额外调用一次 Agent 模型。',
    ()=>cfg.autoChapters!==false,value=>{
      preferences({autoChapters:value})
      if(!value)controller.cancelChapters()
    })
  toggle(env,root,'allow_nsfw','发送私密档案','仅在亲密场景向正文模型发送本轮指定成年虚构角色的私密档案。关闭后保留已有存档和聊天记录。',
    ()=>cfg.allowNsfw===true,value=>preferences({allowNsfw:value}))
  const advanced=fold(root,'高级设置')
  note(advanced,'官方入口卡会自动绑定。已有存档沿用原版本。')
  const key=getCharacterKey(env.ctx)
  if(!key)return note(advanced,'打开单人角色卡后可手动调整绑定。')
  toggle(env,advanced,'bind_char','手动绑定当前单人卡','仅影响这张卡。绑定后可在聊天输入框上方使用「本格行动」。',
    ()=>isBoundSingleChat(env.getCtx()),value=>{
      if(getCharacterKey(env.getCtx())!==key)throw Error('角色卡已变化，请刷新。')
      preferences({boundCharacters:{...cfg.boundCharacters,[key]:value}})
      if(!value){controller.cancel();controller.cancelChapters()}
      controller.syncOwner?.()
    })
}
export function models(env){
  connections(env,env.root,()=>env.go('models'))
  presetStatus(env)
}
