param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath $Run).Path
if(!$root.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-')){throw 'QA directory only'}
$env:TEMP=$env:TMP="$root/tmp"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$logs="$root/logs"
Set-Location "$root/checkout"
$ext="$root/offline/extension"
$env:REMAKE_B_PACK="$root/packs/regular"
$env:REMAKE_B_FIXTURES="$ext/qa-gameplay"
foreach($old in 'variants','replay'){
  node "$ext/qa-gameplay-r6/$old.mjs" "$root/original-b6-$old.json" *> "$logs/original-b6-$old.log"
  Write-Output "B6 $old $LASTEXITCODE"
}
node --test-reporter=spec extension/qa-rc-core-r5/replay.mjs $root *> "$logs/core5.log"
Write-Output "R5 $LASTEXITCODE"
$env:REMAKE_B_PACK=$env:REMAKE_B_FIXTURES=''
Set-Location "$root/story"
node extension/qa-story-r6/replay.mjs "$root/original-a6.json" *> "$logs/original-a6.log"
Write-Output "A6 $LASTEXITCODE"
node extension/qa-story-r5/fixed.mjs "$root/fixed-a5.json" *> "$logs/fixed-a5.log"
Write-Output "A5 $LASTEXITCODE"
Copy-Item "$PSScriptRoot/../qa-rc-identity-r7/replay.mjs" 'extension/qa-story-r6/identity-r7.mjs'
node extension/qa-story-r6/identity-r7.mjs "$root/identity.json" *> "$logs/identity.log"
if($LASTEXITCODE){throw 'identity'}
New-Item -ItemType Directory 'extension/qa-rc-disclosure-r7' -Force|Out-Null
Copy-Item "$PSScriptRoot/../qa-rc-disclosure-r7/replay.mjs" 'extension/qa-rc-disclosure-r7/replay.mjs'
node extension/qa-rc-disclosure-r7/replay.mjs "$root/original-d7.json" *> "$logs/original-d7.log"
Write-Output "D7 $LASTEXITCODE"
node "$PSScriptRoot/pair.mjs" $root *> "$logs/pair.log"
if($LASTEXITCODE){throw 'paired replay'}
