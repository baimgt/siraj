<#
.SYNOPSIS
  SIRAJ Backup Integrity & Recovery Readiness Verification Script (PRD §8.19 & §15.3)
.DESCRIPTION
  Verifies the latest backup artifact against its SHA-256 manifest, checks RPO freshness,
  and optionally tests decryption (without touching the live production database).
#>
param(
  [string]$BackupDir = "$PSScriptRoot\..\..\backups",
  [int]$MaxAgeHours = 24,
  [string]$Passphrase = $env:BACKUP_ENCRYPTION_PASSPHRASE
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupDir)) {
  Write-Warning "Backup directory not found at $BackupDir. Ensure MongoDB Atlas Continuous Backup (PITR) is active."
  exit 0
}

$Manifests = Get-ChildItem -Path $BackupDir -Filter "*.sha256" | Sort-Object LastWriteTime -Descending
if ($Manifests.Count -eq 0) {
  Write-Error "No .sha256 backup manifests found in $BackupDir."
  exit 1
}

$LatestManifest = $Manifests[0]
$Line = (Get-Content $LatestManifest.FullName -First 1).Trim()
$Parts = $Line -split '\s+'
$ExpectedHash = $Parts[0].ToUpper()
$ArtifactName = $Parts[1]
$ArtifactPath = Join-Path $BackupDir $ArtifactName

if (-not (Test-Path $ArtifactPath)) {
  Write-Error "Backup artifact missing: $ArtifactPath"
  exit 1
}

$ActualHash = (Get-FileHash -Algorithm SHA256 -Path $ArtifactPath).Hash.ToUpper()
if ($ActualHash -ne $ExpectedHash) {
  Write-Error "CRITICAL: SHA-256 mismatch for $ArtifactName! Expected $ExpectedHash, got $ActualHash."
  exit 1
}

$AgeHours = [math]::Round(((Get-Date) - $LatestManifest.LastWriteTime).TotalHours, 2)
Write-Host "[OK] SHA-256 verified for $ArtifactName (Age: $AgeHours hours)"

if ($AgeHours -gt $MaxAgeHours) {
  Write-Warning "Backup age ($AgeHours h) exceeds local check threshold ($MaxAgeHours h). Verify scheduled job & Atlas PITR."
}

if ($ArtifactPath.EndsWith(".enc") -and $Passphrase -and (Get-Command openssl -ErrorAction SilentlyContinue)) {
  $TempOut = [System.IO.Path]::GetTempFileName()
  try {
    $env:SIRAJ_BK_PASS = $Passphrase
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$ArtifactPath" -out "$TempOut" -pass env:SIRAJ_BK_PASS
    Remove-Item Env:SIRAJ_BK_PASS -ErrorAction SilentlyContinue
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Backup decryption dry-run FAILED!"
      exit 1
    }
    Write-Host "[OK] AES-256 decryption dry-run succeeded."
  } finally {
    if (Test-Path $TempOut) { Remove-Item -Force $TempOut }
  }
}

Write-Host "SIRAJ Backup Integrity Check PASSED."
