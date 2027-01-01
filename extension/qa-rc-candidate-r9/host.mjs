// 只允许明确交接的真实酒馆时段。沿用 R7 同一套进程、路径、端口、清单和关闭检查。
import assert from 'node:assert/strict'
import {readFileSync,realpathSync,writeFileSync,mkdtempSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
const base=realpathSync(process.argv[2])
assert.equal(process.env.REMAKE_ART_TT_EXCLUSIVE,'1')
assert.ok(base.startsWith('F:\\Cultivation-Remake-ReleaseQA\\candidate-r9-'))
const file=name=>new URL(name,import.meta.url)
const read=name=>readFileSync(file(name),'utf8').replaceAll('\r\n','\n')
const dir=mkdtempSync(join(base,'host-runner-'))
const src=read('../qa-rc-candidate-r5/tt-live.mjs')
const begin=src.indexOf('const life=mode'),end=src.indexOf('async function run(pass)')
assert.ok(begin>0&&end>begin)
const ui=read('../qa-rc-candidate-r7/browser.mjs')
const browser=ui.slice(0,ui.indexOf('    const request=item=>')).replace("const file=item=>'D7-'+mode+'-'+item.name","const file=item=>'C9-'+item.name")
assert.ok(browser.includes('async function turn(item)')&&browser.includes('C9-'))
const body=src.slice(0,begin).replace("import {exercise as realTurn} from '../qa-rc-candidate-r4/tt-webview.mjs'",'')
  .replace("'life','joint'","'life','joint','relic'").replace('candidate-r5-','candidate-r9-')
  .replace("'r5-'","'r9-host-'").replace("join(base,'packs/tt')","join(base,'packs/regular')")
  .replaceAll('packages.tt','packages.regular').replace('tt.sha256','regular.sha256')+
  browser+read('webview.inc')+'\n'+read('disk.mjs')+'\n'+src.slice(end)
    .replace('resources.length,849','resources.length,pinned.packages.regular.files-1')
    .replace("display_name:'D R4'","display_name:'R9 QA'")

assert.ok(body.includes('await run(1)')&&body.includes('await run(2)'))
copyFileSync(join(base,'packages.json'),join(dir,'packages.json'))
writeFileSync(join(dir,'runner.mjs'),body,{flag:'wx'})
process.argv[3]='relic'
await import(pathToFileURL(join(dir,'runner.mjs')))
