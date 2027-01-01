param([Parameter(Mandatory)][string]$Root,[ValidateSet('source','pack','legacy')][string]$Group='pack')
$ErrorActionPreference='Stop'
$env:TEMP=$env:TMP="$Root/tmp"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$logs="$Root/logs"
function Start-OfflineProbe([string]$Name,[string[]]$Arguments){
  $log="$logs/$Name.log"
  if(Test-Path -LiteralPath $log){throw "expected new log $Name"}
  node @Arguments *> $log
  $code=$LASTEXITCODE
  Write-Output "$Name exit=$code"
  if($code -ne 0){Get-Content $log -Tail 12 |ForEach-Object {$_.Substring(0,[Math]::Min($_.Length,180))}}
  else{Get-Content $log -Tail 8|Select-String '^# (pass|fail|tests)|fixed replies'}
  if($code -ne 0 -and $Name -notin @('original-offline','original-perspective','original-audit')){throw $Name}
}
if($Group -eq 'source'){
  Start-OfflineProbe 'source' @('--test','--test-concurrency=1','--test-reporter=tap','extension/disclosure-r5.test.mjs','extension/memory.test.mjs','extension/contact.test.mjs','extension/absence.test.mjs','extension/rumors.test.mjs','extension/history.test.mjs','extension/r4-disclosure.test.mjs','extension/person-evidence.test.mjs','extension/identity.test.mjs','extension/intent-scope.test.mjs','extension/turn-consistency.test.mjs','extension/backup-graph.test.mjs','extension/r4-claims.test.mjs','extension/visibility-r4.test.mjs')
  return
}
if($Group -eq 'pack'){
 foreach($kind in 'tt','regular','full'){
   Push-Location "$Root/tests-$kind"
   try{
     Start-OfflineProbe "$kind-disclosure" @('--test','--test-concurrency=1','--test-reporter=tap','extension/*.test.mjs')
     Start-OfflineProbe "$kind-siblings" @('extension/qa-story-r4/siblings.mjs',"$Root/$kind-siblings.json")
   }finally{Pop-Location}
 }
 return
}
Push-Location "$Root/tests-tt"
try{
  Start-OfflineProbe 'original-perspective' @('extension/qa-story-r4/perspective.mjs',"$Root/perspective.json")
  Start-OfflineProbe 'original-offline' @('extension/qa-story-r4/offline.mjs',"$Root/offline.json")
  Start-OfflineProbe 'K' @('extension/qa-story-r3/r4-disclosure.mjs')
  Start-OfflineProbe 'original-audit' @('extension/qa-story-r3/audit.mjs',"$Root/audit.json")
  Start-OfflineProbe 'prior' @('--test','--test-concurrency=1','--test-reporter=tap','extension/qa-story/*.test.mjs','extension/qa-story-r1/*.test.mjs','extension/qa-story-r2/*.test.mjs')
}finally{Pop-Location}
