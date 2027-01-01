param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path $Run).Path
$co="$dir/checkout"; $log="$dir/logs"
$env:TEMP=$env:TMP="$dir/tmp"
$env:REMAKE_ESBUILD="$co/map/node_modules/esbuild";$env:NODE_PATH="$co/map/node_modules"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=$env:REMAKE_B_PACK=$env:REMAKE_B_FIXTURES=''
Set-Location $co
if((git rev-parse HEAD) -ne '5ce254d714197b405e6234c0445d1e58bd292199'){throw 'checkout'}
node .agents/skills/remake-integration/scripts/check-docs.mjs
if($LASTEXITCODE){throw 'docs'}
node .agents/skills/remake-integration/scripts/check-mirrors.mjs
if($LASTEXITCODE){throw 'mirrors'}
node --test --test-reporter=spec 'extension/art/控制面板/试阅.test.mjs' *> "$log/preview.log"
if($LASTEXITCODE){throw 'preview'}
Get-Content "$log/preview.log" -Tail 8
node --test --test-concurrency=2 --test-reporter=spec 'extension/art/**/*.test.mjs' 'extension/*.test.mjs' 'extension/qa-live/*.test.mjs' 'prototype/**/*.test.mjs' *> "$log/all.log"
if($LASTEXITCODE){throw 'unit'}
Get-Content "$log/all.log"|Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'}|Select-Object -First 20
$env:DELETE_CORE="$co/extension/cultivation-remake/src"
node extension/qa-delete-ui/browser.mjs *> "$log/delete-browser.log"
Get-Content "$log/delete-browser.log" -Tail 7
exit $LASTEXITCODE
