# Only after explicit TT handover. No model requests or shared host profile.
param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][switch]$ExclusiveHost)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $Run).Path
if(!$ExclusiveHost -or !$dir.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r4-')){throw 'dedicated QA root required'}
$rd=$PSScriptRoot
$log="$dir/logs"
$env:DEEPSEEK_API_KEY=''
$env:GEMINI_API_KEY=''
$env:OPENROUTER_API_KEY=''
function Assert-RemakeHostIdle {
 if(Get-Process -Name tauritavern -ErrorAction SilentlyContinue){throw 'TT in use'}
}
Assert-RemakeHostIdle
node "$rd/packs.mjs" $dir
if($LASTEXITCODE){throw 'package verification'}
if((Test-Path "$dir/import") -or (Test-Path "$log/native-*.log")){throw 'prepared new QA directory required'}
New-Item -ItemType Directory -Path "$dir/import"|Out-Null
Copy-Item -LiteralPath "$rd/run.mjs","$rd/exercise.mjs" -Destination "$dir/import"
$env:TEMP="$dir/import"
$env:TMP=$env:TEMP
Assert-RemakeHostIdle
node "$dir/import/run.mjs" "$dir/packs/regular" start *> "$log/C-native.log"
if($LASTEXITCODE){throw 'start failed'}
Assert-RemakeHostIdle
$root=(Get-Content "$dir/import/active.json" -Raw|ConvertFrom-Json).root
node "$dir/import/run.mjs" "$dir/packs/regular" verify $root *> "$log/C-verify.log"
if($LASTEXITCODE){throw 'verify failed'}
$env:TEMP="$dir/tmp"
$env:TMP=$env:TEMP
foreach($mode in 'intent','claims','pay','life','stream','siblings'){
 Assert-RemakeHostIdle
 node "$rd/tt-live.mjs" $dir $mode *> "$log/native-$mode.log"
 if($LASTEXITCODE){Write-Warning "Inspect logs/native-$mode.log"}
 Assert-RemakeHostIdle
}
node "$rd/native-check.mjs" $dir "$dir/native.json"
if($LASTEXITCODE){throw 'inspect native QA evidence'}
