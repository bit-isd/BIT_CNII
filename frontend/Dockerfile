# syntax=docker/dockerfile:1.7
# BIT–CNII 2026 web — builds the SPA, then serves it with unprivileged Nginx (port 8080).
FROM node:22-bookworm-slim AS build
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts && npm rebuild esbuild
COPY . .
RUN npx tsc -b && npx vite build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
# host:port of the API container; substituted into the config at start-up.
ENV API_UPSTREAM=api:3000 \
    NGINX_ENVSUBST_FILTER=API_UPSTREAM
COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/nginx-health >/dev/null || exit 1
