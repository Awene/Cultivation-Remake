// 构建独立离线样页。只读新卡的生成器与地点包，不运行扩展构建。
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir = new URL('./',import.meta.url);
const root = new URL('../../../',dir);
const read = f=>readFileSync(new URL(f,dir),'utf8').replaceAll('\r\n','\n');
const sources = {};
function bundle(url){
  return read(url).replace(/^(import\s+(?:\{[^}]*\}|.+?)\s+from\s+)['"](\.\.?\/[^'"]+)['"]/gm,(_,head,path)=>{
    const src=new URL(path,url);
    if(!src.href.startsWith(root.href+'prototype/') || !src.href.endsWith('.mjs')) throw Error(src);
    const name='vermilion/'+src.href.slice(root.href.length);
    if(!Object.hasOwn(sources,name)){
      sources[name]='';
      sources[name]='data:text/javascript;charset=utf-8;base64,'+Buffer.from(bundle(src)).toString('base64');
    }
    return head+JSON.stringify(name);
  });
}
const main=bundle(new URL('开局.mjs',dir));
const graph=JSON.parse(read(new URL('extension/cultivation-remake/data/fanjie_graph.json',root)));
const data=graph.nodes.filter(n=>!n.hidden).map(({id,domain,name,type})=>({id,domain,name,type})).sort((a,b)=>a.id.localeCompare(b.id));
const images=['男剑修','女剑修','封面','云山'].map(name=>'画稿/'+name+'.webp').map(f=>readFileSync(new URL(f,dir)).toString('base64'));
const safe=x=>JSON.stringify(x).replaceAll('<','\\u003c');
const output=read('界面.html').replace('/*STYLE*/',()=>read('开局.css'))
  .replace('</head>',()=>'<script data-remake-preview>'+read(new URL('extension/cultivation-remake/ui/theme.js',root))+'</script></head>')
  .replace('<!--IMPORTS-->',()=>'<script type="importmap">'+JSON.stringify({imports:sources})+'</script>')
  .replace('/*APP*/',()=>['const places='+safe(data)+';','const pictures='+safe(images)+';',read('纹样.js'),main].join('\n'));
const file=process.argv[2]?resolve(process.argv[2]):fileURLToPath(new URL('本格修仙·朱砂开局.html',dir));
if(!file.endsWith('.html') || file===fileURLToPath(new URL('界面.html',dir))) throw Error('输出请使用新的 HTML 文件名');
writeFileSync(file,output);
console.log(file, Object.keys(sources).length,'个原型模块，',data.length,'个地点');
