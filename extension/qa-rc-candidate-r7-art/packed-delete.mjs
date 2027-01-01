// 使用完整包作为测试站点的根目录。原脚本的 DELETE_CORE 单独替换后端，不能解析随包图片。
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const dir=resolve(process.argv[2]),pack=join(dir,'packs','regular')
const fixture=mkdtempSync(join(dir,'packed-delete-'))
const source=readFileSync(new URL('../qa-delete-ui/browser.mjs',import.meta.url),'utf8')
const moduleUrl=pathToFileURL(pack).href+'/'
const test=source.replaceAll("from '../cultivation-remake/","from '"+moduleUrl+"cultivation-remake/")
  .replace("'./controller.mjs'","'"+new URL('../qa-delete-ui/controller.mjs',import.meta.url).href+"'")
  .replace("new URL('../../',import.meta.url)",JSON.stringify(moduleUrl))
  .replace("'extension/cultivation-remake/data'","'cultivation-remake/data'")
  .replace('decodeURIComponent(u.pathname.slice(1))',"decodeURIComponent(u.pathname.replace(/^\\/extension\\//,''))")
assert.equal(test.match(/assert\./g).length,source.match(/assert\./g).length)
process.env.DELETE_CORE=join(pack,'cultivation-remake/src')
const dest=join(fixture,'browser.mjs')
writeFileSync(dest,test,{flag:'wx'})
await import(pathToFileURL(dest))
