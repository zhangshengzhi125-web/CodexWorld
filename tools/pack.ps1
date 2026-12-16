[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$Root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$Out=Join-Path $Root 'release'
$null=[System.IO.Directory]::CreateDirectory($Out)
if ((Get-Item -LiteralPath $Out).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Output directory must be local.'}
$Version=(Get-Content -LiteralPath "$Root\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
$PluginVersion=(Get-Content -LiteralPath "$Root\plugins\codex-world\plugin.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ($Version -notmatch '^\d+\.\d+\.\d+$' -or $Version -ne $PluginVersion -or (Get-Item -LiteralPath "$Root\CodexWorld.exe").VersionInfo.FileVersion -ne ($Version+'.0')) {throw 'Version mismatch. Rebuild the launcher first.'}
# Only these source, documentation and artwork files may enter the release.
$Manifest=@('CodexWorld.exe','package.json','README.md','AGENTS.md','.gitignore','.agents/plugins/marketplace.json',
 'docs/illustration.md','docs/verification.md')
$Manifest+= @('doctor.mjs','verify-codex.mjs','build.ps1','enable.ps1','icon.ps1','island.ico','Launcher.cs','pack.ps1','shortcut.ps1') | ForEach-Object {"tools/$_"}
$Manifest+= @('fixture.mjs','archive.test.mjs','bridge.test.mjs','isle.test.mjs','server.test.mjs','world.test.mjs') | ForEach-Object {"tests/$_"}
$Manifest+= @('.codex/environments/environment.toml','tests/panel.test.mjs','tests/panel-ui.mjs')
$Manifest+= @('SKILL.md','agents/openai.yaml','assets/door.css','assets/door.html','assets/door.js','scripts/panel.mjs') | ForEach-Object {".agents/skills/island-panel/$_"}
$Plugin=@('answer.schema.json','mcp.json','mcp.mjs','plugin.json','server.mjs','skills/island-home/SKILL.md')
$Plugin+= @('archive','bridge','cli','config','isle','life','mind','store') | ForEach-Object {"lib/$_.mjs"}
$Plugin+= @('app.js','atlas.js','icons.js','index.html','island.js','pages.js','style.css','boat.svg','islet.png',
  'day.png','dusk.png','night.png','azure-day.png','azure-dusk.png','azure-night.png') | ForEach-Object {"public/$_"}
$Manifest+= $Plugin | ForEach-Object {"plugins/codex-world/$_"}
$Name="CodexWorld-$Version-Windows-x64.zip"
$Dest=Join-Path $Out $Name
$Unique=[Guid]::NewGuid().ToString('N')
$Temp=Join-Path $Out "$Unique.zip.tmp"
$Sources=@{}
foreach ($Path in $Manifest) {
 $Source=[IO.Path]::GetFullPath((Join-Path $Root $Path))
 if (!$Source.StartsWith($Root+'\',[StringComparison]::OrdinalIgnoreCase) -or $Sources.ContainsKey($Path)) {throw "Bad path $Path"}
 $item=Get-Item -LiteralPath $Source -Force
 if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw "Not a source file: $Path"}
 $parent=$item.Directory
 while($parent.FullName -ne $Root){
  if (!$parent -or ($parent.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw "Bad source directory: $Path"}
  $parent=$parent.Parent
 }
 $Sources[$Path]=$Source
}
$archive=[IO.Compression.ZipFile]::Open($Temp,[IO.Compression.ZipArchiveMode]::Create)
try{
 foreach ($Path in ($Manifest|Sort-Object)){
  $null=[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$Sources[$Path],$Path,[IO.Compression.CompressionLevel]::Optimal)
 }
}finally{$archive.Dispose()}
$archive=[IO.Compression.ZipFile]::OpenRead($Temp)
try{
 if ($archive.Entries.Count -ne $Sources.Count){throw 'Unexpected archive size.'}
 foreach($entry in $archive.Entries){
  if (!$Sources.ContainsKey($entry.FullName)) {throw "Unexpected archive entry: $($entry.FullName)"}
  $Stream=$entry.Open()
  try{$Actual=(Get-FileHash -InputStream $Stream -Algorithm SHA256).Hash}finally{$Stream.Dispose()}
  if ($Actual -ne (Get-FileHash -LiteralPath $Sources[$entry.FullName] -Algorithm SHA256).Hash){throw "Digest mismatch: $($entry.FullName)"}
  $Sources.Remove($entry.FullName)
 }
 if ($Sources.Count -ne 0){throw 'Missing archive entries.'}
}finally{$archive.Dispose()}
if((Test-Path -LiteralPath $Dest) -or (Test-Path -LiteralPath "$Dest.sha256")){
 throw "There is already a release of this version. Preserve or relocate it first. Verified archive: $Temp"
}
[IO.File]::Move($Temp,$Dest)
$Digest=(Get-FileHash -LiteralPath $Dest -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$Dest.sha256","$Digest  $Name"+[Environment]::NewLine,[Text.Encoding]::ASCII)
Write-Host "$($Manifest.Count) verified files in $Dest"
Write-Host "SHA256 $Digest"
