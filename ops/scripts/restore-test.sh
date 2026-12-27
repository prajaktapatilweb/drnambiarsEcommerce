#!/usr/bin/env bash
# Encrypted Backup Restore Verification Drill for DrNambiarECommerce
# Decrypts the latest backup bundle into a temporary directory, verifies SHA-256
# checksum (when present), restores MongoDB dump into an isolated test database,
# validates document counts, and cleans up temporary artifacts.
#
# Required env vars:
#   MONGODB_URI            MongoDB URI with permission to write/drop test DB
#   BACKUP_PASSPHRASE      Encryption passphrase matching backup.sh
#
# Optional env vars:
#   BACKUP_DIR             Directory containing encrypted backups (default: /var/backups/drnambiars)
#   BACKUP_FILE            Specific .tar.gz.enc file to test (defaults to latest)
#   RESTORE_TEST_DB        Temporary DB name (default: drnambiar_restore_test)
#   KEEP_RESTORE_DB        Set to "1" to inspect restored DB before manual drop

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/drnambiars}"
RESTORE_TEST_DB="${RESTORE_TEST_DB:-drnambiar_restore_test}"

if [ -z "${MONGODB_URI:-}" ]; then
  echo "[restore-test] ERROR: MONGODB_URI is required." >&2
  exit 1
fi
if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "[restore-test] ERROR: BACKUP_PASSPHRASE is required." >&2
  exit 1
fi

if [ -n "${BACKUP_FILE:-}" ]; then
  TARGET_FILE="${BACKUP_FILE}"
else
  TARGET_FILE="$(ls -1t "${BACKUP_DIR}"/drnambiars-backup-*.tar.gz.enc 2>/dev/null | head -n 1 || true)"
fi

if [ -z "${TARGET_FILE}" ] || [ ! -f "${TARGET_FILE}" ]; then
  echo "[restore-test] ERROR: No encrypted backup file found in ${BACKUP_DIR}." >&2
  exit 1
fi

echo "[restore-test] Testing backup file: ${TARGET_FILE}"

if [ -f "${TARGET_FILE}.sha256" ]; then
  echo "[restore-test] Verifying SHA-256 checksum..."
  sha256sum -c "${TARGET_FILE}.sha256"
fi

WORK_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "${WORK_DIR}"
  if [ "${KEEP_RESTORE_DB:-0}" != "1" ]; then
    mongosh "${MONGODB_URI}" --quiet --eval "db.getSiblingDB('${RESTORE_TEST_DB}').dropDatabase()" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

echo "[restore-test] Decrypting and extracting bundle..."
openssl enc -d -aes-256-cbc -salt -pbkdf2 -iter 100000 \
  -pass env:BACKUP_PASSPHRASE \
  -in "${TARGET_FILE}" \
  | tar -C "${WORK_DIR}" -xzf -

if [ ! -d "${WORK_DIR}/mongodb" ]; then
  echo "[restore-test] ERROR: mongodb dump directory missing inside archive." >&2
  exit 1
fi

UPLOAD_COUNT=0
if [ -d "${WORK_DIR}/uploads" ]; then
  UPLOAD_COUNT="$(find "${WORK_DIR}/uploads" -type f | wc -l | tr -d ' ')"
fi
echo "[restore-test] Uploads archive verified: ${UPLOAD_COUNT} file(s)."

DUMP_DB_DIR="$(find "${WORK_DIR}/mongodb" -mindepth 1 -maxdepth 1 -type d | head -n 1 || true)"
if [ -z "${DUMP_DB_DIR}" ]; then
  echo "[restore-test] ERROR: No database directory found inside mongodb dump." >&2
  exit 1
fi
SOURCE_DB_NAME="$(basename "${DUMP_DB_DIR}")"

echo "[restore-test] Restoring '${SOURCE_DB_NAME}' into isolated DB '${RESTORE_TEST_DB}'..."
mongorestore --uri="${MONGODB_URI}" \
  --nsFrom="${SOURCE_DB_NAME}.*" \
  --nsTo="${RESTORE_TEST_DB}.*" \
  --drop \
  --quiet \
  "${WORK_DIR}/mongodb"

echo "[restore-test] Verifying restored collection counts..."
mongosh "${MONGODB_URI}" --quiet --eval "
  const d = db.getSiblingDB('${RESTORE_TEST_DB}');
  const names = d.getCollectionNames().sort();
  if (names.length === 0) { throw new Error('Restored DB has zero collections!'); }
  names.forEach(n => print('  - ' + n + ': ' + d.getCollection(n).countDocuments()));
"

echo "[restore-test] PASSED — backup decrypted, restored, and verified cleanly."
