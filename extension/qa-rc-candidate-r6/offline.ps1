# Rebuild from the runtime commit and run fixed-response checks. Does not open TauriTavern.
param([Parameter(Mandatory)][string]$Dependencies,[Parameter(Mandatory)][string]$R3)
$ErrorActionPreference='Stop'
$area='F:/Cultivation-Remake-ReleaseQA'
$run="$area/candidate-r6-repeat-"+[guid]::NewGuid().ToString('N')
$co="$run/checkout"
$rd=$PSScriptRoot
$packs="$run/packs"
$log="$run/logs"
$mods=(Resolve-Path -LiteralPath $Dependencies).Path
$R3=(Resolve-Path -LiteralPath $R3).Path

$code=(Get-Content "$rd/packages.json" -Raw|ConvertFrom-Json).runtime
$env:TEMP="$run/tmp"
$env:TMP=$env:TEMP
$env:REMAKE_ESBUILD="$co/map/node_modules/esbuild"
$env:NODE_PATH="$co/map/node_modules"
$env:DEEPSEEK_API_KEY=''
$env:GEMINI_API_KEY=''
$env:OPENROUTER_API_KEY=''
$env:REMAKE_B_PACK=''
Write-Output "QA root $run"
Push-Location "$rd/../.."
try{
if(Test-Path -LiteralPath $run){throw 'existing directory'}
New-Item -ItemType Directory -Path $run,"$run/tmp",$log,$packs|Out-Null
git worktree add --detach -q $co $code
if($LASTEXITCODE){throw 'checkout'}
Set-Location $co
if((git rev-parse HEAD) -ne $code -or (git status --porcelain)){throw 'source'}
Copy-Item -LiteralPath $mods -Destination "$co/map" -Recurse
node extension/build-control.mjs
if($LASTEXITCODE){throw 'control'}
node extension/art/控制面板/生成底稿.mjs
if($LASTEXITCODE){throw 'art'}
# On a CRLF checkout the generated control library is LF. Refresh only when it is already byte-identical to the index.
$lib='extension/cultivation-remake/ui/control/library.mjs'
if((git hash-object $lib) -eq (git rev-parse ":$lib")){git -c core.safecrlf=false add -- $lib}
git diff --ignore-cr-at-eol --exit-code --stat
if($LASTEXITCODE){throw 'prep changed'}
foreach($kind in 'tt','regular','full'){
  $opt=@()
  if($kind -eq 'tt'){$opt=@('--split-art')}
  if($kind -eq 'full'){$opt=@('--full-map')}
  node extension/pack-tt.mjs "$packs/$kind" @opt *> "$log/pack-$kind.log"
  if($LASTEXITCODE){Get-Content "$log/pack-$kind.log" -Tail 12;throw "pack $kind"}
  Get-Content "$log/pack-$kind.log" -Tail 1
}
node extension/qa-rc-core-r6/prepare.mjs $run $code > "$log/prepCore.log"
if($LASTEXITCODE){throw 'core-prep'}
Get-Content "$log/prepCore.log" -First 17
node "$rd/packs.mjs" $run create
if($LASTEXITCODE){throw 'manifest creation'}
node "$rd/packs.mjs" $run
if($LASTEXITCODE){throw 'manifest mismatch'}
Set-Location $co;if(!(Test-Path 'extension/art/控制面板/本地底稿.js')){throw 'missing art'}
node .agents/skills/remake-integration/scripts/check-docs.mjs
if($LASTEXITCODE){throw 'documentation check'}
node .agents/skills/remake-integration/scripts/check-mirrors.mjs
if($LASTEXITCODE){throw 'mirror check'}
node --test --test-reporter=spec 'extension/art/控制面板/试阅.test.mjs' *> "$log/preview.log"
if($LASTEXITCODE){throw 'preview tests'}
node --test --test-concurrency=3 --test-reporter=spec "extension/art/**/*.test.mjs" "extension/*.test.mjs" "extension/qa-live/*.test.mjs" "prototype/**/*.test.mjs" > "$log/all.log" 2>&1
Get-Content "$log/all.log"|Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'}|Select-Object -First 23
Set-Location $co
$d5='7d14483fbf91a703960a680b1985642cc0bef259'
$env:REMAKE_B_PACK="$packs/regular"
$env:REMAKE_B_FIXTURES="$run/offline/extension/qa-gameplay"
$b="$run/offline/extension/qa-gameplay-r5"
foreach($n in 'negative','retarget'){node "$b/$n.mjs" > "$run/$n.json" 2> "$log/$n.log";Write-Output "$n $LASTEXITCODE";Get-Content "$log/$n.log" -Tail 5}
node "$b/controls.mjs" "$run/controls.json" *> "$log/controls.log";Get-Content "$log/controls.log" -Tail 6
node --test-reporter=spec extension/qa-rc-core-r6/replay.mjs *> "$log/core23.log";Get-Content "$log/core23.log" -Tail 14

# R5 原断言会在 spar2 处退出。verify.mjs 要求检查原始差异。
node "$b/replay.mjs" *> "$log/original-b5.log"
Get-Content "$log/original-b5.log" -First 12
node "$rd/history.mjs" $run
if($LASTEXITCODE){throw 'R5 command and social'}
$env:REMAKE_B_PACK='';$env:REMAKE_B_FIXTURES=''
$q="$run/offline/extension";node "$q/qa-persistence-r4/prepare.mjs" "$run/persistence" "$packs/tt" *> "$log/d5-prep.log"
if($LASTEXITCODE){Get-Content "$log/d5-prep.log" -Tail 18;throw 'd5prep'}
git archive --format=tar --output="$run/d5.tar" $d5 -- extension/qa-persistence-r5/cases.mjs;tar -xf "$run/d5.tar" -C $run
Copy-Item -LiteralPath "$q/qa-persistence-r4/prepare.mjs","$q/qa-persistence-r4/support.mjs" -Destination "$run/persistence"
New-Item -ItemType Directory "$run/qa-rc-candidate-r4"|Out-Null
Copy-Item "$q/qa-rc-candidate-r4/packages.json" "$run/qa-rc-candidate-r4"
node --test-reporter=spec "$run/extension/qa-persistence-r5/cases.mjs" "$run/persistence" tt *> "$log/d5.log";Get-Content "$log/d5.log" -Tail 17
$h="$run/historical";New-Item -ItemType Directory "$h/logs","$h/tmp"|Out-Null;New-Item -ItemType Junction -Path "$h/packs" -Target $packs|Out-Null;node extension/qa-rc-disclosure-r5/prepare.mjs $h *> "$log/kprep.log";if($LASTEXITCODE){Get-Content "$log/kprep.log" -Tail 17;throw 'kprep'}
Set-Location "$h/tests-tt";node extension/qa-story-r3/r4-disclosure.mjs *> "$log/k.log";Get-Content "$log/k.log" -Tail 10
node extension/qa-story-r3/audit.mjs "$h/audit.json" *> "$log/kaudit.log";Get-Content "$log/kaudit.log" -Tail 12
Set-Location $co
node extension/qa-rc-candidate-r4/prep-fixtures.mjs $run $R3 *> "$log/legacyprep.log";if($LASTEXITCODE){Get-Content "$log/legacyprep.log" -Tail 10;throw 'legacy'}
node --test-reporter=tap "$run/audit/extension/qa-persistence-r1/tt-fixtures.mjs" $run tt *> "$log/life-fixture.log";Get-Content "$log/life-fixture.log" -Tail 12;if($LASTEXITCODE){throw 'life'}
$root="$run/vis";New-Item -ItemType Directory $root|Out-Null;New-Item -ItemType Junction -Path "$root/packs" -Target $packs|Out-Null
node extension/qa-rc-visibility-r6/prepare.mjs $root
if($LASTEXITCODE){throw 'package mismatch'}
foreach($k in 'tt','regular','full'){
  $p=Join-Path $root "run-$k"
  Push-Location $p
  try{
    node --test --test-concurrency=2 --test-reporter=spec 'extension/*.test.mjs' *> "$root/$k.unit.log"
    $testCode=$LASTEXITCODE
    Get-Content -Encoding utf8 "$root/$k.unit.log" | Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'} | Select-Object -First 18
    if($testCode){throw "$k unit"}
    node extension/qa-story-r5/fixed.mjs "$p/fixed.json" *> "$root/$k.fixed.log"
    $fixed=$LASTEXITCODE
    if($fixed -notin @(0,1) -or !(Test-Path -LiteralPath "$p/fixed.json")){throw "$k fixed"}
    node extension/qa-story-r5/replay.mjs "$p/original.json" *> "$root/$k.original.log"
    $old=$LASTEXITCODE
    if($old -ne 1 -or !(Select-String -Path "$root/$k.original.log" -Pattern 'AssertionError.*ds-ring')){throw "$k unchanged replay assertion"}
    Write-Output "$k original fixed exit $fixed / replay exit $old"
    node extension/qa-rc-visibility-r6/compare.mjs $p
    if($LASTEXITCODE){throw "$k replay"}
  }finally{Pop-Location}
}
Set-Location $co
foreach($kind in 'tt','regular','full'){
 $dir="$run/vis/run-$kind/extension"
 Copy-Item -LiteralPath 'extension/event-assertions.test.mjs' -Destination $dir
 node --test --test-reporter=spec "$dir/event-assertions.test.mjs" *> "$log/event-$kind.log"
 Get-Content "$log/event-$kind.log" -Tail 8
 if($LASTEXITCODE){throw "events in $kind"}
}
foreach($k in 'regular','tt','full'){node "$rd/joint.mjs" $run $k *> "$log/joint-$k.log";if($LASTEXITCODE){Get-Content "$log/joint-$k.log" -Tail 20;throw $k};Get-Content "$log/joint-$k.log" -Tail 2}
& "$co/extension/qa-rc-candidate-r4/prepare.ps1" -Run $run *> "$log/prep.log"
Push-Location "$run/checked"
try{
 node --test --test-concurrency=1 --test-reporter=tap "extension/*.test.mjs" *> "$log/combined2.log"
 Get-Content "$log/combined2.log" -Tail 9
}finally{Pop-Location}
$scripts=@('qa-host-ui/entry-cases','qa-host-ui-r1/entry-races','qa-rc-ui-r2/receipts','qa-host-ui-r2/entry-variants','qa-host-ui-r3/entry-stress','qa-host-ui-r3/entry-stress','qa-rc-ui-r4/interleaved')
Push-Location "$run/checked"
try{
 foreach($name in 'tt','regular','full'){
  for($i=0;$i -lt $scripts.Count;$i++){
   $params=@()
   if($i -eq 5){$params=@('--burst')}
   $job=$scripts[$i];$p="$log/C-$name-$i.log"
   if(Test-Path $p){throw "exists $p"}
   node "extension/$job.mjs" "$packs/$name" @params *> $p
   "$name $i $LASTEXITCODE" | Tee-Object -FilePath "$log/Cstatus.log" -Append
  }
 }
}finally{Pop-Location}
node "$rd/verify.mjs" $run offline
if($LASTEXITCODE){throw 'review test logs'}
}finally{Pop-Location}
