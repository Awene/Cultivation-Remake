param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($Out)
if(!(Split-Path $root -Parent).Equals('F:\Cultivation-Remake-ReleaseQA',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $root)){throw 'Choose a new QA directory'}
New-Item -ItemType Directory -Path "$root/temp","$root/packs" | Out-Null
$env:TEMP=$env:TMP="$root/temp"
$env:DEEPSEEK_API_KEY=$env:OPENROUTER_API_KEY=$env:GEMINI_API_KEY=$env:REMAKE_B_PACK=''
$env:REMAKE_ESBUILD=(Resolve-Path -LiteralPath map/node_modules/esbuild).Path
$env:NODE_PATH=(Resolve-Path -LiteralPath map/node_modules).Path
foreach($k in 'tt','regular','full'){
  $opts=@()
  if($k -eq 'tt'){$opts=@('--split-art')}
  if($k -eq 'full'){$opts=@('--full-map')}
  node extension/pack-tt.mjs "$root/packs/$k" @opts *> "$root/$k.build.log"
  if($LASTEXITCODE){Get-Content -Encoding utf8 "$root/$k.build.log" -Tail 16;throw $k}
}
node extension/qa-rc-visibility-r6/prepare.mjs $root
if($LASTEXITCODE){throw 'package mismatch'}
foreach($k in 'tt','regular','full'){
  $p=Join-Path $root "run-$k"
  Push-Location $p
  try{
    node --test --test-concurrency=2 --test-reporter=spec 'extension/*.test.mjs' *> "$root/$k.unit.log"
    $testCode=$LASTEXITCODE
    Get-Content -Encoding utf8 "$root/$k.unit.log" | Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'} | Select-Object -First 18
    if($testCode){throw "$k unit"}
    node extension/qa-story-r5/fixed.mjs "$p/fixed.json" *> "$root/$k.fixed.log"
    $fixed=$LASTEXITCODE
    if($fixed -notin @(0,1) -or !(Test-Path -LiteralPath "$p/fixed.json")){throw "$k fixed"}
    node extension/qa-story-r5/replay.mjs "$p/original.json" *> "$root/$k.original.log"
    $old=$LASTEXITCODE
    if($old -ne 1 -or !(Select-String -Path "$root/$k.original.log" -Pattern 'AssertionError.*ds-ring')){throw "$k unchanged replay assertion"}
    Write-Output "$k original fixed exit $fixed / replay exit $old"
    node extension/qa-rc-visibility-r6/compare.mjs $p
    if($LASTEXITCODE){throw "$k replay"}
  }finally{Pop-Location}
}
