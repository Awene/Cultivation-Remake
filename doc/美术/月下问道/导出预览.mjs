// 在 Remake 根目录运行 node doc/美术/月下问道/导出预览.mjs <库外输出目录>
// 只读扩展现有 lib、data 和美术资源。不给 TT 注册入口，不调用扩展构建。
import {readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs';
import {join, resolve, dirname, relative, sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {atlasData} from './atlas-data.mjs';
import {painting} from '../../../extension/cultivation-remake/ui/opening/paintings.mjs';

if(!process.argv[2])throw Error('请指定库外的预览输出目录');
const root=fileURLToPath(new URL('../../../',import.meta.url));
const base=join(root,'extension/cultivation-remake');
const ui=join(base,'ui/opening');
const out=resolve(process.argv[2]);
if((out+sep).toLowerCase().startsWith(root.toLowerCase()))throw Error('请将预览输出到库外');
const read=f=>readFileSync(f,'utf8').replaceAll('\r\n','\n');
const imports={};
function bundle(f){
  return read(f).replace(/^(import\s+(?:\{[^}]*\}|.+?)\s+from\s+)['"](\.\.?\/[^'"]+)['"]/gm,(_,head,path)=>{
    const src=resolve(dirname(f),path);
    if(!src.startsWith(base+sep)||!src.endsWith('.mjs'))throw Error(src);
    const name='moon/'+relative(base,src).split(sep).join('/');
    if(!Object.hasOwn(imports,name)){
      imports[name]='';
      imports[name]='data:text/javascript;charset=utf-8;base64,'+Buffer.from(bundle(src)).toString('base64');
    }
    return head+JSON.stringify(name);
  });
}
const main=bundle(join(ui,'opening.mjs'));
const graph=JSON.parse(read(join(base,'data/fanjie_graph.json')));
const places=graph.nodes.filter(p=>!p.hidden&&(['聚落','港口','城市','宗门'].includes(p.type))).map(({id,domain,name,type})=>({id,domain,name,type}));
const art={};
const toWebP=path=>'data:image/webp;base64,'+readFileSync(join(root,path)).toString('base64');
const atlas={...atlasData(),image:toWebP('map/合卷/卷底.webp'),titles:toWebP('map/州界/舒体.webp'),
  viewer:pathToFileURL(join(root,'map/凡界舆图.html')).href};
const homes=places;
const catalog=JSON.parse(read(join(base,'data/characters.json'))).map(({name,title,aliases})=>({name,title,aliases}));
atlas.gazetteer=Object.fromEntries(homes.map(p=>[p.id,atlas.gazetteer[p.id]]));
const missing=homes.filter(p=>!atlas.points[p.id]||!atlas.gazetteer[p.id]);
if(missing.length)throw Error('舆图缺少出生地点位或地志 '+missing.map(x=>x.id).join(', '));
function embed(k,p){
  art[k]=[p.endsWith('png')?'image/png':'image/webp',readFileSync(p).toString('base64')];
}
// 常用画面直接内嵌，开局选集、九族立绘和各地风物按需加载。
const landscapes='月下问道风物/';
mkdirSync(join(out,landscapes),{recursive:true});
for(const [id,filename] of Object.entries(painting)){
  const src=join(root,'doc/美术',filename);
  if(id.startsWith('hero-')||id.startsWith('chapter-'))copyFileSync(src,join(out,landscapes,id+'.webp'));
  else embed(id,src);
}
for(const {id,domain} of places){
  const src=join(root,'map',id.slice(7,9)+'_'+domain,'风物',id+'.webp');
  if(['04_001','04_002','04_005'].includes(id.slice(7)))embed(id,src);
  else copyFileSync(src,join(out,landscapes,id+'.webp'));
}
const inline=x=>JSON.stringify(x).replaceAll('<','\\u003c');
const app=main.replace('/*PREVIEW*/null',()=>inline({places,catalog,art,landscapes,atlas}));
const html=read(join(ui,'index.html'))
  .replace(/<link rel="stylesheet" href="([a-z-]+\.css)">/g,(_,file)=>'<style>'+read(join(ui,file))+'</style>')
  .replace('<script type="module" src="opening.mjs"></script>',()=>'<script type="importmap">'+inline({imports})+'</script>\n<script type="module">'+app+'</script>');
const file=join(out,'本格修仙·月下问道·行囊.html');
writeFileSync(file,html);
console.log(file,Object.keys(imports).length,'个模块',Object.keys(atlas.points).length,'处图籍点位',homes.length,'处可选出生地');
