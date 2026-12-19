<#
.SYNOPSIS
  SIRAJ Encrypted MongoDB Backup Script (PRD §8.19)
.DESCRIPTION
  Runs mongodump using a dedicated least-privilege Backup Service URI,
  creates a compressed archive, computes a SHA-256 integrity checksum,
  and optionally encrypts the archive using OpenSSL AES-256-CBC (PBKDF2)
  for storage separate from the primary database.
#>
param(
  [string]$MongoBackupUri = $env:MONGODB_BACKUP_URI,
  [string]$OutputDir = "$PSScriptRoot\..\..\backups",
  [string]$Passphrase = $env:BACKUP_ENCRYPTION_PASSPHRASE
)

$ErrorActionPreference = "Stop"

if (-not $MongoBackupUri) {
  Write-Error "MONGODB_BACKUP_URI is required (use dedicated Backup Service DB user, NOT superuser)."
  exit 1
}

if (-not (Get-Command mongodump -ErrorAction SilentlyContinue)) {
  Write-Error "mongodump not found in PATH. Install MongoDB Database Tools or use MongoDB Atlas Continuous Backup (PITR)."
  exit 1
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$ArchivePath = Join-Path $OutputDir "siraj-backup-$Timestamp.archive.gz"

Write-Host "[1/3] Running mongodump to $ArchivePath ..."
mongodump --uri="$MongoBackupUri" --archive="$ArchivePath" --gzip
if ($LASTEXITCODE -ne 0) {
  Write-Error "mongodump failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

$FinalArtifact = $ArchivePath
if ($Passphrase -and (Get-Command openssl -ErrorAction SilentlyContinue)) {
  Write-Host "[2/3] Encrypting archive with AES-256-CBC (PBKDF2) ..."
  $EncryptedPath = "$ArchivePath.enc"
  $env:SIRAJ_BK_PASS = $Passphrase
  openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 -in "$ArchivePath" -out "$EncryptedPath" -pass env:SIRAJ_BK_PASS
  Remove-Item Env:SIRAJ_BK_PASS -ErrorAction SilentlyContinue
  Remove-Item -Force "$ArchivePath"
  $FinalArtifact = $EncryptedPath
} else {
  Write-Warning "[2/3] OpenSSL or BACKUP_ENCRYPTION_PASSPHRASE not set. Ensure destination bucket enforces KMS encryption-at-rest."
}

Write-Host "[3/3] Writing SHA-256 integrity checksum ..."
$Hash = (Get-FileHash -Algorithm SHA256 -Path $FinalArtifact).Hash
"$Hash  $(Split-Path $FinalArtifact -Leaf)" | Out-File -Encoding ascii "$FinalArtifact.sha256"

Write-Host "Backup completed successfully: $FinalArtifact"
Write-Host "SHA-256: $Hash"
