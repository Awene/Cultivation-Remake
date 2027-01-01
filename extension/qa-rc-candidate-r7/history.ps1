param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath $Run).Path
if(!$root.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-')){throw 'QA directory required'}
$env:TEMP=$env:TMP="$root/tmp"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$logs="$root/logs"
Set-Location "$root/checkout"
$ext="$root/offline/extension"
$env:REMAKE_B_PACK="$root/packs/regular"
$env:REMAKE_B_FIXTURES="$ext/qa-gameplay"
function Invoke-RemakeHistory([string]$Name,[string[]]$Files){
  node --test --test-reporter=spec --test-concurrency=2 @Files *> "$logs/$Name.log"
  $status=$LASTEXITCODE
  Write-Output "$Name exit=$status"
  Get-Content "$logs/$Name.log" -Encoding utf8|Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'}|Select-Object -First 12
}
foreach($k in 'story','gameplay','repaired-history'){
  Invoke-RemakeHistory $k @("extension/qa-rc-core-r7/$k.mjs")
}
Invoke-RemakeHistory 'r6cross' @('extension/qa-rc-core-r6/replay.mjs')
foreach($k in 'negative','retarget'){
  node "$ext/qa-gameplay-r5/$k.mjs" > "$root/$k.json" 2> "$logs/$k.log"
  Write-Output "$k $LASTEXITCODE"
}
node "$ext/qa-gameplay-r5/controls.mjs" "$root/controls.json" *> "$logs/controls.log"
Get-Content "$logs/controls.log" -Tail 3
Invoke-RemakeHistory 'B719' @("$ext/qa-gameplay/*.test.mjs")
$env:REMAKE_B_PACK=$env:REMAKE_B_FIXTURES=''
$story="$root/story"
$origins=@{'qa-story'='e865570711f87da00876a85bd3fb751ab87489f3';'qa-story-r1'='10b2d4b1de9187929d841e1d429b7235d429095a';'qa-story-r2'='07e23b4fdd7607d83ce5c59df1cf077fe7558cc0';'qa-story-r3'='45cefd6af019452a65d02a52e9d583244127f05f'}
foreach($key in $origins.Keys){
  $rev=$origins[$key]
  $files=git ls-tree -r --name-only $rev -- "extension/$key"|Where-Object {$_ -match '\.mjs$|/live.json$|/r3-results.tsv$' -and !(Test-Path -LiteralPath "$story/$_")}
  if(!$files){continue}
  git -c core.autocrlf=false archive --format=tar --output="$root/$key.tar" $rev -- $files
  if($LASTEXITCODE){throw $key}
  tar -xf "$root/$key.tar" -C "$story"
  if($LASTEXITCODE){throw $key}
}
Copy-Item extension/qa-claims-r4/story.mjs "$story/extension/qa-story-r3/r4-disclosure.mjs"
Set-Location $story
node extension/qa-story-r3/r4-disclosure.mjs *> "$logs/K.log"
Write-Output "K controls $LASTEXITCODE"
node extension/qa-story-r3/audit.mjs "$root/audit.json" *> "$logs/old209.log"
Write-Output "original 209 $LASTEXITCODE"
Invoke-RemakeHistory 'A629' @('extension/qa-story/*.test.mjs','extension/qa-story-r1/*.test.mjs','extension/qa-story-r2/*.test.mjs')
