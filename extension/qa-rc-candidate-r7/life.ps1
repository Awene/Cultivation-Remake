param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Run).Path
if(!$base.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-')){throw 'QA directory only'}
Set-Location "$base/checkout"
$old=Get-Content 'extension/qa-rc-candidate-r4/prep-fixtures.mjs' -Raw
$old.Substring(0,$old.IndexOf('const legacy=join('))|Set-Content "$base/min-life.mjs" -NoNewline
node "$base/min-life.mjs" $base
if($LASTEXITCODE){throw 'source'}
node --test-reporter=tap "$base/audit/extension/qa-persistence-r1/tt-fixtures.mjs" $base tt *> "$base/logs/life-fixture.log"
if($LASTEXITCODE){throw 'life'}
