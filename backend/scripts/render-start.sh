#!/bin/sh
# Start command for the Render image (Dockerfile stage "render").
#   1. As root: make the persistent disk (mounted root-owned by Render) writable, then drop to "node".
#   2. As node: apply pending migrations and the idempotent seed, then start the API.
# Render's free plan has no pre-deploy step, so migrations run here on every start. They are safe to repeat.
set -e
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$UPLOAD_DIR"
  chown node:node "$UPLOAD_DIR"
  exec setpriv --reuid=node --regid=node --init-groups -- sh "$0" "$@"
fi
node scripts/migrate-and-seed.js
exec node dist/main.js
