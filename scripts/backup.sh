#!/usr/bin/env sh
# Back up the database (pg_dump custom format) and uploaded event materials.
#   ./scripts/backup.sh [backup-dir]          (default: ./backups)
# Run from the project root on the Docker host. Schedule with cron, e.g. hourly during the event:
#   0 * * * * cd /opt/bit-cnii && ./scripts/backup.sh >> backups/backup.log 2>&1
set -eu
DIR="${1:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$DIR"

# Database: inside the compose "db" container when it runs, otherwise via DATABASE_URL with a local pg_dump.
if docker compose ps --status running --services 2>/dev/null | grep -qx db; then
  docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner' > "$DIR/db-$STAMP.dump"
else
  : "${DATABASE_URL:?DATABASE_URL is required when the compose db service is not used}"
  pg_dump "$DATABASE_URL" --format=custom --no-owner > "$DIR/db-$STAMP.dump"
fi

# Uploaded documents (named volume "uploads").
docker compose run --rm --no-deps -T --entrypoint sh -v "$(cd "$DIR" && pwd):/backup" api \
  -c "tar -czf /backup/uploads-$STAMP.tar.gz -C /app/uploads ." 2>/dev/null \
  || echo "warning: uploads volume not archived (is the api image built?)" >&2

# Keep 14 days of backups.
find "$DIR" -name 'db-*.dump' -mtime +14 -delete 2>/dev/null || true
find "$DIR" -name 'uploads-*.tar.gz' -mtime +14 -delete 2>/dev/null || true
echo "backup complete: $DIR/db-$STAMP.dump"
