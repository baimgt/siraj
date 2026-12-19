<#
.SYNOPSIS
  Generate cryptographically secure random secrets for backend/.env
  and display the local LAN IPv4 address for mobile/.env (Expo Go on physical phone).
#>
$ErrorActionPreference = "Stop"

function New-RandomHex([int]$Bytes) {
  $buf = New-Object byte[] $Bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($buf)
  $rng.Dispose()
  return ([System.BitConverter]::ToString($buf) -replace '-', '').ToLower()
}

$jwtAccess = New-RandomHex 32
$jwtRefresh = New-RandomHex 32
$auditHmac = New-RandomHex 32
$paymentWebhook = New-RandomHex 32
$dataEncKey = New-RandomHex 32

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  SIRAJ -- Cryptographic Secrets Generator (Paste to backend/.env)" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "JWT_ACCESS_SECRET=$jwtAccess"
Write-Host "JWT_REFRESH_SECRET=$jwtRefresh"
Write-Host "AUDIT_HMAC_SECRET=$auditHmac"
Write-Host "PAYMENT_WEBHOOK_SECRET=$paymentWebhook"
Write-Host "DATA_ENCRYPTION_KEY=$dataEncKey"
Write-Host ""

$lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object {
    $_.IPAddress -notlike '127.*' -and
    $_.IPAddress -notlike '169.254.*' -and
    $_.InterfaceAlias -notlike '*vEthernet*' -and
    $_.InterfaceAlias -notlike '*Loopback*'
  } |
  Select-Object -ExpandProperty IPAddress -Unique

Write-Host "=================================================================" -ForegroundColor Green
Write-Host "  IP LAN Laptop Anda (untuk mobile/.env saat run di HP via Wi-Fi)" -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Green
if ($lanIps) {
  foreach ($ip in $lanIps) {
    Write-Host "EXPO_PUBLIC_API_URL=http://${ip}:3000/api"
  }
} else {
  Write-Host "Jalankan 'ipconfig' untuk melihat IPv4 Address Wi-Fi Anda."
}
Write-Host ""
