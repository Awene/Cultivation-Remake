// node extension/art/正文诸卷/导出预览.mjs <库外文件夹>
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve, join, sep} from 'node:path';
const root = fileURLToPath(new URL('../../../', import.meta.url));
if (!process.argv[2]) throw Error('请指定库外文件夹');
const dir = resolve(process.argv[2]);
if ((dir+sep).toLowerCase().startsWith(root.toLowerCase())) throw Error('请导出到库外');
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_,file) => '<style>'+read(file)+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_,file) => '<script>'+read(file)+'</script>');
mkdirSync(dir,{recursive:true});
writeFileSync(join(dir,'本格修仙·正文诸卷.html'),html);
