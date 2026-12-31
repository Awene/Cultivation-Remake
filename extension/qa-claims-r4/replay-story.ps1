# 在修复分支根目录运行。只取已提交的离线固定回包及合成宿主，不读取连接或玩家存档。
param([string]$Parent='F:\Cultivation-Remake-ReleaseQA',[switch]$History)
$ErrorActionPreference='Stop'
$origin='45cefd6af019452a65d02a52e9d583244127f05f'
$root=(Resolve-Path -LiteralPath $Parent).Path
if ([IO.Path]::GetPathRoot($root) -ne 'F:\') {throw '请使用 F 盘隔离目录'}
$work=Join-Path $root ('offline-story-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work|Out-Null
Write-Output $work
$before=@($env:TEMP,$env:TMP)
function Expand-ClaimsFixtures([string]$Id,[string]$Label,[string[]]$Files){
    git archive --format=tar --output="$work/$Label.tar" $Id -- @Files
    if($LASTEXITCODE){throw "未读到本地 $Label 断言"}
    tar -xf "$work/$Label.tar" -C $work
    if($LASTEXITCODE){throw "展开 $Label 失败"}
}
try{
    $env:TEMP=$work
    $env:TMP=$work
    Expand-ClaimsFixtures $origin 'a3' @('extension/qa-story-r3/people.mjs','extension/qa-story-r3/host.mjs','extension/qa-live')
    foreach($path in 'extension/cultivation-remake','prototype','reference'){
        New-Item -ItemType Junction -Path "$work/$path" -Target (Resolve-Path -LiteralPath $path).Path|Out-Null
    }
    Copy-Item -LiteralPath 'extension/qa-claims-r4/story.mjs' -Destination "$work/extension/qa-story-r3/r4-disclosure.mjs"
    if($History){
        $meta=Get-Content extension/qa-rc-candidate-r3/verification.json -Raw|ConvertFrom-Json
        foreach($group in 'qa-story','qa-story-r1','qa-story-r2'){
            $hash=$meta.inputs.$group
            $files=git ls-tree --name-only ($hash+':extension/'+$group) | Where-Object {
                $_ -like '*.test.mjs' -or $_ -in @('turn.mjs','budget.mjs','mask.mjs')
            } | ForEach-Object {"extension/$group/$_"}
            Expand-ClaimsFixtures $hash $group $files
        }
    }
    Push-Location -LiteralPath $work
    try {
        node extension/qa-story-r3/r4-disclosure.mjs
        if($LASTEXITCODE){throw 'A 组知情验证差异'}
        if($History){
            node --test --test-reporter=spec --test-concurrency=2 "extension/qa-story/*.test.mjs" "extension/qa-story-r1/*.test.mjs" "extension/qa-story-r2/*.test.mjs" > history.log 2>&1
            if($LASTEXITCODE -or (Get-Content history.log -Encoding utf8) -notcontains 'ℹ pass 629'){throw '请核对 history.log'}
            Get-Content history.log -Tail 8
        }
    } finally {Pop-Location}
} finally {
    $env:TEMP,$env:TMP=$before
}
