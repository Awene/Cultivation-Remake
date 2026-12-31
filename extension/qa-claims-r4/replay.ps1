# 在本工作树根目录使用 PowerShell 7 和 Node 24。只取历史测试与分类，运行当前工作树产品。
param([string]$Parent='F:\Cultivation-Remake-ReleaseQA')
$ErrorActionPreference='Stop'
$origin='557b5f7be1457785385de0de4270816b812ebfea'
if (-not (Test-Path -LiteralPath 'extension/cultivation-remake/src/battle-claims.mjs')) {throw '请先进入修复分支根目录'}
$root=(Resolve-Path -LiteralPath $Parent).Path
if ([IO.Path]::GetPathRoot($root) -ne 'F:\') {throw '请使用 F 盘隔离目录'}
$work=Join-Path $root ('offline-claims-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
Write-Output $work
$before=@($env:REMAKE_B_PACK,$env:TEMP,$env:TMP)
try {
    $env:TEMP=$work
    $env:TMP=$work
    $env:REMAKE_B_PACK=(Resolve-Path -LiteralPath extension).Path
    git archive --format=tar --output="$work/qa.tar" $origin -- 'extension/qa-gameplay/*.mjs' 'extension/qa-gameplay/r3-results.tsv'
    if ($LASTEXITCODE) {throw '本地没有历史 QA 提交或未读到断言'}
    tar -xf "$work/qa.tar" -C "$work"
    if ($LASTEXITCODE) {throw '无法展开 QA 脚本'}
    foreach ($path in 'extension/cultivation-remake','extension/qa-live','prototype') {
        New-Item -ItemType Junction -Path "$work/$path" -Target (Resolve-Path -LiteralPath $path).Path | Out-Null
    }
    $qa="$work/extension/qa-gameplay"
    $old=@('battle','growth','forge','relics','r1-*','r2-*') | ForEach-Object {"$qa/$_.test.mjs"}
    function Invoke-ClaimsSuite([string]$Name,[string[]]$Files,[int]$Count) {
        $log="$work/$Name.log"
        node --test --test-reporter=spec --test-concurrency=3 @Files > $log 2>&1
        $lines=Get-Content -Encoding utf8 -LiteralPath $log
        if ($lines -notcontains "ℹ tests $Count" -or $lines -notcontains 'ℹ cancelled 0' -or
            $lines -notcontains 'ℹ skipped 0' -or $lines -notcontains 'ℹ todo 0') {throw "未跑全 $Name，请查 $log"}
        $lines | Where-Object {$_ -match '^ℹ (tests|pass|fail|cancelled|skipped|todo) '} | Out-Host
        if ($Name -ne 'r3' -and $lines -notcontains 'ℹ fail 0') {throw "回归失败 $Name"}
    }
    Invoke-ClaimsSuite 'claims' @('extension/r4-claims.test.mjs') 188
    Invoke-ClaimsSuite 'r0-r2' $old 377
    Invoke-ClaimsSuite 'r3' @("$qa/r3-*.test.mjs") 342
    node extension/qa-claims-r4/compare.mjs $work
    if ($LASTEXITCODE) {throw '目标断言仍失败、旧绿项退化或检测结果不完整'}
} finally {
    $env:REMAKE_B_PACK,$env:TEMP,$env:TMP=$before
}
