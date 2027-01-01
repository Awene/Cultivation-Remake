import {readFileSync as read,realpathSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import assert from 'node:assert/strict'
import {chromium} from '../../Cultivation-Remake-qa-host-ui-r4/map/node_modules/playwright-core/index.mjs'
export const dir=dirname(fileURLToPath(import.meta.url))
export const {root,user,pid}=JSON.parse(read(join(dir,'active.json'),'utf8'))
assert.equal(dirname(realpathSync(root)),dir)
assert(existsSync(join(root,'.qa-c'))&&existsSync(join(root,'portable.flag')))
assert.equal(dirname(realpathSync(user)),root)
const [port,endpoint]=read(join(user,'EBWebView/DevToolsActivePort'),'utf8').split(/\r?\n/)
assert(/^\d+$/.test(port)&&endpoint.startsWith('/devtools/browser/'))
const browser=await chromium.connectOverCDP('ws://127.0.0.1:'+port+endpoint,{timeout:3500})
const pages=browser.contexts().flatMap(c=>c.pages()).filter(p=>p.url().startsWith('http://tauri.localhost/'))
assert.equal(pages.length,1)
export const p=pages[0]
p.setDefaultTimeout(4500)
export const screen=await p.context().newCDPSession(p)
export const pause=ms=>p.waitForTimeout(ms)
export const run=async f=>{try{await f()}finally{await screen.detach();process.exit(process.exitCode||0)}}
export const execute=async f=>run(async()=>{try{await f()}catch(e){console.error(e.message,e.stack?.split('\n').slice(1,4));process.exitCode=1}})
