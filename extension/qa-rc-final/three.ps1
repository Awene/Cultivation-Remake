param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath $Run).Path
if(!$base.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-final-')){throw 'QA directory only'}
Set-Location (Resolve-Path "$PSScriptRoot/../..")
$env:TEMP=$env:TMP="$base/tmp"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
$tests=Get-ChildItem extension/*.test.mjs|Where-Object {$_.Name -match 'final|identity-r7|identity-r8|identity-r9|absence-r9|private-speech-r9|battle-r9|status-claims|fact-audience|visibility-r[567]|disclosure-r5|folio-delete|turn-facts|gu-events|battle-receipts|relics\.|relic-history|relic-battle|gameplay-receipts|action-scope|event-assertions|battle-intent|trade-receipts|quest-receipts|turn-consistency|gu-intent|r4-disclosure|r4-claims|r5-handoff'}
$failed=@()
foreach($kind in 'tt','regular','full'){
 $here="$base/per-pack/$kind"
 New-Item -ItemType Directory "$here/qa-live" -Force |Out-Null
 Copy-Item extension/qa-live/fixtures.mjs "$here/qa-live/"
 foreach($file in @($tests)+@(Get-Item extension/qa-backup-fixture.mjs,extension/folio-relic-cases.mjs)){
   $s=Get-Content -Raw -LiteralPath $file.FullName
   $s=$s.Replace('../prototype/memory/disclosure.mjs','./cultivation-remake/lib/memory/disclosure.mjs').Replace('./cultivation-remake/',"../../packs/$kind/cultivation-remake/")
   Set-Content -LiteralPath "$here/$($file.Name)" -Value $s -NoNewline
 }
 $log="$base/logs/modules-$kind.log"
 node --test --test-reporter=spec --test-concurrency=2 "$here/*.test.mjs" *> $log
 if($LASTEXITCODE){$failed+=$kind}
 Get-Content $log|Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'}|Select-Object -First 12
}
if($failed.Length){throw ($failed -join ',')}
