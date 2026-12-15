param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$ApiUrl = 'https://api.github.com/repos/kitkungza/antigravity-scifi-periodic-pack/releases/latest'

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "  Antigravity Sci-Fi + Periodic Table Pack — 1-Click Auto Updater" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Read current local version (from Cargo.toml if present)
$CurrentVer = '0.0.0'
$CargoToml = Join-Path $RepoRoot 'Cargo.toml'
if (Test-Path $CargoToml) {
    $m = Select-String -Path $CargoToml -Pattern '^\s*version\s*=\s*"([^"]+)"' | Select-Object -First 1
    if ($m) { $CurrentVer = $m.Matches[0].Groups[1].Value.Trim() }
}
Write-Host "[1/5] Current version: v$CurrentVer" -ForegroundColor Gray

# 2. Fetch latest release metadata from GitHub
Write-Host "[2/5] Checking latest release on GitHub..." -ForegroundColor Cyan
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $headers = @{ 'User-Agent' = 'agy-theme-updater'; 'Accept' = 'application/vnd.github+json' }
    $Release = Invoke-RestMethod -Uri $ApiUrl -Headers $headers -TimeoutSec 20
} catch {
    throw "Failed to check GitHub Releases: $($_.Exception.Message)"
}

$LatestTag = [string]$Release.tag_name
$LatestVer = $LatestTag.TrimStart('v', 'V')
Write-Host "      Latest version:  v$LatestVer ($LatestTag)" -ForegroundColor Green

if (-not $Force -and $CurrentVer -eq $LatestVer) {
    Write-Host ""
    Write-Host "You are already on the latest version (v$CurrentVer)!" -ForegroundColor Green
    Write-Host "Pass -Force to re-download and reinstall anyway." -ForegroundColor Gray
    exit 0
}

$Asset = $Release.assets | Where-Object { $_.name -like '*-win64.zip' } | Select-Object -First 1
if (-not $Asset) {
    throw "No Windows 64-bit asset (*-win64.zip) found in release $LatestTag."
}

# 3. Download & extract new release into temp folder
$TmpRoot = Join-Path $env:TEMP ("agy_pack_update_" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$ZipPath = Join-Path $TmpRoot $Asset.name
$ExtractDir = Join-Path $TmpRoot 'extracted'
New-Item -ItemType Directory -Force -Path $ExtractDir | Out-Null

try {
    Write-Host "[3/5] Downloading $($Asset.name)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $ZipPath -Headers @{ 'User-Agent' = 'agy-theme-updater' } -TimeoutSec 120
    Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

    # Handle single top-level folder inside ZIP
    $SrcRoot = $ExtractDir
    $SubDirs = Get-ChildItem -Path $ExtractDir -Directory
    if ($SubDirs.Count -eq 1 -and (Test-Path (Join-Path $SubDirs[0].FullName 'engine'))) {
        $SrcRoot = $SubDirs[0].FullName
    }

    # 4. Stop running daemon cleanly while preserving theme_config.json & themes/user_media/
    Write-Host "[4/5] Stopping background daemon & applying update (preserving your config & media)..." -ForegroundColor Cyan
    Get-Process agy-theme-daemon -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Milliseconds 600

    $PreserveDirs = @('user_media')
    foreach ($d in @('src', 'engine', 'plugins', 'references', 'scripts', 'tests', 'docs', 'target')) {
        $src = Join-Path $SrcRoot $d
        $dst = Join-Path $RepoRoot $d
        if (Test-Path $src) {
            if (Test-Path $dst) { Remove-Item -Path $dst -Recurse -Force -ErrorAction SilentlyContinue }
            Copy-Item -Path $src -Destination $dst -Recurse -Force
        }
    }

    # Sync themes/ carefully WITHOUT touching themes/user_media/
    $SrcThemes = Join-Path $SrcRoot 'themes'
    $DstThemes = Join-Path $RepoRoot 'themes'
    New-Item -ItemType Directory -Force -Path $DstThemes | Out-Null
    foreach ($item in Get-ChildItem -Path $SrcThemes) {
        if ($PreserveDirs -contains $item.Name) { continue }
        $dstItem = Join-Path $DstThemes $item.Name
        if (Test-Path $dstItem) { Remove-Item -Path $dstItem -Recurse -Force -ErrorAction SilentlyContinue }
        Copy-Item -Path $item.FullName -Destination $dstItem -Recurse -Force
    }

    # Copy root files (NEVER overwrite theme_config.json!)
    foreach ($f in Get-ChildItem -Path $SrcRoot -File) {
        if ($f.Name -ieq 'theme_config.json' -or $f.Name -ieq 'daemon.pid' -or $f.Name -ieq 'daemon.log') {
            continue
        }
        Copy-Item -Path $f.FullName -Destination (Join-Path $RepoRoot $f.Name) -Force
    }

    # 5. Re-run installer to rebuild payload, update Elements Sidecar, and restart daemon
    Write-Host "[5/5] Rebuilding payload & restarting daemon..." -ForegroundColor Cyan
    & (Join-Path $RepoRoot 'scripts\install-all.ps1')
    if ($LASTEXITCODE -ne 0) { throw "Re-installation failed after update." }

    Write-Host ""
    Write-Host "======================================================================" -ForegroundColor Green
    Write-Host "  UPDATED SUCCESSFULLY TO v$LatestVer! (All settings & MP3 preserved)" -ForegroundColor Green
    Write-Host "  อัปเดตเป็น v$LatestVer สำเร็จ! (เก็บการตั้งค่าและไฟล์เพลงเดิมไว้ครบ)" -ForegroundColor Green
    Write-Host "======================================================================" -ForegroundColor Green
} finally {
    if (Test-Path $TmpRoot) {
        Remove-Item -Path $TmpRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
