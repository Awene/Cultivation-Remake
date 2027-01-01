# Start from a fresh test directory. No native host or external model in this script.
param([Parameter(Mandatory)][string]$Dependencies,[Parameter(Mandatory)][string]$R3,[Parameter(Mandatory)][string]$D3Inputs)
$ErrorActionPreference='Stop'
$area='F:/Cultivation-Remake-ReleaseQA'
$code='a2b8751e59fe0431f26a91fe458860c4808a418d'
$run="$area/candidate-r4-repeat-"+[guid]::NewGuid().ToString('N')
$co="$run/checkout"
$rd=$PSScriptRoot
$packs="$run/packs"
$log="$run/logs"
if(Test-Path $run){throw 'fresh directory required'}
New-Item -ItemType Directory -Path "$run/tmp",$packs,$log |Out-Null
$env:TEMP="$run/tmp"
$env:TMP=$env:TEMP
$env:REMAKE_ESBUILD="$co/map/node_modules/esbuild"
$env:NODE_PATH="$co/map/node_modules"
$env:REMAKE_B_PACK=''
$env:DEEPSEEK_API_KEY=''
$env:GEMINI_API_KEY=''
$env:OPENROUTER_API_KEY=''
Write-Output "QA root $run"
git worktree add -q --detach $co $code
if($LASTEXITCODE){throw 'checkout'}
Push-Location $co
try{
 if((git rev-parse HEAD) -ne $code -or (git status --porcelain)){throw 'expected clean runtime'}
 Copy-Item -LiteralPath $Dependencies -Destination "$co/map" -Recurse
 node extension/build-control.mjs
 if($LASTEXITCODE){throw 'build-control'}
 node extension/art/控制面板/生成底稿.mjs
 if($LASTEXITCODE){throw 'esbuild'}
 git diff --ignore-cr-at-eol --exit-code --stat
 if($LASTEXITCODE){throw 'content changed'}
 node --test --test-concurrency=2 --test-reporter=tap "extension/art/**/*.test.mjs" "extension/*.test.mjs" "extension/qa-live/*.test.mjs" "prototype/**/*.test.mjs" *> "$log/all.log"
 foreach($p in 'tt','regular','full'){
   $opt=@()
   if($p -eq 'tt'){$opt=@('--split-art')}
   if($p -eq 'full'){$opt=@('--full-map')}
   node extension/pack-tt.mjs "$packs/$p" @opt *> "$log/pack-$p.log"
   if($LASTEXITCODE){throw "package $p"}
 }
 node "$rd/packs.mjs" $run create
 if($LASTEXITCODE){throw 'create manifests'}
 node "$rd/packs.mjs" $run
 if($LASTEXITCODE){throw 'unexpected package'}
 & "$rd/prepare.ps1" -Run $run *> "$log/prep.log"
 git -c core.autocrlf=false archive --format=tar --output="$run/d3.tar" ee11d51a5d72caa3ffc5fc4237c4167d2811e37a -- extension/qa-persistence-r3
 if($LASTEXITCODE){throw 'D3'}
 tar -xf "$run/d3.tar" -C "$run"
 $d3="$run/extension/qa-persistence-r3"
 node "$rd/prep-fixtures.mjs" $run $R3 *> "$log/Dprep.log"
 if($LASTEXITCODE){throw 'D fixture preparation'}
 node extension/qa-rc-core-r4/prepare.mjs $run tt
 if($LASTEXITCODE){throw 'synthetic revision'}
 foreach($group in 'extra','new','old'){node "$d3/replay.mjs" $run $group *> "$log/D-$group.log"}
 foreach($p in 'tt','regular','full'){
    foreach($g in 'original','points','intent','claims'){
      node --test-reporter=tap "$run/core-r4/$g.mjs" $run $p small *> "$log/$p-repin-$g.log"
    }
 }
 node --test-reporter=tap extension/qa-rc-core-r4/replay.mjs $run tt $d3 $D3Inputs *> "$log/repin-d3.log"
 node --test-reporter=tap "$d3/follow.mjs" $run tt *> "$log/follow.log"
 node --test-reporter=tap "$run/audit/extension/qa-persistence-r1/tt-fixtures.mjs" $run tt *> "$log/life-fixture.log"
 if($LASTEXITCODE){throw 'backup fixture'}
 node "$rd/native-inputs.mjs" $run tt $D3Inputs
 if($LASTEXITCODE){throw 'synthetic samples'}
 Set-Location "$run/checked"
 node --test --test-concurrency=1 --test-reporter=tap "extension/*.test.mjs" *> "$log/combined2.log"
 node extension/qa-story-r3/audit.mjs "$log/A3.json" *> "$log/A3.log"
 node extension/qa-story-r3/r4-disclosure.mjs *> "$log/disclosure.log"
 if($LASTEXITCODE){throw 'disclosure outcomes'}
 node --test --test-concurrency=1 --test-reporter=tap "extension/qa-gameplay/*.test.mjs" *> "$log/B.log"
 node --test --test-concurrency=2 --test-reporter=tap "extension/qa-story/*.test.mjs" "extension/qa-story-r1/*.test.mjs" "extension/qa-story-r2/*.test.mjs" *> "$log/A.log"
 $scripts=@('qa-host-ui/entry-cases','qa-host-ui-r1/entry-races','qa-rc-ui-r2/receipts','qa-host-ui-r2/entry-variants','qa-host-ui-r3/entry-stress','qa-host-ui-r3/entry-stress','qa-rc-ui-r4/interleaved','qa-rc-ui-r3/atlas','check-onboarding')
foreach($name in 'tt','regular','full'){
 for($i=0;$i -lt $scripts.Count;$i++){
   $params=@()
   if($i -eq 5){$params=@('--burst')}
   if($i -eq 8){$params=@('furnace','--shallow')}
   $here=if($i -ge 7){$co}else{"$run/checked"}
   Set-Location $here
   $job=$scripts[$i];$p="$log/C-$name-$i.log"
   if(Test-Path $p){throw "exists $p"}
   node "extension/$job.mjs" "$packs/$name" @params *> $p
   "$name $i $LASTEXITCODE" | Tee-Object -FilePath "$log/Cstatus.log" -Append
 }
}
 node "$rd/offline-check.mjs" $run "$run/offline.json"
 if($LASTEXITCODE){throw 'see logs'}
}finally{Pop-Location}
