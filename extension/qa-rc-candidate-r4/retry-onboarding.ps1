param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][string]$Mode)
$ErrorActionPreference='Stop'
if($Mode -notin 'tt','regular','full'){throw 'package'}
$run=(Resolve-Path -LiteralPath $Run).Path
if(!$run.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r4-')){throw 'isolated F QA only'}
$log="$run/logs"
if(!(Select-String -Path "$log/C-$Mode-8.log" -Pattern 'TimeoutError')){throw 'not a timeout'}
if(Test-Path "$log/C-$Mode-8-retry.log"){throw 'do not overwrite previous attempt'}
Push-Location "$run/checkout"
try{
 node extension/check-onboarding.mjs "$run/packs/$Mode" furnace --shallow *> "$log/C-$Mode-8-retry.log"
 "$Mode 8 $LASTEXITCODE" | Tee-Object -FilePath "$log/onboarding-retry.log" -Append
 if($LASTEXITCODE){throw 'onboarding failure'}
}finally{Pop-Location}
