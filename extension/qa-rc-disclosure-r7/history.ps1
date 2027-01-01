param([Parameter(Mandatory)][string]$Root)
$ErrorActionPreference='Stop'
$rootPath=[IO.Path]::GetFullPath($Root)
if(!(Split-Path $rootPath -Parent).Equals('F:\Cultivation-Remake-ReleaseQA',[StringComparison]::OrdinalIgnoreCase) -or
   !(Test-Path -LiteralPath "$rootPath/packages.json") -or (Test-Path -LiteralPath "$rootPath/offline")){throw 'Use new check.ps1 output'}
$env:TEMP=$env:TMP="$rootPath/temp"
$env:DEEPSEEK_API_KEY=$env:OPENROUTER_API_KEY=$env:GEMINI_API_KEY=''
$runtime='d68aeb26850af8d598b99ac4a6a9d7e429188aa8'
node extension/qa-rc-core-r6/prepare.mjs $rootPath $runtime *> "$rootPath/legacy-prep.log"
if($LASTEXITCODE){throw 'legacy fixtures'}
$env:REMAKE_B_PACK="$rootPath/packs/regular"
$env:REMAKE_B_FIXTURES="$rootPath/offline/extension/qa-gameplay"
$b="$rootPath/offline/extension/qa-gameplay-r5"
foreach($k in 'negative','retarget'){
  node "$b/$k.mjs" > "$rootPath/$k.json" 2> "$rootPath/$k.log"
  if($LASTEXITCODE){throw $k}
  $rows=Get-Content -LiteralPath "$rootPath/$k.json" -Raw -Encoding utf8|ConvertFrom-Json
  $count=if($k -eq 'negative'){13}else{12}
  if($rows.Count -ne $count -or ($rows|Where-Object {$_.match -ne $true}) -or
    @($rows|Where-Object status -eq 'PAUSED_HARD_CONFLICT').Count -ne 4){throw "$k mismatch"}
  $rows|Group-Object status,match|Select-Object Name,Count
}
