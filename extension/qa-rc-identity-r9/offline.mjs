import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'

// 只读历史 QA 证据。历史观察器使用与本轮相同的 qa-live/run.mjs 和产品模块。
globalThis.fetch=()=>assert.fail('离线回放禁止外发')
const show=ref=>execFileSync('git',['show',ref],{encoding:'utf8'})
// 基线运行时从冻结提交只读加载本次涉及的运行模块，不切换或覆盖工作树。
const baseline=process.argv.includes('--expect-baseline')
const beforePresence=process.argv.includes('--before-presence')
if(beforePresence)registerHooks({load(url,ctx,next){
  const path='extension/cultivation-remake/lib/npc/absence.mjs'
  if(url.endsWith('/'+path))return {format:'module',shortCircuit:true,source:show('a273cefa5c69609f994460c7fd8bf42438e2bc37:'+path)}
  return next(url,ctx)
}})
if(baseline)registerHooks({load(url,ctx,next){
  const path=decodeURI(url).match(/extension\/cultivation-remake\/(?:src\/(?:identity|slice-session)|lib\/npc\/(?:evidence|turn|absence))\.mjs$/)?.[0]
  if(path)return {format:'module',shortCircuit:true,source:show('110f79837c27ef2a5c34a2ff7126f8f0075c5d28:'+path)}
  return next(url,ctx)
}})
const observer=new URL('./observed-host.mjs',import.meta.url).href
const source=show('45cefd6af019452a65d02a52e9d583244127f05f:extension/qa-story-r3/host.mjs')
// 与 A 组 prepare.mjs 一致，仅观察器跳过无法解析的工具参数，产品仍然收到并拒绝坏参数。
const hook=registerHooks({
  resolve(specifier,ctx,next){return specifier===observer?{url:observer,shortCircuit:true}:next(specifier,ctx)},
  load(url,ctx,next){
    if(url===observer)return {format:'module',source:source.replace('const a=JSON.parse(c.function.arguments)','let a;try{a=JSON.parse(c.function.arguments)}catch{continue}'),shortCircuit:true}
    const m=next(url,ctx)
    // 保留原核验理由，便于区分姓名证据不足和无关中断。
    if(!url.endsWith('/qa-live/diagnostics.mjs'))return m
    const needle='row.localConflict=classify('
    return {...m,source:Buffer.from(m.source).toString().replace(needle,'row.localReason=result.settleOutcome.error,'+needle)}
  }
})
const H=await import(observer).finally(()=>hook.deregister())
const X=await import('../qa-live/fixtures.mjs')
// Only used to match the observed request. Both providers are intercepted in memory.
const models={deepseek:'deepseek-flash',gemini:'google/gemini-4-hydrogen'}
export {H,X,baseline,show,models,beforePresence}
