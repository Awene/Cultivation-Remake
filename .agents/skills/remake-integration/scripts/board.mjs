// 本工作树的交接板。每条记录独立写入，只提示重叠，不锁源码、不执行记录内容。
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join, posix } from 'node:path'

const dir = fileURLToPath(new URL('../../../remake-work/', import.meta.url))
const [action = 'list', ...args] = process.argv.slice(2)
const help = [
  'list [范围…]                       在做、待接续及最近五项已交付',
  'start "任务和接口约定" 范围…       登记新任务并取得编号',
  'extend 编号 "变更说明" 范围…       增补范围',
  'handoff 编号 "已做、未接通、下一步"  暂停交接',
  'resume 编号 "接续说明"             继续待接续任务',
  'done 编号 "接口变化、验证、未测"    完成本次范围',
  'show 编号                         查看记录',
  '范围用仓库相对路径或 @接口/对象。记录只供本工作树，勿写真实对话和凭据。'
].join('\n')
function check(ok, message = help) {
  if (!ok) throw Error(message)
}
function scope(value) {
  const s = value.trim().replaceAll('\\', '/').normalize('NFC')
  check(s && !s.startsWith('/') && !s.includes(':') && !/[\r\n*?]/.test(s) && !s.split('/').includes('..'), '请用相对路径或 @接口/对象，不使用通配符。')
  const key = posix.normalize(s).replace(/\/$/, '')
  check(!['.', '@'].includes(key) && !key.startsWith('@/'), '范围为空')
  return key
}
function overlap(a,b) {
  const x = a.toLowerCase()+'/', y = b.toLowerCase()+'/'
  return x.startsWith(y) || y.startsWith(x)
}
function entries() {
  if (!existsSync(dir)) return []
  const all = []
  for (const file of readdirSync(dir).sort()) {
    if (!/^[a-f0-9]{10}\.\d{6}\.json$/.test(file)) continue
    try {
      const r = JSON.parse(readFileSync(join(dir,file),'utf8'))
      check(filename(r)===file && Array.isArray(r.scopes) && r.scopes.every(s=>scope(s)===s))
      all.push(r)
    } catch {
      throw Error('交接记录暂不可读，请重读并核对 '+file+'，避免漏掉同时写入的任务。')
    }
  }
  return all
}
const filename = r => r.id+'.'+String(r.rev).padStart(6,'0')+'.json'
const latest = () => [...new Map(entries().map(r=>[r.id,r])).values()].sort((a,b)=>b.time.localeCompare(a.time))
function print(r) {
  console.log(r.id, r.state, r.time, r.title, '\n  '+r.scopes.join('  '),r.note?'\n  '+r.note:'')
}
function list(filter) {
  const rows = latest().filter(r=>!filter.length || r.scopes.some(s=>filter.some(f=>overlap(s,f))))
  if (!rows.length) console.log('本地没有匹配记录。仍需核对 Git 和实际文件。')
  for (const r of [...rows.filter(r=>r.state!=='已交付'),...rows.filter(r=>r.state==='已交付').slice(0,5)]) print(r)
  const open = rows.filter(r=>r.state!=='已交付')
  for (const [i,r] of open.entries()) for (const other of open.slice(i+1)) {
    const shares = r.scopes.filter(a=>other.scopes.some(b=>overlap(a,b)))
    if (shares.length) console.log('范围重叠，请核对',r.id,other.id,shares.join('  '))
  }
}
function run() {
  if (action==='help'||action==='--help') return console.log(help)
  if (action==='list') return list(args.map(scope))
  if (action==='show') {
    const rows=entries().filter(r=>r.id===args[0])
    check(rows.length && args.length===1,'请用 list 核对编号')
    return rows.forEach(print)
  }
  check(['start','extend','handoff','resume','done'].includes(action))
  const start = action==='start'
  const id = start ? randomUUID().slice(-10) : args.shift()
  const message = args.shift()?.trim()
  check(message && message.length<=600 && !/[\r\n]/.test(message),'请输入一行简短说明（最多 600 字）。\n'+help)
  check((start || action==='extend') ? args.length>0 : args.length===0)
  const last = latest().find(r=>r.id===id)
  if (!start) {
    check(last,'找不到本地记录，请核对编号')
    check(last.state===(action==='resume'?'待接续':'进行中'),'状态不符。请先 show 核对本任务，已交付后另开记录。')
  }
  const row = {
    id,rev:(last?.rev??0)+1,time:new Date().toISOString(),
    title:start?message:last.title, note:start?'':message,
    state:action==='handoff'?'待接续':action==='done'?'已交付':'进行中',
    scopes:[...new Set([...(last?.scopes??[]),...args.map(scope)])]
  }
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,filename(row)),JSON.stringify(row)+'\n',{flag:'wx'})
  console.log('已登记',id,row.state)
  if (row.state==='进行中') list(row.scopes)
}
try { run() } catch (e) {
  console.error(e.code==='EEXIST'?'另一会话已更新这条记录，请先 show 复核。':e.message)
  process.exitCode=1
}
