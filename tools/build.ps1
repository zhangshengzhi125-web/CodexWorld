$ErrorActionPreference='Stop'
$base = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath "$PSScriptRoot\island.ico")) { & "$PSScriptRoot\icon.ps1" }
& $compiler /nologo /optimize+ /warnaserror+ /target:winexe /platform:x64 /codepage:65001 /r:System.Windows.Forms.dll "/win32icon:$PSScriptRoot\island.ico" "/out:$base\CodexWorld.exe" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE) {throw 'Could not build the desktop launcher.'}
