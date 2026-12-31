// 在库根目录运行 node extension/art/人物初见/导出预览.mjs <库外输出目录>
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

if (!process.argv[2]) throw Error('请指定库外输出目录');
const out = resolve(process.argv[2]);
const root = fileURLToPath(new URL('../../../', import.meta.url));
if ((out + sep).toLowerCase().startsWith(root.toLowerCase())) throw Error('请将预览输出到库外');
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const js = read('试读.js');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="初见.css">', () => '<style>' + read('初见.css') + '</style>')
  .replace('<script src="试读.js"></script>', () => '<script>' + js + '</script>');
mkdirSync(out, {recursive:true});
const name = join(out, '人物初见·文字三式.html');
writeFileSync(name, html);
console.log(name);
