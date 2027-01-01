# 对新建的三包输出逐个复验。脚本只写测试目录，产品及输出包只读。
param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$work=(Resolve-Path -LiteralPath $Run).Path
if([IO.Path]::GetPathRoot($work) -ne 'F:\' -or !(Test-Path "$work/extension/qa-gameplay/host.mjs")){throw '选择 verify.ps1 的独立目录'}
$env:REMAKE_B_FIXTURES=Join-Path $work 'extension/qa-gameplay'
$env:DEEPSEEK_API_KEY=''
$env:GEMINI_API_KEY=''
$env:OPENROUTER_API_KEY=''
$logs=Join-Path $work ('checks-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $logs|Out-Null
Write-Output $logs
$failed=@()
foreach($kind in 'tt','regular','full'){
  $dest=Join-Path $logs $kind
  New-Item -ItemType Directory -Path "$dest/qa-live" |Out-Null
  $env:TEMP=$dest
  $env:TMP=$dest
  $env:REMAKE_B_PACK=Join-Path $work $kind
  $source=Join-Path $env:REMAKE_B_PACK 'cultivation-remake'
  New-Item -ItemType Junction -Path "$dest/cultivation-remake" -Target $source|Out-Null
  Copy-Item -LiteralPath 'extension/qa-live/fixtures.mjs' -Destination "$dest/qa-live"
  $files=@('r5-handoff.test.mjs','turn-consistency.test.mjs','action-scope.test.mjs')|ForEach-Object {
    Copy-Item -LiteralPath "extension/$_" -Destination $dest
    Join-Path $dest $_
  }
  node --test --test-reporter=spec --test-concurrency=2 @files "$PSScriptRoot/turn.mjs" > "$logs/$kind.log" 2>&1
  $exit=$LASTEXITCODE
  $lines=Get-Content "$logs/$kind.log" -Encoding UTF8
  $kind
  $lines|Where-Object {$_ -match '^official/|^✖|^ℹ (tests|pass|fail|skipped|cancelled|todo) '}|Select-Object -First 18
  if($exit -or $lines -notcontains 'ℹ fail 0' -or $lines -notcontains 'ℹ cancelled 0' -or
    $lines -notcontains 'ℹ skipped 0' -or $lines -notcontains 'ℹ todo 0'){ $failed+=$kind }
}
if($failed){throw "请核对 $failed"}
