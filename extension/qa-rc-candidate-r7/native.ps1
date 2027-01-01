param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][switch]$ExclusiveHost)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Run).Path
if(!$ExclusiveHost -or !$base.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-')){throw 'new QA directory and explicit exclusive slot required'}
if(Get-Process tauritavern -ErrorAction SilentlyContinue){throw 'TT busy'}
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$env:TEMP=$env:TMP="$base/tmp"
pwsh -NoProfile -File "$PSScriptRoot/first.ps1" -Run $base -ExclusiveHost *> "$base/logs/first.log"
if($LASTEXITCODE){throw 'import'}
$env:REMAKE_R7_EXCLUSIVE_HOST='1'
try{
 foreach($k in @('life','joint','single')){
   if(Get-Process tauritavern -ErrorAction SilentlyContinue){throw 'TT busy'}
   $log=@{life='life-verified';joint='native-j3';single='native-s2'}[$k]
   node "$PSScriptRoot/host.mjs" $base $k *> "$base/logs/$log.log"
   if($LASTEXITCODE){throw "inspect $log"}
   if(Get-Process tauritavern -ErrorAction SilentlyContinue){throw 'check TT status'}
 }
}finally{
 $env:REMAKE_R7_EXCLUSIVE_HOST=''
}
