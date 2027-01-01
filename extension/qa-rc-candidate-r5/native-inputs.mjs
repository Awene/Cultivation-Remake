// node native-inputs.mjs <QA root> tt <R3 fixed inputs>
import {knownFixture} from '../qa-rc-core-r4/fixtures.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [,,dir,pack,prior]=process.argv
const qa=await import(pathToFileURL(resolve(dir,'audit/extension/qa-persistence-r1/fixtures.mjs')))
const expected=JSON.parse(readFileSync(new URL('./packages.json',import.meta.url)))
assert.equal(qa.f.manifest.releaseId,expected.release)
assert.equal(pack,'tt')
const dest=join(dir,'native-inputs'),hashes={}
mkdirSync(dest)
function emit(key,obj){
 const bytes=JSON.stringify(obj)
 writeFileSync(join(dest,key+'.json'),bytes,{flag:'wx'})
 hashes[key]=createHash('sha256').update(bytes).digest('hex')
}
const original={}
for(const [key,sha] of Object.entries({
 stream:'bf078b5cf223c369307c186474d9c4489f6d85feb410b5a870caa46a99acca46',
 intent:'c8576e0c29a471302a680a9f32fa368360ca13a032e9c62d90667e3a34c907ac',
 claims:'13da7e8dfb390d5cac8a349efcc5a2afe1078d70ec8820ca8b975fcd7b84d7e2'
})){
 const items=knownFixture(qa,join(prior,key+'.json'),sha)
 for(const it of items)qa.checkLineage(it.rows,it.rows.length)
 emit(key,items)
 original[key]=items
}
const rows=original.intent[0].rows
const modify=original.intent.find(i=>i.name==='modify')
const single='我付给韩映雪七枚灵石。改成九枚。最后决定只给韩映雪四枚灵石。'
const split='我先给韩映雪三枚灵石，又给韩映雪四枚灵石。'
const once='韩映雪收下四枚灵石。',twice='韩映雪先收下三枚灵石，又收下四枚灵石。'
const payments=[
 ['revised',single,[4],once],['split',split,[3,4],twice],
 ['duplicate',single,[4,4],twice],['stale',single,[9],once],
 ['split-repeat','我分两次给韩映雪灵石，每次三枚，共六枚。',[3,3],'韩映雪先收下三枚灵石，又收下三枚灵石。'],
 ['wrong-story',split,[3,4],'韩映雪收下三枚灵石，厉无常接过四枚灵石。']
].map(([name,order,amounts,text])=>({rows,name,order,amounts,text,story:text+amounts.map((_,i)=>'<panel id="'+(i+1)+'"/>').join('')}))
payments.push({...modify,name:'retry-target',targets:['韩映雪','厉无常']})
emit('pay',payments)
emit('index',hashes)
console.log(hashes)
