param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Run).Path
if(!$base.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-')){throw 'QA only'}
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$env:TEMP=$env:TMP="$base/tmp"
node "$PSScriptRoot/packs.mjs" $base
if($LASTEXITCODE){throw 'runtime or manifest'}
foreach($name in 'suite','three','history','life','original','cross'){
 pwsh -NoProfile -File "$PSScriptRoot/$name.ps1" -Run $base *> "$base/logs/driver-$name.log"
 if($LASTEXITCODE){throw "see driver-$name.log"}
}
foreach($name in 'cases','return','authorization'){
 node "$PSScriptRoot/$name.mjs" $base *> "$base/logs/$name.log"
 if($LASTEXITCODE){throw "see $name.log"}
}
foreach($kind in 'tt','regular','full'){
 $row=node "$PSScriptRoot/gu.mjs" $base $kind
 if($LASTEXITCODE){throw "gu $kind"}
 if($kind -eq 'tt'){$row|Set-Content "$base/logs/gu.log"}
 else{$row|Add-Content "$base/logs/gu.log"}
}
