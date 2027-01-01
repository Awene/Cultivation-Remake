# 在本工作树根目录运行。仅构建和固定回包，用新目录隔离运行。
param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference='Stop'
$dir=[IO.Path]::GetFullPath($Out)
if(!(Split-Path $dir -Parent).Equals('F:\Cultivation-Remake-ReleaseQA',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $dir)){throw 'Choose a new QA directory'}
New-Item -ItemType Directory -Path "$dir/temp","$dir/packs" | Out-Null
$env:TEMP=$env:TMP="$dir/temp"
$env:DEEPSEEK_API_KEY=$env:OPENROUTER_API_KEY=$env:GEMINI_API_KEY=''
$env:REMAKE_B_PACK=''
$env:REMAKE_ESBUILD=(Resolve-Path map/node_modules/esbuild).Path
foreach($k in 'tt','regular','full'){
  $opts=@()
  if($k -eq 'tt'){$opts=@('--split-art')}
  if($k -eq 'full'){$opts=@('--full-map')}
  node extension/pack-tt.mjs "$dir/packs/$k" @opts
  if($LASTEXITCODE){throw $k}
}
node extension/qa-rc-visibility-r5/prepare.mjs $dir
if($LASTEXITCODE){throw 'package mismatch'}
foreach($k in 'tt','regular','full'){
  $p="$dir/run-$k/extension"
  node --test --test-concurrency=1 --test-reporter=tap "$p/visibility-r4.test.mjs" "$p/visibility-r5.test.mjs" *> "$dir/$k.unit.log"
  if($LASTEXITCODE){throw "$k unit"}
  $opts=@()
  if($k -eq 'tt'){$opts=@('--prior')}
  node "$p/qa-rc-visibility-r5/replay.mjs" "$dir/$k.json" @opts
  if($LASTEXITCODE){throw "$k replay"}
}
# 保留 R4 原有脚本的失败退出码。当前分支不处理传密授权和 K6、K8、K9 的拒绝分类。
node "$dir/run-tt/extension/qa-story-r4/offline.mjs" "$dir/old-r4.json"
$old=$LASTEXITCODE
node extension/qa-rc-visibility-r5/summary.mjs $dir
if ($LASTEXITCODE){throw 'unexpected evidence'}
exit $old
