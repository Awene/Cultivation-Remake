// node prototype/world/sync-map.mjs [编辑器导出的设计.json]
// 一键闭环同步：
// 1. 读取编辑器导出的 JSON（或自动检测 map/编图/最新设计稿.json / 编辑器默认态）
// 2. 更新 编号映射.json（锁定老 ID、为新点顺延编号）+ 大域与编号.js + 凡界图谱.json + 输出未吸附路线体检
// 3. 重新打包离线预览页 doc/变量/地图视野与寻路预览.html
// 4. 自动跑 prototype/world/world.test.mjs 回归校验
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
const args = process.argv.slice(2)
const jsonArg = args.find(a => !a.startsWith('--'))
const dryRun = args.includes('--dry-run')
const resolvedJson = jsonArg ? path.resolve(process.cwd(), jsonArg) : ''

function run(stepTitle, cmdArgs) {
  console.log(`\n=== ${stepTitle} ===`)
  execFileSync(process.execPath, cmdArgs, { cwd: repoRoot, stdio: 'inherit' })
}

const compileArgs = ['map/编图/统一编号.mjs']
if (resolvedJson) compileArgs.push(resolvedJson)
if (dryRun) compileArgs.push('--dry-run')

run('1/3 同步统一 ID 锁表、凡界图谱与路线吸附体检', compileArgs)
if (!dryRun) {
  run('2/3 刷新离线交互试算页（doc/变量/地图视野与寻路预览.html）', ['prototype/world/build-preview.mjs'])
  run('3/3 执行空间视野与寻路单元测试', ['--test', 'prototype/world/world.test.mjs'])
  console.log('\n✅ 全链同步完成！新地点、修改过的重要度/隐蔽标记及最新路网已全部生效。')
} else {
  console.log('\n✅ Dry-run 校验完成（未覆盖正式文件）。')
}
