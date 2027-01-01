# Rebuild from the runtime commit and run fixed-response checks. Does not open TauriTavern.
param([Parameter(Mandatory)][string]$Dependencies,[Parameter(Mandatory)][string]$R3,[Parameter(Mandatory)][string]$D3Inputs)
$ErrorActionPreference='Stop'
$area='F:/Cultivation-Remake-ReleaseQA'
$run="$area/candidate-r5-repeat-"+[guid]::NewGuid().ToString('N')
$co="$run/checkout"
$rd=$PSScriptRoot
$packs="$run/packs"
$log="$run/logs"
$mods=(Resolve-Path -LiteralPath $Dependencies).Path
$R3=(Resolve-Path -LiteralPath $R3).Path
$D3Inputs=(Resolve-Path -LiteralPath $D3Inputs).Path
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
node extension/qa-rc-core-r5/prepare.mjs $run $code > "$log/prepCore.log"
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
node --test --test-reporter=spec 'extension/art/控制面板/试阅.test.mjs' *> "$log/art-preview.log"
if($LASTEXITCODE){throw 'preview tests'}
node --test --test-concurrency=3 --test-reporter=spec "extension/art/**/*.test.mjs" "extension/*.test.mjs" "extension/qa-live/*.test.mjs" "prototype/**/*.test.mjs" > "$log/all.log" 2>&1
Get-Content "$log/all.log"|Where-Object {$_ -match '^✖|^ℹ (pass|fail|tests|skipped|cancelled|duration_ms|todo)'}|Select-Object -First 23
Set-Location $co
$q="$run/offline/extension"; $env:REMAKE_B_PACK="$packs/regular";$env:REMAKE_B_FIXTURES="$q/qa-gameplay"
node "$q/qa-gameplay-r4/intent.mjs" > "$log/intent.log"
node "$q/qa-gameplay-r4/fixed.mjs" > "$run/fixed.ndjson"
node "$q/qa-gameplay-r4/audit.mjs" "$run/fixed.ndjson" > "$log/B4.log"
if($LASTEXITCODE){throw 'B4 audit'}
Get-Content "$log/B4.log"
node --test-reporter=spec extension/qa-rc-core-r5/replay.mjs $run *> "$log/core26.log"
node "$q/qa-persistence-r4/prepare.mjs" "$run/persistence" "$run/packs/tt" *> "$log/D4-prep.log"
node --test-reporter=spec "$q/qa-persistence-r4/cases.mjs" "$run/persistence" tt *> "$log/D4.log"
node --test --test-reporter=spec --test-concurrency=2 "$q/qa-gameplay/*.test.mjs" *> "$log/B719.log"
foreach($kind in 'tt','regular','full'){
 $dest="$run/core-$kind";New-Item -ItemType Directory -Path $dest|Out-Null
 New-Item -ItemType Junction -Path "$dest/cultivation-remake" -Target "$packs/$kind/cultivation-remake" |Out-Null
 Copy-Item -LiteralPath 'extension/action-scope.test.mjs','extension/battle-intent.test.mjs','extension/gu-events.test.mjs' -Destination $dest
 node --test --test-reporter=spec "$dest/*.test.mjs" *> "$log/core-$kind.log"
}
foreach($n in 'core26','D4','B719','core-tt','core-regular','core-full'){"$n";Get-Content "$log/$n.log"|Where-Object {$_ -match '^✖|^ℹ (tests|pass|fail|skipped)'}|Select-Object -First 7}
Set-Location $co
$env:REMAKE_B_PACK=''
$env:REMAKE_B_FIXTURES=''
$area="$run/visibility"
New-Item -ItemType Directory -Path $area |Out-Null
New-Item -ItemType Junction -Path "$area/packs" -Target $packs |Out-Null
$prep=Get-Content extension/qa-rc-visibility-r5/prepare.mjs -Encoding utf8 -Raw
$prep.Replace("'tt',870","'tt',871").Replace("'regular',849","'regular',850").Replace("'full',6244","'full',6245") |Set-Content -Encoding utf8NoBOM "$area/prepare.mjs"
node "$area/prepare.mjs" $area *> "$log/prepA.log"; if($LASTEXITCODE){Get-Content "$log/prepA.log" -First 12;throw 'A prepare'}
foreach($k in 'tt','regular','full'){
 $p="$area/run-$k/extension"
 node --test --test-concurrency=1 --test-reporter=tap "$p/visibility-r4.test.mjs" "$p/visibility-r5.test.mjs" *> "$area/$k.unit.log"
 $opts=@(); if($k -eq 'tt'){$opts=@('--prior')}
 node "$p/qa-rc-visibility-r5/replay.mjs" "$area/$k.json" @opts *> "$log/visibility-$k.log"
 Get-Content "$log/visibility-$k.log"|Select-Object -Last 3
}
Set-Location $co
$area="$run/disclosure"
New-Item -ItemType Directory -Path $area,"$area/logs","$area/tmp" |Out-Null
New-Item -ItemType Junction -Path "$area/packs" -Target $packs |Out-Null
node extension/qa-rc-disclosure-r5/prepare.mjs $area > "$log/prepD.log"
if($LASTEXITCODE){throw 'D prepare'}
foreach($g in 'pack','legacy'){
 pwsh -NoProfile -File extension/qa-rc-disclosure-r5/replay.ps1 -Root $area -Group $g *> "$log/disclosure-$g.log"
 Get-Content "$log/disclosure-$g.log"|Where-Object {$_ -match 'exit=|^# (pass|fail|tests)'}|Select-Object -First 22
}
New-Item -ItemType Directory -Path "$run/hand"|Out-Null
foreach($n in 'tt','regular','full'){New-Item -ItemType Junction -Path "$run/hand/$n" -Target "$packs/$n"|Out-Null}
New-Item -ItemType Junction -Path "$run/hand/extension" -Target "$run/offline/extension"|Out-Null
pwsh -NoProfile -File "$co/extension/qa-rc-handoff-r5/check.ps1" -Run "$run/hand" *> "$log/handoff.log";Get-Content "$log/handoff.log"
Set-Location $co
node extension/qa-rc-candidate-r4/prep-fixtures.mjs $run $R3 *> "$log/legacyprep.log";if($LASTEXITCODE){Get-Content "$log/legacyprep.log" -Tail 10;throw 'legacy'}
node --test-reporter=tap "$run/audit/extension/qa-persistence-r1/tt-fixtures.mjs" $run tt *> "$log/life-fixture.log";Get-Content "$log/life-fixture.log" -Tail 12;if($LASTEXITCODE){throw 'life'}
node "$rd/native-inputs.mjs" $run tt $D3Inputs
if($LASTEXITCODE){throw 'TT fixtures'}
foreach($key in 'regular','tt','full'){
 node "$rd/joint.mjs" $run $key *> "$log/joint-$key.log"
 if($LASTEXITCODE){throw "joint $key"}
}
Set-Location $co
$env:REMAKE_B_PACK=''
$env:REMAKE_B_FIXTURES=''
& "$co/extension/qa-rc-candidate-r4/prepare.ps1" -Run $run *> "$log/prep.log"
Push-Location "$run/checked"
try{
 node --test --test-concurrency=1 --test-reporter=tap "extension/*.test.mjs" *> "$log/combined2.log"
 Get-Content "$log/combined2.log" -Tail 9
}finally{Pop-Location}
git -c core.autocrlf=false archive --format=tar --output="$run/d3.tar" ee11d51a5d72caa3ffc5fc4237c4167d2811e37a -- extension/qa-persistence-r3
if($LASTEXITCODE){throw 'D3'}
tar -xf "$run/d3.tar" -C "$run"
$d3="$run/extension/qa-persistence-r3"
node extension/qa-rc-core-r4/prepare.mjs $run tt
if($LASTEXITCODE){throw 'repin'}
foreach($p in 'tt','regular','full'){
 foreach($g in 'original','points','intent','claims'){
   node --test-reporter=tap "$run/core-r4/$g.mjs" $run $p small *> "$log/$p-repin-$g.log"
   if($LASTEXITCODE){"$p $g";Get-Content "$log/$p-repin-$g.log" -Tail 9}
 }
}
node --test-reporter=tap extension/qa-rc-core-r4/replay.mjs $run tt $d3 $D3Inputs *> "$log/repin-d3.log"
node --test-reporter=tap "$d3/follow.mjs" $run tt *> "$log/follow.log"
foreach($group in 'extra','new','old'){node "$d3/replay.mjs" $run $group *> "$log/D-$group.log"; Get-Content "$log/D-$group.log" |Where-Object {$_ -notmatch ' 0$'}}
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
node "$rd/offline-check.mjs" $run "$run/offline.json"
if($LASTEXITCODE){throw 'inspect recorded test outcomes'}
}finally{Pop-Location}
