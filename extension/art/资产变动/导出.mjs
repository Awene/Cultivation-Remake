// node extension/art/资产变动/导出.mjs [资产变动·试阅.html]
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {bundle} from '../物品展示/导出.mjs'

const entry=new URL('index.html',import.meta.url)
if(import.meta.main){
  const file=resolve(process.argv[2]||'资产变动·试阅.html')
  if(!/\.html?$/i.test(file)||file.toLowerCase()===fileURLToPath(entry).toLowerCase())throw Error('请选择独立的 HTML 输出文件')
  writeFileSync(file,bundle(entry))
  console.log(file)
}
