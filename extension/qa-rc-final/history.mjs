// Node 24。只从 Git 读取获准的十个历史冻结版本，隔离模块缓存，不检出旧树或拷贝图包。
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
globalThis.fetch=()=>assert.fail('offline')
const refs=[
 'ff706098452cc3700a3cc3aa207c2514f1eff79b','a2d2400b635367ff4fcf6559820f0f0f9539303b',
 '19a2a4c701fbdb14a8581c438c434b931315b7e9','cff849ee0a07b5fcc378079c97bd78b164040916',
 '1e4dd6f7ca3097c94f3a6ea89598dbbea89e96c5','b66e644f9f4e8a1e1ce941f6a6a55c634ca5927e',
 '8bc2794958c1a7983da0ee02f8e5213830a42bca','9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf',
 '57e2a492a9c48cb357071d92f21b511bccbadefa','dbba3636ec065d26de067aee614988d41c5c96f1'
]
const git=(args,input)=>execFileSync('git',args,{input,maxBuffer:32*1024*1024})
const hash=x=>createHash('sha256').update(x).digest('hex')
const baseline=JSON.parse(readFileSync('extension/qa-rc-candidate-r9/verification.json')).prompt
const prefix='extension/cultivation-remake/', blobs=new Map(),report=[]
for(const [index,ref] of refs.entries()){
 const files=new Map(), root='rcgit://'+ref+'/'
 const tree=git(['ls-tree','-rz',ref,'--',prefix+'src',prefix+'lib',prefix+'data',prefix+'ui']).toString()
 for(const line of tree.split('\0').filter(Boolean)){
  const [meta,name]=line.split('\t')
  if(name.endsWith('.mjs')||name.endsWith('.js')||name.endsWith('.json'))files.set(root+name.slice(prefix.length),meta.split(' ')[2])
 }
 const ids=[...new Set(files.values())].filter(id=>!blobs.has(id))
 if(ids.length){
  const raw=git(['cat-file','--batch'],ids.join('\n')+'\n')
  let at=0
  for(const id of ids){
   const stop=raw.indexOf(10,at)
   const [sha,kind,n]=raw.toString('utf8',at,stop).split(' ')
   assert.equal(sha,id);assert.equal(kind,'blob')
   blobs.set(id,raw.toString('utf8',stop+1,stop+1+Number(n)));at=stop+2+Number(n)
  }
  assert.equal(at,raw.length)
 }
 const read=url=>{const v=blobs.get(files.get(decodeURI(url)));assert.ok(v,url);return v}
 const h=registerHooks({
  resolve(s,c,next){
   if(s.startsWith('node:'))return next(s,c)
   const url=new URL(s,c.parentURL).href
   assert.ok(url.startsWith(root),url)
   return {url,shortCircuit:true}
  },
  load(url,c,next){return url.startsWith('node:')?next(url,c):{format:'module',source:read(url),shortCircuit:true}}
 })
 try{
  const load=k=>import(root+'src/'+k+'.mjs')
  const {createPlanDTurnSession,createValleyState,PLAN_D_PLANNER_PROMPT:plan,PLAN_D_SETTLEMENT_PROMPT:settle}=await load('slice-session')
  const {worldRules,settlementRules,factCues}=await load('world-rules')
  const {dataFiles}=await load('release-context')
  const data=Object.fromEntries(Object.entries(dataFiles).map(([k,v])=>[k,JSON.parse(read(root+'data/'+v+'.json'))]))
  const input='我看向山谷。',s=createPlanDTurnSession(data,{previousStat:createValleyState(data),playerInput:input})
  const fields={plan,settle,worldRules,settlementRules,factCues:JSON.stringify(factCues),selection:s.buildSelectionContext(),
   planning:s.buildPlanningUserMessage(),tools:JSON.stringify(s.plannerTools)}
  const digest=x=>{const v=typeof x==='string'?x:JSON.stringify(x);return {length:v.length,sha256:hash(v)}}
  const meow=hash(git(['show',ref+':reference/Normal/Meowssiah-2.1.9-3.json']))
  const combined=hash(JSON.stringify(fields))
  assert.deepEqual({input,meow,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,digest(v)])),combined},baseline,'R'+index)
  report.push({index,ref,combined,meow})
 }finally{h.deregister()}
}
console.log(JSON.stringify(report))
