# Updates the PC (Equicord) versions of QuickChat and QuickCheck from GitHub, then rebuilds Equicord.
# Easiest: double-click update-pc-plugins.bat (next to this file).
# Your current plugin folders are backed up to %TEMP%\pc-plugin-backup before being replaced.

param([string]$EquicordPath = "$HOME\Equicord")

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$plugins = @(
    @{ Repo = "QuickChat";  Folder = "quickChat" },
    @{ Repo = "QuickCheck"; Folder = "quickCheck" }
)

# Fingerprint of a file's text, ignoring Windows vs GitHub line endings (CRLF vs LF).
$sha = [Security.Cryptography.SHA256]::Create()
function Get-TextHash($path) {
    $text = [IO.File]::ReadAllText($path).Replace("`r`n", "`n")
    return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text)))
}

function Get-FolderHashes($dir) {
    $result = @{}
    if (Test-Path $dir) {
        Get-ChildItem $dir -Recurse -File | ForEach-Object {
            $result[$_.FullName.Substring($dir.Length)] = Get-TextHash $_.FullName
        }
    }
    return $result
}

function Test-SameFolder($a, $b) {
    $ha = Get-FolderHashes $a
    $hb = Get-FolderHashes $b
    if ($ha.Count -ne $hb.Count) { return $false }
    foreach ($k in $ha.Keys) { if ($ha[$k] -ne $hb[$k]) { return $false } }
    return $true
}

$userplugins = Join-Path $EquicordPath "src\userplugins"
if (-not (Test-Path $userplugins)) {
    Write-Host "Couldn't find Equicord at $EquicordPath" -ForegroundColor Red
    Write-Host "Run it like this instead:  .\update-pc-plugins.ps1 -EquicordPath 'C:\path\to\Equicord'"
    exit 1
}

$work = Join-Path $env:TEMP "pc-plugin-update"
$backup = Join-Path $env:TEMP "pc-plugin-backup"
if (Test-Path $work) { Remove-Item $work -Recurse -Force }
New-Item -ItemType Directory -Force $work, $backup | Out-Null

$changed = @()
$nativeChanged = $false

foreach ($p in $plugins) {
    Write-Host "Checking $($p.Repo)..."
    $zip = Join-Path $work "$($p.Repo).zip"
    Invoke-WebRequest -UseBasicParsing -Uri "https://codeload.github.com/YogurtEffect/$($p.Repo)/zip/refs/heads/main" -OutFile $zip
    Expand-Archive $zip -DestinationPath $work -Force
    $src = Join-Path $work "$($p.Repo)-main\pc\$($p.Folder)"
    $dest = Join-Path $userplugins $p.Folder
    if (-not (Test-Path $src)) { Write-Host "  $($p.Repo) has no pc\$($p.Folder) folder on GitHub, skipped." -ForegroundColor Yellow; continue }

    if (Test-SameFolder $src $dest) { Write-Host "  already up to date"; continue }

    $oldNative = Join-Path $dest "native.ts"
    $newNative = Join-Path $src "native.ts"
    $oldHash = ""; $newHash = ""
    if (Test-Path $oldNative) { $oldHash = Get-TextHash $oldNative }
    if (Test-Path $newNative) { $newHash = Get-TextHash $newNative }
    if ($oldHash -ne $newHash) { $nativeChanged = $true }

    if (Test-Path $dest) {
        $b = Join-Path $backup $p.Folder
        if (Test-Path $b) { Remove-Item $b -Recurse -Force }
        Copy-Item $dest $b -Recurse
        Remove-Item $dest -Recurse -Force
    }
    Copy-Item $src $dest -Recurse
    Write-Host "  updated" -ForegroundColor Green
    $changed += $p.Repo
}

Remove-Item $work -Recurse -Force

if ($changed.Count -eq 0) {
    Write-Host ""
    Write-Host "Everything is already up to date. Nothing to do." -ForegroundColor Green
    exit 0
}

Write-Host ""
Write-Host "Building Equicord (this takes a few seconds)..."
Push-Location $EquicordPath
try {
    # Hide the build's technical output unless it fails.
    $ErrorActionPreference = "Continue"
    $buildLog = & pnpm.cmd build 2>&1 | Out-String
    $ok = ($LASTEXITCODE -eq 0)
    if (-not $ok) { Write-Host $buildLog }
} finally { Pop-Location }

Write-Host ""
if (-not $ok) {
    Write-Host "The build failed. Your old plugins are saved in $backup" -ForegroundColor Red
    exit 1
}
Write-Host "Updated: $($changed -join ', ')" -ForegroundColor Green
if ($nativeChanged) {
    Write-Host "NEXT: fully quit Discord (right-click the tray icon, Quit), then open it again." -ForegroundColor Cyan
} else {
    Write-Host "NEXT: click on Discord and press Ctrl+R." -ForegroundColor Cyan
}
