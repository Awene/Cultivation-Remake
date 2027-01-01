param(
 [Parameter(Mandatory)][string]$Work,
 [string]$Packs='F:/Cultivation-Remake-ReleaseQA/candidate-r7-verify-8bc2794/rc-5ce254d/packs',
 [switch]$Reuse
)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
$env:B7_LAB=[IO.Path]::GetFullPath($Work)
$env:REMAKE_B_PACK="$env:B7_LAB/regular"
$env:REMAKE_B_FIXTURES="$env:B7_LAB/f/extension/qa-gameplay"
$dir="$env:B7_LAB/replay-$([guid]::NewGuid().ToString('N'))"
Push-Location "$PSScriptRoot/../.."
try {
 if ($Reuse) { $Packs='--reuse' }
 node "$PSScriptRoot/prepare.mjs" $Packs
 if ($LASTEXITCODE) { throw 'Pack / fixture check failed' }
 New-Item -ItemType Directory -Path $dir | Out-Null
 $suite=[ordered]@{controls='proof';replay='readback';isolate='probes'}
 foreach ($key in $suite.Keys) {
   $file=$suite[$key]+'.json'
   node "$PSScriptRoot/$key.mjs" "$dir/$file"
   $code=$LASTEXITCODE
   if ($code -and ($key -ne 'isolate' -or $code -ne 1)) { throw "$key failed" }
   node -e "const fs=require('node:fs');const read=p=>JSON.parse(fs.readFileSync(p));require('node:assert/strict').deepEqual(read(process.argv[1]),read(process.argv[2]))" "$dir/$file" "$PSScriptRoot/$file"
   if ($LASTEXITCODE) { throw "Different from R7 evidence in $file" }
 }
 Write-Output "R7 evidence reproduced in $dir. DIFF indicates a failed acceptance assertion."
} finally {
 Pop-Location
}
exit $code
