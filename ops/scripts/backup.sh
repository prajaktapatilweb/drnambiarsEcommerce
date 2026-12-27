#!/usr/bin/env bash
# Encrypted Off-VPS Backup Script for DrNambiarECommerce
# Backs up MongoDB (mongodump) + sanitized WebP uploads directory, encrypts with
# AES-256-CBC (PBKDF2), syncs off-VPS via rclone or scp, and rotates old local backups.
#
# Required env vars (load from a root/operator-only env file, never commit secrets):
#   MONGODB_URI            MongoDB connection string (auth enabled, 127.0.0.1)
#   UPLOAD_DIR             Path to WebP uploads directory (default: /var/www/drnambiars/uploads)
#   BACKUP_DIR             Local staging dir for encrypted archives (default: /var/backups/drnambiars)
#   BACKUP_PASSPHRASE      Strong encryption passphrase (stored safely off-VPS as well!)
#   BACKUP_RETENTION_DAYS  Local retention window in days (default: 30)
#
# Optional off-VPS copy (configure ONE):
#   RCLONE_REMOTE          e.g. "b2:drnambiar-backups" or "s3:drnambiar-backups"
#   OFFSITE_SCP_TARGET     e.g. "backupuser@backup-host:/srv/backups/drnambiars"
#   OFFSITE_SSH_KEY        Optional SSH key path for scp

set -euo pipefail

UPLOAD_DIR="${UPLOAD_DIR:-/var/www/drnambiars/uploads}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/drnambiars}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

if [ -z "${MONGODB_URI:-}" ]; then
  echo "[backup] ERROR: MONGODB_URI is required." >&2
  exit 1
fi
if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "[backup] ERROR: BACKUP_PASSPHRASE is required." >&2
  exit 1
fi

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK_DIR="$(mktemp -d)"
ARCHIVE_NAME="drnambiars-backup-${TIMESTAMP}.tar.gz"
ENC_PATH="${BACKUP_DIR}/${ARCHIVE_NAME}.enc"
SHA_PATH="${ENC_PATH}.sha256"

cleanup() {
  rm -rf "${WORK_DIR}"
}
trap cleanup EXIT

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[backup] Running mongodump..."
mongodump --uri="${MONGODB_URI}" --out="${WORK_DIR}/mongodb" --quiet

echo "[backup] Archiving uploads directory (${UPLOAD_DIR})..."
if [ -d "${UPLOAD_DIR}" ]; then
  cp -a "${UPLOAD_DIR}" "${WORK_DIR}/uploads"
else
  echo "[backup] WARN: UPLOAD_DIR not found (${UPLOAD_DIR}); creating empty marker."
  mkdir -p "${WORK_DIR}/uploads"
fi

echo "[backup] Packaging and encrypting backup bundle..."
tar -C "${WORK_DIR}" -czf - mongodb uploads \
  | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 \
      -pass env:BACKUP_PASSPHRASE \
      -out "${ENC_PATH}"

chmod 600 "${ENC_PATH}"
sha256sum "${ENC_PATH}" > "${SHA_PATH}"
chmod 600 "${SHA_PATH}"

echo "[backup] Created encrypted archive: ${ENC_PATH}"

# Sync copy off the VPS
if [ -n "${RCLONE_REMOTE:-}" ]; then
  echo "[backup] Syncing to rclone remote: ${RCLONE_REMOTE}"
  rclone copy "${ENC_PATH}" "${RCLONE_REMOTE}/"
  rclone copy "${SHA_PATH}" "${RCLONE_REMOTE}/"
elif [ -n "${OFFSITE_SCP_TARGET:-}" ]; then
  echo "[backup] Copying off-VPS via scp to: ${OFFSITE_SCP_TARGET}"
  SCP_ARGS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new)
  if [ -n "${OFFSITE_SSH_KEY:-}" ]; then
    SCP_ARGS+=(-i "${OFFSITE_SSH_KEY}")
  fi
  scp "${SCP_ARGS[@]}" "${ENC_PATH}" "${SHA_PATH}" "${OFFSITE_SCP_TARGET}/"
else
  echo "[backup] WARN: Neither RCLONE_REMOTE nor OFFSITE_SCP_TARGET is set. Copy remains local only!" >&2
fi

# Rotate expired local encrypted backups
echo "[backup] Pruning local backups older than ${BACKUP_RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name "drnambiars-backup-*.tar.gz.enc" -o -name "drnambiars-backup-*.tar.gz.enc.sha256" \) -mtime +"${BACKUP_RETENTION_DAYS}" -delete

echo "[backup] Completed successfully at $(date -u +%Y-%m-%dT%H:%M:%SZ)."
