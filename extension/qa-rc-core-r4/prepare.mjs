// 仅在 D3 已准备好的隔离副本旁创建 core-r4 子目录。原始输入和断言全部只读。
import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {knownFixture} from './fixtures.mjs'

const root=resolve(process.argv[2])
const qa=await import(pathToFileURL(join(root,'audit/extension/qa-persistence-r1/fixtures.mjs')))
const scripts=join(root,'second/extension/qa-persistence-r2')
const target=join(root,'core-r4')
const hashes={
 intent:'bacb924f3fc6efc3d9df16f2b7e5e2bc29935090bdd41226dd0bbae0d7e62b46',
 claims:'755617f71b514f04c9b4053a84e20ca30a2b5dcdf065005fdd0e05e9cc758cd3',
 points:'18cd9785277f688bc5f2f2296be5b23cfa1d165df9f801cd6f1b93c6974c0988'
}
const data=knownFixture(qa,join(root,'tt-original/tt-history.json'),'51ecd94b88c292dc560928a0bb0e80477df790a86ea31f0c40df683468d3042b')
const sets=Object.entries(hashes).map(([name,hash])=>[name,knownFixture(qa,join(root,'pinned',name+'.json'),hash)])
mkdirSync(target)
mkdirSync(join(target,'tt-original'))
const write=(path,text)=>writeFileSync(join(target,path),text,{flag:'wx'})
write('tt-original/tt-history.json',JSON.stringify(data))
// 只切换旧测试读取合成数据的根目录，包和控制器仍由原 load.mjs 按运行参数选择。
copyFileSync(join(scripts,'original.mjs'),join(target,'original.mjs'))
write('load.mjs',"import qa from '../second/extension/qa-persistence-r2/load.mjs'\nexport default {...qa,dir:import.meta.dirname}\n")
for(const [name,rows] of sets){
 copyFileSync(join(root,'pinned',name+'.mjs'),join(target,name+'.mjs'))
 write(name+'.json',JSON.stringify(rows))
}
console.log(qa.f.manifest.releaseId,data.cases.length,sets.map(([,rows])=>rows.length))
