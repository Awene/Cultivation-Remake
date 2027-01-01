// Load six source modules in memory over a read-only regular package, never patch the release.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
globalThis.fetch=()=>assert.fail('offline only')
const root=pathToFileURL(resolve(process.env.REMAKE_B_PACK,'cultivation-remake/src')+'/').href
const source=new URL('../cultivation-remake/src/',import.meta.url)
const changed=['turn-facts.mjs','status-claims.mjs','slice-session.mjs','action-intent.mjs','gu-receipts.mjs','relic-actions.mjs']
const used=new Set()
registerHooks({
  resolve(spec,ctx,next){
    if(spec==='./status-claims.mjs'&&ctx.parentURL===root+'turn-facts.mjs')return {url:root+'status-claims.mjs',shortCircuit:true}
    return next(spec,ctx)
  },
  load(url,ctx,next){
    const name=url.slice(root.length)
    if(!url.startsWith(root)||!changed.includes(name))return next(url,ctx)
    used.add(name)
    return {source:readFileSync(new URL(name,source),'utf8'),format:'module',shortCircuit:true}
  }
})
export const check=()=>assert.deepEqual(used,new Set(changed))
