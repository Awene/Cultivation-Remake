// 只读验证包内全部字节。无需上轮目录，亦不生成或覆盖冻结清单。
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
const root=resolve(process.argv[2])
const pinned=JSON.parse(readFileSync(new URL('./packages.json',import.meta.url)))
assert.deepEqual(JSON.parse(readFileSync(join(root,'packages.json'))),pinned)
const hash=x=>createHash('sha256').update(x).digest('hex')
for(const [key,proof] of Object.entries(pinned.packages)){
  const dir=join(root,'packs',key)
  const walk=p=>readdirSync(join(dir,p),{withFileTypes:true}).flatMap(d=>{
    assert.ok(d.isFile()||d.isDirectory())
    return d.isDirectory()?walk(p+d.name+'/'):[p+d.name]
  })
  const files=walk('').sort()
  assert.equal(files.length,proof.files)
  const list=files.map(p=>hash(readFileSync(join(dir,p)))+'  '+p+'\n').join('')
  assert.equal(hash(list),proof.sha256)
  assert.equal(hash(readFileSync(join(root,key+'.sha256'))),proof.sha256)
  console.log(key,files.length,proof.sha256)
}
