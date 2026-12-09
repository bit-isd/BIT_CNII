# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------------------
# BIT–CNII 2026 API — multi-stage build
#   build    : compiles the API and the seed; also used by the one-off "migrate" service
#   runtime  : minimal production image, runs as the non-root "node" user (docker compose)
#   render   : image for Render (last stage, so Render builds it by default): migrates on start,
#              then runs the API as "node"; see docs/DEPLOY_RENDER_VERCEL.md
# ---------------------------------------------------------------------------
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS base
ENV SCARF_ANALYTICS=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
# Lifecycle scripts are not needed: the Prisma client is generated explicitly below.
RUN npm ci --ignore-scripts
COPY . .
# `prisma version` also fetches the schema engine now, so the release task needs no network access.
RUN npx prisma generate \
 && npx prisma version \
 && npm run build \
 && npm run build:seed
# Default command of this stage: apply migrations and run the idempotent seed.
CMD ["node", "scripts/migrate-and-seed.js"]

FROM build AS prune
RUN npm prune --omit=dev --ignore-scripts

FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    UPLOAD_DIR=/app/uploads
COPY --from=prune --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/assets ./assets
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
VOLUME ["/app/uploads"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]

# Render builds the last stage. It has no pre-deploy step on the free plan, so this image applies
# migrations at start-up and therefore keeps the Prisma CLI (dev dependencies) from the build stage.
FROM build AS render
ENV NODE_ENV=production \
    UPLOAD_DIR=/app/uploads
RUN mkdir -p /app/uploads && chown node:node /app/uploads
EXPOSE 10000
CMD ["sh", "scripts/render-start.sh"]
