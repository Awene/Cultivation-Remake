param([Parameter(Mandatory)][string]$Run)
$ErrorActionPreference='Stop'
$run=(Resolve-Path $Run).Path
if(!$run.StartsWith('F:\Cultivation-Remake-ReleaseQA\')){throw 'F QA only'}
$co="$run/checkout"
$packs="$run/packs"
$qa="$run/checked"
if(Test-Path $qa){throw 'fresh checkout required'}
New-Item -ItemType Directory -Path "$qa/map" |Out-Null
$refs=@{
 'qa-story'='e865570711f87da00876a85bd3fb751ab87489f3'
 'qa-story-r1'='10b2d4b1de9187929d841e1d429b7235d429095a'
 'qa-story-r2'='07e23b4fdd7607d83ce5c59df1cf077fe7558cc0'
 'qa-story-r3'='45cefd6'
 'qa-gameplay'='557b5f7be1457785385de0de4270816b812ebfea'
 'qa-host-ui'='609b33e'
 'qa-host-ui-r1'='5fa4682'
 'qa-host-ui-r2'='56bb5f4'
 'qa-host-ui-r3'='9194b1c39bc508537395e3747dd608b4dfd78ce4'
}
foreach($e in $refs.GetEnumerator()){
 $k=$e.Key
 $full=git rev-parse $e.Value
 if($LASTEXITCODE){throw $k}
 $files=@(git ls-tree -r --name-only $full "extension/$k" |Where-Object{$_ -like '*.mjs' -or $_ -like '*/live.json' -or $_ -like '*/r3-results.tsv'})
 if(!$files){throw $k}
 git -c core.autocrlf=false archive --format=tar --output="$run/$k.tar" $full -- $files
 if($LASTEXITCODE){throw $k}
 tar -xf "$run/$k.tar" -C $qa
 if($LASTEXITCODE){throw $k}
 Write-Output "$k $full $($files.Length)"
}
Copy-Item -LiteralPath "$co/map/node_modules" -Destination "$qa/map" -Recurse
foreach($p in 'extension/qa-live','extension/qa-rc-ui-r2','extension/qa-rc-ui-r3','extension/qa-rc-ui-r4','extension/check-onboarding.mjs','prototype/p0/meow.mjs','reference/Normal/Meowssiah-2.1.9-3.json','extension/action-scope.test.mjs','extension/gu-events.test.mjs','extension/gu-intent.test.mjs','extension/entry-import.test.mjs','extension/visibility-r4.test.mjs','extension/r4-claims.test.mjs','extension/r4-disclosure.test.mjs'){
 $dest=Split-Path "$qa/$p"
 if(!(Test-Path $dest)){New-Item -ItemType Directory -Path $dest|Out-Null}
 Copy-Item -LiteralPath "$co/$p" -Destination $dest -Recurse
}
Copy-Item -LiteralPath "$co/extension/qa-claims-r4/story.mjs" -Destination "$qa/extension/qa-story-r3/r4-disclosure.mjs"
Copy-Item -LiteralPath "$packs/tt/cultivation-remake" -Destination "$qa/extension" -Recurse
$art='extension/art/雪谷三式/画稿'
New-Item -ItemType Directory -Path "$qa/$art"|Out-Null
Copy-Item -LiteralPath "$co/$art/玉阙.png" -Destination "$qa/$art"
foreach($p in 'npc','memory'){
 Copy-Item -LiteralPath "$qa/extension/cultivation-remake/lib/$p" -Destination "$qa/prototype" -Recurse
}
