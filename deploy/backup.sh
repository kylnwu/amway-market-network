#!/usr/bin/env bash
# 每日备份 PocketBase 数据库和上传文件。
# 用法：APP_DIR=/opt/partner-tree BACKUP_DIR=/opt/partner-tree/backups ./backup.sh
# cron：30 3 * * * /opt/partner-tree/deploy/backup.sh >> /var/log/partner-tree-backup.log 2>&1

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/partner-tree}"
DATA_DIR="${DATA_DIR:-$APP_DIR/pb_data}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"

[ -f "$DATA_DIR/data.db" ] || { echo "data.db not found in $DATA_DIR" >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "python3 not found" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# 在线备份（WAL 安全），用 Python 内置 sqlite3，不依赖 sqlite3 CLI
backup_db() {
  python3 - "$1" "$2" <<'PY'
import sqlite3
import sys

src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close()
src.close()
PY
}

backup_db "$DATA_DIR/data.db" "$TMP_DIR/data.db"
if [ -f "$DATA_DIR/auxiliary.db" ]; then
  backup_db "$DATA_DIR/auxiliary.db" "$TMP_DIR/auxiliary.db"
fi
if [ -d "$DATA_DIR/storage" ]; then
  cp -a "$DATA_DIR/storage" "$TMP_DIR/storage"
fi

ARCHIVE="$BACKUP_DIR/partner-tree-$STAMP.tar.gz"
tar -czf "$ARCHIVE" -C "$TMP_DIR" .
chmod 600 "$ARCHIVE"
echo "backup: $ARCHIVE"

# 清理过期备份
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'partner-tree-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
