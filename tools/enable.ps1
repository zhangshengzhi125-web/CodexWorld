[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$Root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$Catalog='island-community'
$Plugin="codex-world@$Catalog"
$Cli=(Get-Command 'codex.exe' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source)
if (!$Cli) {
 $Location=Get-AppxPackage -Name 'OpenAI.Codex' | Select-Object -First 1 -ExpandProperty InstallLocation
 if ($Location) {$Cli=Join-Path $Location 'app\resources\codex.exe'}
}
if (!$Cli -or !(Test-Path -LiteralPath $Cli -PathType Leaf)) {throw 'The Codex app or CLI is required.'}
function Invoke-IslandCli([string[]]$Parameters) {
 $lines=& $Cli @Parameters
 if ($LASTEXITCODE -ne 0) {throw "Codex plugin command failed: $Parameters"}
 return ($lines -join [Environment]::NewLine) | ConvertFrom-Json
}
$catalogList=Invoke-IslandCli -Parameters @('plugin','marketplace','list','--json')
$existing=$catalogList.marketplaces | Where-Object {$_.name -eq $Catalog}
if ($existing) {
 if ($existing.root.Replace('\\?\','').TrimEnd('\') -ne $Root.TrimEnd('\')) {throw 'Marketplace name collision. No change made.'}
} else {
 $null=Invoke-IslandCli -Parameters @('plugin','marketplace','add',$Root,'--json')
}
$SourcePath=Join-Path $Root 'plugins\codex-world'
$ExpectedVersion=(Get-Content -LiteralPath "$SourcePath\plugin.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
$ConfigRoot=if($env:CODEX_HOME){$env:CODEX_HOME}else{Join-Path $env:USERPROFILE '.codex'}
$CacheRoot=Join-Path $ConfigRoot "plugins\cache\$Catalog\codex-world\$ExpectedVersion"
function Test-IslandFiles([string]$Cache) {
 if (!$Cache -or !(Test-Path -LiteralPath $Cache -PathType Container)) {return $false}
 foreach ($f in Get-ChildItem -LiteralPath $SourcePath -Recurse -File -Force) {
  $dest=Join-Path $Cache $f.FullName.Substring($SourcePath.Length+1)
  if (!(Test-Path -LiteralPath $dest) -or (Get-FileHash -LiteralPath $dest).Hash -ne (Get-FileHash -LiteralPath $f.FullName).Hash) {return $false}
 }
 return $true
}
function Test-IslandEnabled {
 $state=Invoke-IslandCli -Parameters @('plugin','list','--marketplace',$Catalog,'--json')
 return [bool]($state.installed | Where-Object {$_.pluginId -eq $Plugin -and $_.enabled -and $_.version -eq $ExpectedVersion})
}
if (!((Test-IslandEnabled) -and (Test-IslandFiles $CacheRoot))) {
 $installed=Invoke-IslandCli -Parameters @('plugin','add',$Plugin,'--json')
 $CacheRoot=$installed.installedPath
}
if (!(Test-IslandEnabled)) {throw 'Plugin not enabled.'}
if (!(Test-IslandFiles $CacheRoot)) {throw 'Plugin cache differs from the source files.'}
Write-Host "Enabled and checked: $Plugin v$ExpectedVersion"
Write-Host $CacheRoot
