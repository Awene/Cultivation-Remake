// node extension/check-baseline.mjs <全新库外目录>。不修改工作树，不安装或连接酒馆。
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,readFileSync,readdirSync,writeFileSync,mkdirSync,statSync} from 'node:fs'
import {resolve,relative,join,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const arg=process.argv[2]
if(!arg) throw Error('请指定库外尚不存在的新目录。')
const out=resolve(arg)
if((out+sep).toLowerCase().startsWith(root.toLowerCase()))throw Error('请使用库外目录。')
mkdirSync(out)
const stage=join(out,'build'), pack=join(out,'tt')
const ext='extension/cultivation-remake'
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:8e6})
const run=(cwd,script,...args)=>execFileSync(process.execPath,[script,...args],{cwd,stdio:'inherit'})
const read=f=>readFileSync(f,'utf8')
const json=f=>JSON.parse(read(f))
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const files=dir=>readdirSync(dir,{recursive:true}).filter(f=>statSync(join(dir,f)).isFile()).sort()

// 在独立目录重建两套 lib 和 data。正式打包仍由原入口读取美术与地志，再逐份核对。
for(const path of ['extension/build.mjs','extension/build-npcs.mjs','prototype','lore/fanjie','lore/characters',
  'map/编图/凡界图谱.json','data/presets/characters']) {
  cpSync(join(root,path),join(stage,path),{recursive:true,filter:f=>statSync(f).isDirectory() || /\.(mjs|json|yaml)$/.test(f)})
}
const generated=join(stage,ext)
function compare(dir) {
  for(const part of ['lib','data']) {
    const path=join(generated,part), target=join(dir,part)
    assert.deepEqual(files(path),files(target).filter(f=>part!=='data' || f!=='art-manifest.json'))
    for(const f of files(path)) {
      assert.ok(read(join(path,f)).replaceAll('\r','')===read(join(target,f)).replaceAll('\r',''),join(target,f)+' 与源码重建结果不一致')
    }
  }
  return json(join(generated,'data/lore_domains.json')).length
}
run(root,'extension/build.mjs','--check')
run(root,'extension/build-prose.mjs','--check')
run(stage,'extension/build.mjs')
const devDomains=compare(join(root,ext))
run(stage,'extension/build.mjs','--all-domains')
run(root,'extension/pack-tt.mjs',pack,...process.argv.includes('--split-art')?['--split-art']:[])
const domains=compare(join(pack,'cultivation-remake'))
const npc=json(join(generated,'data/characters.json')).length
const resources=files(pack).map(path=>{
  const file=join(pack,path)
  return {path:relative(pack,file).split(sep).join('/'),bytes:statSync(file).size,sha256:hash(file)}
})
const bytes=items=>items.reduce((sum,x)=>sum+x.bytes,0)
const total=bytes(resources)
const art=bytes(resources.filter(x=>x.path.startsWith('cultivation-remake/') && /\.(png|webp)$/i.test(x.path)))
const summary={devDomains,domains,npc,modules:files(join(generated,'lib')).length,files:resources.length,total,art}
const baseline={head:git('rev-parse','HEAD').trim(),node:process.version,platform:process.platform,arch:process.arch,
  changes:git('-c','core.quotePath=false','status','--porcelain','--untracked-files=all').trimEnd().split(/\r?\n/).filter(Boolean),
  ...summary,resources}
writeFileSync(join(out,'baseline.json'),JSON.stringify(baseline,null,2)+'\n',{flag:'wx'})
console.log(summary)
