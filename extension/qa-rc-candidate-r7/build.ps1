param([Parameter(Mandatory)][string]$Run,[Parameter(Mandatory)][string]$Dependencies)
$ErrorActionPreference='Stop'
$runRoot=[IO.Path]::GetFullPath($Run)
if(!$runRoot.StartsWith('F:\Cultivation-Remake-ReleaseQA\candidate-r7-') -or (Test-Path -LiteralPath $runRoot)){throw 'fresh F candidate directory required'}
$co="$runRoot/checkout"
$log="$runRoot/logs"
$packs="$runRoot/packs"
$code='5ce254d714197b405e6234c0445d1e58bd292199'
$mods=(Resolve-Path -LiteralPath $Dependencies).Path
$env:TEMP=$env:TMP="$runRoot/tmp"
$env:REMAKE_ESBUILD="$co/map/node_modules/esbuild"
$env:NODE_PATH="$co/map/node_modules"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=$env:REMAKE_B_PACK=$env:REMAKE_B_FIXTURES=''
New-Item -ItemType Directory -Path $log,$packs,"$runRoot/tmp" |Out-Null
git worktree add -q --detach $co $code
if($LASTEXITCODE){throw 'checkout'}
Set-Location $co
if((git rev-parse HEAD) -ne $code -or (git status --porcelain)){throw 'source'}
Copy-Item -LiteralPath $mods -Destination "$co/map" -Recurse
node extension/build-folio.mjs --check
if($LASTEXITCODE){throw 'folio'}
node extension/build-control.mjs
if($LASTEXITCODE){throw 'control'}
node extension/art/控制面板/生成底稿.mjs
if($LASTEXITCODE){throw 'art'}
$lib='extension/cultivation-remake/ui/control/library.mjs'
if((git hash-object $lib) -eq (git rev-parse ":$lib")){git -c core.safecrlf=false add -- $lib}
if(git status --porcelain){throw 'generated files differ'}
foreach($kind in 'tt','regular','full'){
  $opt=@()
  if($kind -eq 'tt'){$opt=@('--split-art')}
  if($kind -eq 'full'){$opt=@('--full-map')}
  node extension/pack-tt.mjs "$packs/$kind" @opt *> "$log/pack-$kind.log"
  if($LASTEXITCODE){Get-Content "$log/pack-$kind.log" -Tail 8;throw $kind}
  Get-Content "$log/pack-$kind.log" -Tail 1
}
node extension/qa-rc-core-r7/prepare.mjs $runRoot $code *> "$log/prepCore.log"
if($LASTEXITCODE){Get-Content "$log/prepCore.log" -Tail 12;throw 'core prep'}
node "$PSScriptRoot/packs.mjs" $runRoot create
if($LASTEXITCODE){throw 'manifest'}
node "$PSScriptRoot/packs.mjs" $runRoot
if($LASTEXITCODE){throw 'different bytes than pinned release'}
