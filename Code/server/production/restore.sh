#!/bin/bash
# Puts a backup back in place of the live data. It asks first.
# The live data is renamed, never removed, so a restore can be undone.
# Usage: ./restore.sh backups/crown-YYYYMMDD-HHMMSS.dump
set -euo pipefail
cd "$(dirname "$0")"
[ $# -eq 1 ] && [ -s "$1" ] || { echo "Usage: ./restore.sh backups/<file>.dump"; exit 1; }
read -r -p "Go back to $1? What players did after it will no longer be live. Type RESTORE: " answer
[ "$answer" = RESTORE ] || { echo "Nothing changed."; exit 1; }
stamp=$(date -u +%Y%m%d%H%M%S)
pg() { docker compose exec -T postgres "$@"; }
# The backup is read completely into a new database before the live one is touched.
pg createdb -U postgres "restore_$stamp"
pg pg_restore -U postgres --exit-on-error -d "restore_$stamp" < "$1"
docker compose stop nakama backup
trap 'docker compose start nakama backup' EXIT
pg psql -U postgres -v ON_ERROR_STOP=1 -q --single-transaction \
  -c "ALTER DATABASE nakama RENAME TO before_$stamp" \
  -c "ALTER DATABASE restore_$stamp RENAME TO nakama"
echo "Restored $1. The data from before is kept in the database before_$stamp."
