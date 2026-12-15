[CmdletBinding()]
param([switch]$LocalOnly)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$Label = [string]([char]0x6D77)+[char]0x8FB9+[char]0x5C0F+[char]0x5C4B
$Name = $Label + ' - Codex World Community.lnk'
$ShellPath=Join-Path $Root 'CodexWorld.exe'
$TargetArgs=''
$Icon=Join-Path $Root 'tools\island.ico'
$ws=New-Object -ComObject WScript.Shell
$places=@($Root)
if (!$LocalOnly) {$places += [Environment]::GetFolderPath('DesktopDirectory')}
foreach ($base in $places) {
    $lnk=Join-Path $base $Name
    $sc=$ws.CreateShortcut($lnk)
    if ((Test-Path -LiteralPath $lnk) -and ($sc.TargetPath -ne $ShellPath -or $sc.Arguments -ne $TargetArgs)) {
        throw "Existing shortcut belongs to a different project: $lnk"
    }
    $sc.TargetPath=$ShellPath
    $sc.Arguments=$TargetArgs
    $sc.WorkingDirectory=$Root
    $sc.Description='Codex World'
    $sc.IconLocation=$Icon+',0'
    $sc.WindowStyle=1
    $sc.Save()
    $verify=$ws.CreateShortcut($lnk)
    if ($verify.Arguments -ne $TargetArgs -or $verify.TargetPath -ne $ShellPath) {throw 'Check shortcut failed.'}
    Write-Host $lnk
}
