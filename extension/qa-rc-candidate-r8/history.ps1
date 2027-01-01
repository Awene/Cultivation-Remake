param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Run).Path
if(!$base.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r8-') -or (Test-Path "$base/offline")){throw 'fresh R8 QA directory only'}
$src=(Resolve-Path "$PSScriptRoot/../qa-rc-candidate-r7").Path
$co=(Resolve-Path "$PSScriptRoot/../..").Path
Set-Location $co
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$env:TEMP=$env:TMP="$base/tmp"
node extension/qa-rc-core-r7/prepare.mjs $base 110f79837c27ef2a5c34a2ff7126f8f0075c5d28 *> "$base/logs/prepCore.log"
if($LASTEXITCODE){throw 'prepCore'}
foreach($name in 'life','history','original','cross'){
  $code=(Get-Content "$src/$name.ps1" -Raw).Replace('candidate-r7-','candidate-r8-').Replace('$root/checkout',$co).Replace('$base/checkout',$co).Replace('$PSScriptRoot',$src).Replace('logs/identity.log','logs/identity-r7.log').Replace('$logs/identity.log','$logs/identity-r7.log')
  Set-Content "$base/$name.ps1" -Value $code
  pwsh -NoProfile -File "$base/$name.ps1" -Run $base *> "$base/logs/driver-$name.log"
  Write-Output "$name exit=$LASTEXITCODE"
  if($LASTEXITCODE){throw "inspect driver-$name.log"}
}
foreach($k in 'cases','return','authorization'){
 $code=(Get-Content "$src/$k.mjs" -Raw).Replace("join(base,'checkout/extension/folio-delete.test.mjs')","'extension/folio-delete.test.mjs'")
 Set-Content "$base/$k.mjs" -Value $code
 node "$base/$k.mjs" $base *> "$base/logs/$k.log"
 if($LASTEXITCODE){throw $k}
}
foreach($kind in 'tt','regular','full'){
 node "$src/gu.mjs" $base $kind >> "$base/logs/gu.log"
 if($LASTEXITCODE){throw $kind}
}
