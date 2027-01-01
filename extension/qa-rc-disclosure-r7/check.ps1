param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($Out)
$env:DEEPSEEK_API_KEY=$env:OPENROUTER_API_KEY=$env:GEMINI_API_KEY=''
$env:REMAKE_B_PACK=$env:REMAKE_B_FIXTURES=''
# R6 原脚本创建专用目录，构建三包并执行历史正反例。拒绝复用已有输出目录。
& ./extension/qa-rc-visibility-r6/check.ps1 -Out $root
$env:TEMP=$env:TMP="$root/temp"
$q='extension/qa-rc-disclosure-r7'
node "$q/prepare.mjs" $root --prepared
if($LASTEXITCODE){throw 'R7 package mismatch'}
foreach($k in 'tt','regular','full'){
  Push-Location "$root/run-$k"
  try {
    node --test --test-reporter=spec extension/visibility-r7.test.mjs *> "$root/$k.r7.log"
    if($LASTEXITCODE){throw "$k R7 tests"}
    Get-Content -Encoding utf8 "$root/$k.r7.log" -Tail 8
    node "$q/replay.mjs" "$root/$k.replay.json"
    if($LASTEXITCODE){throw "$k R7 replay"}
    node extension/qa-story-r4/siblings.mjs "$root/$k.siblings.json"
    if($LASTEXITCODE){throw "$k R5 siblings"}
    node extension/qa-story-r3/r4-disclosure.mjs *> "$root/$k.k.log"
    if($LASTEXITCODE){throw "$k K regression"}
    Get-Content -Encoding utf8 "$root/$k.k.log" -Tail 8
  }finally{Pop-Location}
}
foreach($f in 'replay','siblings'){
  $hashes=foreach($k in 'tt','regular','full'){(Get-FileHash -LiteralPath "$root/$k.$f.json").Hash}
  if(($hashes|Select-Object -Unique).Count -ne 1){throw "cross-package mismatch $f"}
  Write-Output "$f $($hashes[0])"
}
