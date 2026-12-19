#!/usr/bin/env bash
# SIRAJ Encrypted MongoDB Backup Script (PRD §8.19)
set -euo pipefail

MONGO_BACKUP_URI="${MONGODB_BACKUP_URI:-}"
OUTPUT_DIR="${1:-$(dirname "$0")/../../backups}"
PASSPHRASE="${BACKUP_ENCRYPTION_PASSPHRASE:-}"

if [[ -z "$MONGO_BACKUP_URI" ]]; then
  echo "ERROR: MONGODB_BACKUP_URI is required (use dedicated Backup Service DB user)." >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"
TIMESTAMP="$(date -u +%Y%m%d-%H%M%S)"
ARCHIVE_PATH="${OUTPUT_DIR}/siraj-backup-${TIMESTAMP}.archive.gz"

echo "[1/3] Running mongodump..."
mongodump --uri="$MONGO_BACKUP_URI" --archive="$ARCHIVE_PATH" --gzip

FINAL_ARTIFACT="$ARCHIVE_PATH"
if [[ -n "$PASSPHRASE" ]] && command -v openssl >/dev/null 2>&1; then
  echo "[2/3] Encrypting archive with AES-256-CBC (PBKDF2)..."
  ENCRYPTED_PATH="${ARCHIVE_PATH}.enc"
  SIRAJ_BK_PASS="$PASSPHRASE" openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 \
    -in "$ARCHIVE_PATH" -out "$ENCRYPTED_PATH" -pass env:SIRAJ_BK_PASS
  rm -f "$ARCHIVE_PATH"
  FINAL_ARTIFACT="$ENCRYPTED_PATH"
fi

echo "[3/3] Generating SHA-256 manifest..."
sha256sum "$FINAL_ARTIFACT" > "${FINAL_ARTIFACT}.sha256"
echo "Backup complete: $FINAL_ARTIFACT"
