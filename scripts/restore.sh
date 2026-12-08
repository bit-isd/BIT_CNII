#!/usr/bin/env sh
# Restore a database dump (and optionally an uploads archive) produced by backup.sh.
#   ./scripts/restore.sh backups/db-YYYYmmddTHHMMSSZ.dump [backups/uploads-YYYYmmddTHHMMSSZ.tar.gz]
# The API is stopped during the restore. THIS REPLACES THE CURRENT DATA.
set -eu
DUMP="${1:?usage: restore.sh <db-dump> [uploads-archive]}"
UPLOADS="${2:-}"
printf 'This will overwrite the current database%s. Type RESTORE to continue: ' "${UPLOADS:+ and uploaded files}"
read -r answer
[ "$answer" = "RESTORE" ] || { echo "aborted"; exit 1; }

docker compose stop api web
if docker compose ps --status running --services 2>/dev/null | grep -qx db; then
  docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < "$DUMP"
else
  : "${DATABASE_URL:?DATABASE_URL is required when the compose db service is not used}"
  pg_restore -d "$DATABASE_URL" --clean --if-exists --no-owner "$DUMP"
fi
if [ -n "$UPLOADS" ]; then
  docker compose run --rm --no-deps -T --entrypoint sh -v "$(cd "$(dirname "$UPLOADS")" && pwd):/backup" api \
    -c "find /app/uploads -mindepth 1 -delete && tar -xzf /backup/$(basename "$UPLOADS") -C /app/uploads"
fi
docker compose up -d
echo "restore complete"
