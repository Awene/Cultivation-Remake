// file:// 独立试阅不能直接加载模块，随生产规则更新重新运行此文件。
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from '../../../map/node_modules/esbuild/lib/main.js'

const {outputFiles}=buildSync({
  entryPoints:[fileURLToPath(new URL('./模拟生产.mjs',import.meta.url))],
  format:'iife',globalName:'RemakeCraftTrial',platform:'browser',bundle:true,write:false,
  charset:'utf8',minify:true,legalComments:'none',
  banner:{js:'// 由生成百工试算.mjs 从模拟生产.mjs 和生产结算模块生成，请勿直接编辑。'}
})
writeFileSync(new URL('./百工试算.js',import.meta.url),outputFiles[0].contents)
