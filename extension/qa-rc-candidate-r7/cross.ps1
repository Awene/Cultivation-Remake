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
node "$ext/qa-gameplay-r4/fixed.mjs" > "$root/b4.ndjson" 2> "$logs/b4-error.log"
if($LASTEXITCODE){throw 'B4 fixture'}
node "$ext/qa-gameplay-r4/audit.mjs" "$root/b4.ndjson" *> "$logs/b4.log"
if($LASTEXITCODE){throw 'B4 assertions'}
$env:REMAKE_B_PACK=$env:REMAKE_B_FIXTURES=''
# Reuse the audited R1 fixture and original pack from life.ps1 without another copy.
$script="$ext/qa-persistence-r4/prepare.mjs"
if(!(Test-Path "$root/original/extension/qa-persistence/host.mjs.orig")){
 node --input-type=module -e "import {pathToFileURL} from 'node:url'; (await import(pathToFileURL(process.argv[1]))).timedWait(process.argv[2])" $script $root
 if($LASTEXITCODE){throw 'D4 helper'}
}
node --test-reporter=spec "$ext/qa-persistence-r4/cases.mjs" $root tt *> "$logs/d4.log"
if($LASTEXITCODE){throw 'D4'}
