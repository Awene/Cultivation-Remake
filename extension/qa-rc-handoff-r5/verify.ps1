# 从 Remake 仓库根目录运行。默认在库外构建三种正式包，仅读取本地已装的 esbuild 和历史 B 组合成宿主。
param([Parameter(Mandatory)][string]$Modules,
      [string]$Parent='F:\Cultivation-Remake-ReleaseQA',
      [switch]$PrepareOnly)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Parent).Path
if([IO.Path]::GetPathRoot($base) -ne 'F:\'){throw '使用 F 盘的隔离目录'}
$run=Join-Path $base ('verify-handoff-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run |Out-Null
Write-Output $run
$env:TEMP=$run
$env:TMP=$run
$env:REMAKE_ESBUILD=Join-Path $Modules 'esbuild'
$env:NODE_PATH=$Modules
$env:DEEPSEEK_API_KEY=''
$env:GEMINI_API_KEY=''
$env:OPENROUTER_API_KEY=''
git archive --format=tar --output="$run/r3.tar" 557b5f7be1457785385de0de4270816b812ebfea -- extension/qa-gameplay/host.mjs extension/qa-gameplay/r2-field.mjs
if($LASTEXITCODE){throw '缺少固定宿主'}
tar -xf "$run/r3.tar" -C $run
if($LASTEXITCODE){throw '展开失败'}
foreach($p in 'extension/qa-live','prototype'){
  New-Item -ItemType Junction -Path "$run/$p" -Target (Resolve-Path -LiteralPath $p).Path|Out-Null
}
$env:REMAKE_B_FIXTURES=Join-Path $run 'extension/qa-gameplay'
node extension/art/控制面板/生成底稿.mjs
if($LASTEXITCODE){throw '底稿'}
foreach($kind in 'tt','regular','full'){
  $opt=@()
  if($kind -eq 'tt'){$opt=@('--split-art')}
  if($kind -eq 'full'){$opt=@('--full-map')}
  node extension/pack-tt.mjs "$run/$kind" @opt *> "$run/build-$kind.log"
  if($LASTEXITCODE){Get-Content "$run/build-$kind.log" -Tail 15;throw "构建失败 $kind"}
  $file='cultivation-remake/src/slice-session.mjs'
  if((Get-FileHash -LiteralPath "$run/$kind/$file").Hash -ne (Get-FileHash -LiteralPath "extension/$file").Hash){throw '包中实现不符'}
  Write-Output "$kind $((Get-ChildItem -LiteralPath "$run/$kind" -Recurse -File).Count)"
}
if(!$PrepareOnly){& "$PSScriptRoot/check.ps1" -Run $run}
