// node extension/qa-rc-save-r3/stage.mjs <R2 prepare dir> <rebuilt packs> <new sandbox>
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {readFileSync,existsSync,cpSync,readdirSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const [base,built,out]=process.argv.slice(2).map(x=>resolve(x))
assert.ok(!existsSync(out))
mkdirSync(out)
for(const name of ['audit','original','r0-seeds','tt-original'])
  cpSync(join(base,name),join(out,name),{recursive:true,errorOnExist:true,force:false})
const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n')
const changed=['src/backup-graph.mjs','src/backup-ui.mjs','src/backup.mjs','src/host-tt.mjs',
  'src/restore-point.mjs','src/ui.mjs','ui/control/index.mjs']
for(const pack of ['tt','regular','full']){
  const tree=join('packs',pack,'cultivation-remake')
  const input=join(base,tree),root=join(built,pack,'cultivation-remake')
  const hash=createHash('sha256'),paths=readdirSync(input,{recursive:true}).filter(p=>/\.(m?js|json|css|html)$/.test(p)).sort()
  const diff=[]
  for(const file of paths){
    const name=file.replaceAll('\\','/'),path=join(root,file),src=read(path)
    hash.update(name).update(src)
    if(read(join(input,file))!==src){
      diff.push(name)
      assert.equal(src,read(join('extension/cultivation-remake',file)),name)
    }
    cpSync(path,join(out,tree,file),{errorOnExist:true,force:false})
  }
  assert.deepEqual(diff.sort(),changed.slice().sort())
  assert.equal(paths.length,347)
  console.log(JSON.stringify({pack,count:paths.length,changed:diff,sha256:hash.digest('hex')}))
}
