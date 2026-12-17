param(
    [switch]$Remove,
    [switch]$Status
)

$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'Cultivation-Remake\P0'
$path = Join-Path $folder 'deepseek.dpapi'

if ($Remove) {
    if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    Write-Host 'Local test key removed.'
    return
}
if ($Status) {
    if (Test-Path -LiteralPath $path) { Write-Host 'Local test key present.' }
    else { Write-Host 'No local test key.' }
    return
}

Write-Host 'For https://api.deepseek.com only. Stored with Windows DPAPI for this account.'
$secret = Read-Host 'DeepSeek API key (hidden, Enter cancels if empty)' -AsSecureString
try {
    if (!$secret -or !$secret.Length) { Write-Host 'Cancelled.'; return }
    $cipher = ConvertFrom-SecureString -SecureString $secret
    [void][IO.Directory]::CreateDirectory($folder)
    [IO.File]::WriteAllText($path, $cipher, [Text.Encoding]::ASCII)
    Write-Host 'Saved. No API request was made.'
} finally {
    if ($secret) { $secret.Dispose() }
}
