// doc/README.md 同时是人工入口和唯一索引。只读文件，不加载文档指向的模块。
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const dir = resolve(root, 'doc')
const terms = process.argv.slice(2).map(x => x.toLowerCase())
const architecture = terms.length === 1 && terms[0] === '--architecture'
const indexFile = resolve(dir, 'README.md')
if (!architecture && !existsSync(indexFile)) {
  console.error('缺少 doc/README.md，无法检查全库索引。仅检查架构文档请加 --architecture。')
  process.exit(1)
}
const index = architecture ? '' : readFileSync(indexFile, 'utf8')
const roles = new Set(['维护', '分节', '作者', '参考', '历史', '素材'])
const topics = new Map(), files = new Map()
const errors = [], results = []
const shortPath = p => relative(root, p).replaceAll(sep, '/')
const pathOf = link => resolve(dir, link.split(/[?#]/)[0])
let table = false, fenced = false, links = 0
const local = link => !/^(?:[a-z]+:|\/\/)/i.test(link)

// 同时核对各篇的相对链接。跳过围栏内的模板，HTML 试阅参数由相应页面解析。
const anchors = new Map()
function checkLinks(file, body) {
  let fence = ''
  for (const [i, row] of body.split(/\r?\n/).entries()) {
    const marker = row.trimStart().match(/^(`{3,}|~{3,})/)?.[1]
    if (marker && !fence) { fence = marker; continue }
    if (fence) { if (marker?.startsWith(fence)) fence = ''; continue }
    for (const [, link] of row.matchAll(/\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
      if (!local(link)) continue
      links++
      const [name, anchor] = link.split('#')
      const dest = name ? resolve(dirname(file), name.split('?')[0]) : file
      const rel = relative(root, dest)
      const where = shortPath(file) + ':' + (i + 1)
      if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) || !existsSync(dest)) {
        errors.push(where + ' 链接无效 ' + link)
      } else if (anchor && /\.md$/i.test(dest) && !/^L\d+(?:-L\d+)?$/.test(anchor)) {
        if (!anchors.has(dest)) {
          const text = readFileSync(dest, 'utf8')
          const ids = new Set(Array.from(text.matchAll(/\b(?:id|name)=["']([^"']+)["']/g), m => m[1]))
          for (const [, title] of text.matchAll(/^#{1,6} (.+)$/gm)) {
            const slug = title.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim().toLowerCase()
              .replace(/[^\p{L}\p{M}\p{N}_\-\s]/gu, '').replace(/ /g, '-')
            ids.add(slug)
          }
          anchors.set(dest, ids)
        }
        if (!anchors.get(dest).has(anchor)) errors.push(where + ' 找不到章节 ' + link)
      }
    }
  }
  if (fence) errors.push(shortPath(file) + ' 代码围栏未闭合')
}

function register(map, key, line) {
  if (map.has(key)) errors.push('第 ' + line + ' 行与第 ' + map.get(key) + ' 行重复登记 ' + key)
  else map.set(key, line)
}

for (const [i, text] of index.split(/\r?\n/).entries()) {
  const line = i + 1
  if (text.trimStart().startsWith('```')) fenced = !fenced
  if (fenced) continue
  if (!text.trim().startsWith('|')) { table = false; continue }
  const cells = text.trim().slice(1).replace(/\|$/, '').split('|').map(s => s.trim())
  const [topic, role, source] = cells
  if (topic === '主题' && source === '首查文件') { table = true; continue }
  if (!table || /^:?-+:?$/.test(topic)) continue
  const link = source?.match(/^\[[^\]]+\]\(([^)]+)\)$/)?.[1]
  if (cells.length !== 4 || cells.some(s => !s) || !roles.has(role) || !link || link.startsWith('#') || !local(link)) {
    errors.push('第 ' + line + ' 行需包含主题、用途、一个首查文件链接和写回边界')
    continue
  }
  const path = pathOf(link), key = shortPath(path)
  if (!terms.length && existsSync(path) && !statSync(path).isFile()) errors.push('首查入口应指向文件 ' + key)
  register(topics, topic.toLowerCase(), line)
  register(files, key, line)
  if (terms.length && terms.every(word => text.toLowerCase().includes(word))) {
    // 首先给出主题直接匹配的现行入口，保留相关旧稿供对照。
    const indirect = !terms.every(word => topic.toLowerCase().includes(word))
    const secondary = role === '历史' || role === '参考'
    results.push({
      priority: (secondary ? 2 : 0) + (indirect ? 1 : 0),
      message: 'doc/README.md:' + line + '  ' + role + '  ' + topic + ' → ' + key + '\n  ' + cells[3]
    })
  }
}

if (architecture) {
  const skill = resolve(root, '.agents/skills/remake-integration')
  const paths = ['底层架构蓝图', '底层架构审计', '底层架构实施方案'].map(name => resolve(dir, '架构', name + '.md'))
  paths.push(resolve(skill, 'SKILL.md'), ...readdirSync(resolve(skill, 'references'))
    .filter(name => name.endsWith('.md')).map(name => resolve(skill, 'references', name)))
  for (const file of paths) checkLinks(file, readFileSync(file, 'utf8'))
  for (const error of errors) console.error(error)
  console.log('仅检查架构和协作技能，', paths.length, '份资料，', links, '处链接与章节，问题', errors.length, '项。')
  if (errors.length) process.exitCode = 1
} else if (terms.length) {
  results.sort((a,b) => a.priority - b.priority)
  console.log(results.map(row => row.message).join('\n') || '未命中主题。请查同义词、源码旁 README 和正文，再决定是否新建。')
} else {
  const docs = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => shortPath(resolve(entry.parentPath, entry.name)))
    .filter(p => p !== 'doc/README.md' && (/\.(?:md|txt|ya?ml)$/i.test(p) || /^doc\/变量\/变量结构[^/]*\.ts$/.test(p)))
  checkLinks(resolve(dir, 'README.md'), index)
  for (const path of docs) {
    if (!files.has(path)) errors.push('未登记 ' + path)
    const file = resolve(root, path)
    if (/\.md$/i.test(file)) checkLinks(file, readFileSync(file, 'utf8'))
  }
  if (!topics.size || fenced) errors.push('未找到索引表或代码围栏未闭合')
  for (const error of errors) console.error(error)
  console.log('已检查', docs.length, '份资料，', topics.size, '个主题，', links, '处相对链接与章节，问题', errors.length, '项。')
  if (errors.length) process.exitCode = 1
}
