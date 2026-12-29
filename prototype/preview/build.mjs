// 单文件离线预览。使用浏览器原生模块，内嵌生成器与它的本地依赖。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

export function buildPreview(base, name, styles = ['style.css'], suffix = '生成预览', scripts = []) {
  const output = new URL('../../doc/变量/' + name + suffix + '.html', import.meta.url);
  const read = url => readFileSync(url, 'utf8').replaceAll('\r\n', '\n').trimEnd();
  const imports = {};

  function inline(url) {
    if (!url.href.startsWith(root.href) || !url.pathname.endsWith('.mjs')) throw Error('不支持的模块 ' + url);
    const key = 'local/' + url.href.slice(root.href.length);
    if (!Object.hasOwn(imports, key)) {
      imports[key] = '';
      const code = resolveImports(url);
      imports[key] = 'data:text/javascript;charset=utf-8;base64,' + Buffer.from(code).toString('base64');
    }
    return key;
  }

  function resolveImports(url) {
    return read(url).replace(/^(import\s+(?:\{[^}]*\}|.+?)\s+from\s+)'(\.\.?\/[^']+)'/gm,
      (_, statement, file) => statement + JSON.stringify(inline(new URL(file, url))));
  }

  const app = resolveImports(new URL('app.mjs', base));
  const shared = scripts.map(file => '<script>' + read(new URL(file,base)).replace(/<\/script/gi,'<\\/script') + '</script>\n').join('')
  const body = read(new URL('page.html', base))
    .replace('/* STYLES */', () => styles.map(x => read(new URL(x, base))).join('\n'))
    .replace('<!-- MODULES -->', () => shared + '<script type="importmap">' + JSON.stringify({ imports }) + '</script>')
    .replace('/* ENTRY */', () => app) + '\n';
  if (process.argv.includes('--check')) {
    if (read(output) !== body.trimEnd()) throw Error('预览已过期，请重新运行对应的 build.mjs');
  } else {
    writeFileSync(output, body);
  }
  console.log(fileURLToPath(output), Object.keys(imports).length + ' 个内嵌模块');
}
