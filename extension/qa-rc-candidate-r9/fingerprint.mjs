// 同一雪谷测试输入。常驻文本取原始 UTF-8，结构化数据取 JSON.stringify，预设取 Git 原始字节。
import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [lab,prev]=process.argv.slice(2).map(x=>resolve(x))
const proof=JSON.parse(readFileSync(join(lab,'packages.json')))
const hash=value=>createHash('sha256').update(value).digest('hex')
const input='我看向山谷。'
async function collect(root,commit){
 const load=k=>import(pathToFileURL(join(root,'src',k+'.mjs')))
 const {createPlanDTurnSession,createValleyState,PLAN_D_PLANNER_PROMPT:plan,PLAN_D_SETTLEMENT_PROMPT:settle}=await load('slice-session')
 const {worldRules,settlementRules,factCues}=await load('world-rules')
 const {dataFiles}=await load('release-context')
 const data=Object.fromEntries(Object.entries(dataFiles).map(([k,v])=>[k,JSON.parse(readFileSync(join(root,'data',v+'.json')))]))
 const s=createPlanDTurnSession(data,{previousStat:createValleyState(data),playerInput:input})
 const digest=x=>{const v=typeof x==='string'?x:JSON.stringify(x);return {length:v.length,sha256:hash(v)}}
 const fields={plan,settle,worldRules,settlementRules,factCues:JSON.stringify(factCues),selection:s.buildSelectionContext(),
   planning:s.buildPlanningUserMessage(),tools:JSON.stringify(s.plannerTools)}
 const meow=execFileSync('git',['show',commit+':reference/Normal/Meowssiah-2.1.9-3.json'])
 return {input,meow:hash(meow),...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,digest(v)])),combined:hash(JSON.stringify(fields))}
}
const result=await collect(join(prev,'packs/regular/cultivation-remake'),proof.base)
for(const name of ['tt','regular','full'])assert.deepEqual(await collect(join(lab,'packs',name,'cultivation-remake'),proof.runtime),result)
const raw=readFileSync(join(lab,'packs/regular/cultivation-remake/src/slice-session.mjs'),'utf8')
assert.equal((raw.match(/input:\s*turnInput,\s*archive:\s*mem\.archive/g)??[]).length,2)
console.log(JSON.stringify(result))
writeFileSync(join(lab,'prompt.json'),JSON.stringify(result,null,2)+'\n')
