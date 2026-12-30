// 只读比较源码和扩展副本。无参数只查现有 lib 目录，传入已改文件可检查缺失的副本。
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../../',import.meta.url))
const lib = 'extension/cultivation-remake/lib/'
const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n')
const args = process.argv.slice(2)
function relative(raw) {
  const p = posix.normalize(raw.replaceAll('\\','/'))
  const base = ['prototype/',lib].find(dir=>p.startsWith(dir))
  if (!base || !p.endsWith('.mjs')) throw Error('请指定参与浏览器构建的仓库相对路径 prototype/…mjs 或 '+lib+'…mjs')
  return p.slice(base.length)
}
const paths = args.length ? args.map(relative) :
  readdirSync(join(root,lib),{recursive:true}).filter(p=>p.endsWith('.mjs')).map(p=>p.replaceAll('\\','/'))
const files = new Set(paths)
if (!files.size) throw Error('未找到可比较的浏览器模块，请检查扩展目录')
let mismatch = 0
for (const file of files) {
  const source=join(root,'prototype',file)
  const dest=join(root,lib,file)
  const missing=[source,dest].filter(p=>!existsSync(p)||!statSync(p).isFile())
  if (missing.length) {
    console.error('缺少文件',...missing)
  } else if (read(source)!==read(dest)) {
    console.error('内容不一致',file)
  } else continue
  mismatch++
}
console.log('原型和浏览器副本共核对', files.size,'项，异常',mismatch,'项。仅忽略 CRLF 差异。')
if (!args.length) console.log('未检查尚无副本的新模块、生成数据和正文组件。')
if (mismatch) process.exitCode=1
