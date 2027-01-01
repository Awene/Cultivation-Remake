import {resolve,join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const lab=resolve(process.argv[2])
const dir=join(lab,'story/extension/qa-story-r8')
const src=readFileSync(new URL('../qa-story-r8/replay.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n')
const begin=src.indexOf('const original=read('),start=src.indexOf('async function probe('),end=src.indexOf('for(const [name,f] of Object.entries(restored))')
assert.ok(begin>0&&start>begin&&end>start)
// 只复用原始回包解码、固定宿主和逐项权限断言，不改 R8 历史脚本。
// R9 正当拒绝之后不把旧写作答复当成规划补报，原样终止该段并保留上个工具的拒因。
const decode=src.slice(0,begin).replace('const rec=queue[responses.length]',`const rec=queue[responses.length]
    const last=q.body.messages.findLast(m=>m.role==='tool')?.content
    if(last?.includes('"accepted":false')){
      const {error,errors}=JSON.parse(last)
      stop.rejections.push(error??errors?.map(x=>x.reason))
    }
    if(!rec||((rec.stage==='write')!==(q.provider==='gemini'))){
      stop.boundary=rec?'changed stage':'exhausted'
      throw Error('原回包已无相应步骤')
    }`)
const code=decode+src.slice(start,end)+readFileSync(new URL('./trajectory.mjs',import.meta.url),'utf8')
const dst=join(dir,'r9-trajectory.mjs')
writeFileSync(dst,code)
process.argv.length=2
await import(pathToFileURL(dst))
