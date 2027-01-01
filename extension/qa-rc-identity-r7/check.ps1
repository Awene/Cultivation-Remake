param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($Out)
if(!$root.StartsWith('F:\Cultivation-Remake-ReleaseQA\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $root)){throw 'Choose a new QA directory'}
New-Item -ItemType Directory -Path "$root/temp","$root/packs" | Out-Null
$env:TEMP=$env:TMP="$root/temp"
$env:DEEPSEEK_API_KEY=$env:OPENROUTER_API_KEY=$env:GEMINI_API_KEY=$env:REMAKE_B_PACK=''
$env:REMAKE_ESBUILD=(Resolve-Path -LiteralPath map/node_modules/esbuild).Path
$env:NODE_PATH=(Resolve-Path -LiteralPath map/node_modules).Path
foreach($k in 'tt','regular','full'){
  $opt=@()
  if($k -eq 'tt'){$opt=@('--split-art')}
  if($k -eq 'full'){$opt=@('--full-map')}
  node extension/pack-tt.mjs "$root/packs/$k" @opt *> "$root/$k.build.log"
  if($LASTEXITCODE){Get-Content -Encoding utf8 "$root/$k.build.log" -Tail 16;throw $k}
}
node extension/qa-rc-identity-r7/prepare.mjs $root
if($LASTEXITCODE){throw 'package verification'}
foreach($k in 'tt','regular','full'){
  Push-Location "$root/run-$k"
  try{
    node --test --test-concurrency=2 --test-reporter=spec 'extension/*.test.mjs' *> "$root/$k.unit.log"
    $status=$LASTEXITCODE
    Get-Content -Encoding utf8 "$root/$k.unit.log"|Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'}|Select-Object -First 18
    if($status){throw "unit $k"}
    node extension/qa-story-r6/r7.mjs "$root/$k.json"
    if($LASTEXITCODE){throw "replay $k"}
    if((Get-FileHash "$root/$k.json").Hash -ne (Get-FileHash "$root/tt.json").Hash){throw "different behavior $k"}
  }finally{Pop-Location}
}
