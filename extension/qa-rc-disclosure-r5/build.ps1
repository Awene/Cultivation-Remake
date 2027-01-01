param([Parameter(Mandatory)][string]$Root)
$ErrorActionPreference='Stop'
if ((Test-Path -LiteralPath $Root) -or ![IO.Path]::IsPathFullyQualified($Root)) {throw '指定全新绝对路径'}
$q='extension/qa-rc-disclosure-r5'
New-Item -ItemType Directory -Path "$Root/tmp","$Root/logs" |Out-Null
$env:TEMP=$env:TMP="$Root/tmp"
$env:DEEPSEEK_API_KEY=$env:GEMINI_API_KEY=$env:OPENROUTER_API_KEY=''
foreach($p in 'tt','regular','full'){
  $opt=@()
  if($p -eq 'tt'){$opt=@('--split-art')}
  if($p -eq 'full'){$opt=@('--full-map')}
  node extension/pack-tt.mjs "$Root/packs/$p" @opt *> "$Root/logs/build-$p.log"
  if($LASTEXITCODE){throw "build $p"}
}
node "$q/prepare.mjs" $Root
if($LASTEXITCODE){throw 'fixtures'}
