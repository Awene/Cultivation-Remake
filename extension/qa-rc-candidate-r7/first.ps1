param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][switch]$ExclusiveHost)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Run).Path
if(!$ExclusiveHost -or !$base.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-') -or (Test-Path "$base/import")){throw 'new QA directory required'}
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
function Assert-QAHostIdle {
 if(Get-Process -Name tauritavern -ErrorAction SilentlyContinue){throw 'another TT instance'}
}
Assert-QAHostIdle
node "$PSScriptRoot/packs.mjs" $base
if($LASTEXITCODE){throw 'package proof'}
Assert-QAHostIdle
New-Item -ItemType Directory -Path "$base/import"|Out-Null
$env:TEMP=$env:TMP="$base/import"
$src="$PSScriptRoot/../qa-rc-candidate-r4"
$release=(Get-Content "$PSScriptRoot/packages.json" -Raw|ConvertFrom-Json).release
$from=(Get-Content "$src/packages.json" -Raw|ConvertFrom-Json).release
(Get-Content "$src/run.mjs" -Raw).Replace(',40000)',',120000)')|Set-Content "$base/import/run.mjs" -NoNewline
(Get-Content "$src/exercise.mjs" -Raw).Replace($from,$release).Replace($from.Substring(9,8),$release.Substring(9,8))|Set-Content "$base/import/exercise.mjs" -NoNewline
Assert-QAHostIdle
node "$base/import/run.mjs" "$base/packs/regular" start *> "$base/logs/import-start.log"
if($LASTEXITCODE){throw 'inspect import-start.log'}
Assert-QAHostIdle
$root=(Get-Content "$base/import/active.json" -Raw|ConvertFrom-Json).root
node "$base/import/run.mjs" "$base/packs/regular" verify $root *> "$base/logs/import-verify.log"
if($LASTEXITCODE){throw 'inspect import-verify.log'}
Assert-QAHostIdle
