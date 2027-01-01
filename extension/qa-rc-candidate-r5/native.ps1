# Only after explicit TT handover. No model requests or shared host profile.
param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][switch]$ExclusiveHost)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $Run).Path
if(!$ExclusiveHost -or !$dir.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r5-')){throw 'dedicated QA root required'}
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
Copy-Item -LiteralPath "$rd/../qa-rc-candidate-r4/run.mjs","$rd/../qa-rc-candidate-r4/exercise.mjs" -Destination "$dir/import"
$env:TEMP="$dir/import"
$env:TMP=$env:TEMP
Assert-RemakeHostIdle
(Get-Content "$dir/import/run.mjs" -Raw).Replace(',40000)',',120000)')|Set-Content "$dir/import/run.mjs" -NoNewline
$cur=(Get-Content "$rd/packages.json" -Raw|ConvertFrom-Json).release
$from=(Get-Content "$rd/../qa-rc-candidate-r4/packages.json" -Raw|ConvertFrom-Json).release
(Get-Content "$dir/import/exercise.mjs" -Raw).Replace($from,$cur).Replace($from.Substring(9,8),$cur.Substring(9,8))|Set-Content "$dir/import/exercise.mjs" -NoNewline
node "$dir/import/run.mjs" "$dir/packs/regular" start *> "$log/C-native.log"
if($LASTEXITCODE){throw 'start failed'}
Assert-RemakeHostIdle
$root=(Get-Content "$dir/import/active.json" -Raw|ConvertFrom-Json).root
node "$dir/import/run.mjs" "$dir/packs/regular" verify $root *> "$log/C-verify.log"
if($LASTEXITCODE){throw 'verify failed'}
$env:TEMP="$dir/tmp"
$env:TMP=$env:TEMP
foreach($mode in 'life','stream','siblings'){
 Assert-RemakeHostIdle
 node "$rd/tt-live.mjs" $dir $mode *> "$log/native-$mode.log"
 if($LASTEXITCODE){Write-Warning "Inspect logs/native-$mode.log"}
 Assert-RemakeHostIdle
}
node "$rd/native-check.mjs" $dir "$dir/native.json" life stream siblings
if($LASTEXITCODE){throw 'inspect native QA evidence'}
Assert-RemakeHostIdle
if(Test-Path "$log/native-joint.log"){throw 'existing QA evidence'}
node "$rd/tt-live.mjs" $dir joint *> "$log/native-joint.log"
if($LASTEXITCODE){throw 'joint native'}
Assert-RemakeHostIdle
node "$rd/joint-check.mjs" $dir "$dir/joint-native.json"
if($LASTEXITCODE){throw 'joint-check'}
Assert-RemakeHostIdle
node "$rd/host-evidence.mjs" $dir "$dir/host-evidence.json"
if($LASTEXITCODE){throw 'host summary'}
