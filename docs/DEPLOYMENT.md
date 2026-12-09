# Deployment

Target: a Linux server (Ubuntu 22.04/24.04 or similar) with Docker Engine 24+ and the Compose plugin
(2.20+, needed for optional `depends_on`). Minimum 2 vCPU, 2 GB RAM, 20 GB disk.

> **Hosting on Vercel + Render + Neon instead?** Follow [DEPLOY_RENDER_VERCEL.md](DEPLOY_RENDER_VERCEL.md).
>
> The Docker Compose stack was built and tested end to end with Docker 29 / Compose v5 (see TEST_REPORT.md).
> Still run the checklist at the end of this document on the server before the event.

## 1. Configure

```bash
git clone <repository> /opt/bit-cnii && cd /opt/bit-cnii
cp .env.example .env
chmod 600 .env
openssl rand -base64 48        # → SESSION_SECRET
openssl rand -base64 24        # → DBASE_PASSWORD
nano .env                      # replace every CHANGE ME; set FRONTEND_URL to the public https:// address
```

| Variable | Notes |
|---|---|
| `COMPOSE_PROFILES` | `localdb` runs PostgreSQL in compose. Leave empty to use an external server |
| `DATABASE_URL` or `DBASE_HOST/PORT/USER/PASSWORD/NAME/SSLMODE` | Database connection (a full URL wins) |
| `SESSION_SECRET` | 32+ random characters |
| `FRONTEND_URL` | Public HTTPS URL, e.g. `https://cnii.ogunstate.gov.ng` — used for origin checks, QR codes, links |
| `PUBLIC_APP_URL` | Only if QR/badge links must use a different public URL |
| `TRUST_PROXY` | Number of reverse proxies in front of the API: `true`/`1` behind one (Nginx, Traefik), `2` behind two (Vercel → Render). Used to read visitors' IP addresses for rate limits and the audit log |
| `CLIENT_IP_HEADERS` | Optional, comma-separated headers that carry the visitor's address, tried first, e.g. `x-vercel-forwarded-for,cf-connecting-ip` on Vercel + Render. Only list headers your hosting overwrites on every request. Leave empty behind your own Nginx |
| `COOKIE_SECURE` | Keep `true` behind HTTPS |
| `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` | First Super Administrator (temporary password) |
| `UPLOAD_MAX_MB` | Upper limit for material uploads |
| `MATERIALS_BUCKET`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Optional: keep event materials in an S3-compatible bucket (Neon Object Storage, AWS S3) instead of the `uploads` volume. Leave `MATERIALS_BUCKET` empty to use the volume |
| `SMTP_*`, `MAIL_FROM` | Optional email for reset/setup links and registration confirmations (badge link uses `PUBLIC_APP_URL`) |
| `WEB_BIND`, `WEB_PORT` | Where the web container listens on the host (default `127.0.0.1:8080`) |
| `ENABLE_SWAGGER` | `false` in production |
| `EVENT_TIMEZONE` | `Africa/Lagos` |

### External PostgreSQL

Create a database and a user that owns it, set `COMPOSE_PROFILES=` (empty), `DBASE_HOST=<server>` and
`DBASE_SSLMODE=require` (if TLS is offered). The `migrate` service creates the schema; it needs the
`pg_trgm` extension, so the user must be allowed to `CREATE EXTENSION pg_trgm` (or a DBA creates it beforehand).

## 2. Start

```bash
docker compose up -d --build
docker compose ps                 # db, api, web healthy; migrate "exited (0)"
docker compose logs migrate       # migrations applied, "seed complete"
curl -s http://127.0.0.1:8080/api/v1/health
```

## 3. TLS reverse proxy

Point DNS at the server and put a TLS proxy in front of `127.0.0.1:8080`. Example host Nginx with Certbot:

```nginx
server {
  listen 443 ssl http2;
  server_name cnii.example.gov.ng;
  ssl_certificate     /etc/letsencrypt/live/cnii.example.gov.ng/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/cnii.example.gov.ng/privkey.pem;
  add_header Strict-Transport-Security "max-age=31536000" always;
  client_max_body_size 25m;
  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_read_timeout 120s;
  }
}
server { listen 80; server_name cnii.example.gov.ng; return 301 https://$host$request_uri; }
```

With Traefik, attach labels to the `web` service instead and remove its `ports`. HTTPS is required for the
camera-based QR scanner on phones.

## 4. First administrator

1. Open `https://<host>/admin`, sign in with `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD`.
2. Choose a new password when prompted. (Remove `ADMIN_INITIAL_PASSWORD` from `.env` afterwards; it is only used
   when that account does not exist.)
3. **Users → Add user** for each team member with the right role. They receive a one-time setup link.
4. **Event settings**: confirm event details, venue, contact desk, registration open/close times, duplicate
   rules, privacy notice and policy (reviewed by the data protection officer). **Website content**: check the
   background/legal text against official documents.
5. Logos are already included. To replace one, see `frontend/public/brand/README.md`, then rebuild `web` and `api`.

## 5. Operations

| Task | Command |
|---|---|
| Logs | `docker compose logs -f api web` |
| Restart | `docker compose restart api` (sessions, data and uploads survive) |
| Upgrade | `git pull && docker compose up -d --build` (the `migrate` service runs pending migrations first) |
| Health | `GET /api/v1/health` → `{"status":"ok","checks":{"database":"ok","storage":"ok"}}`; container healthchecks restart failed services |
| Open registration | Admin portal → Event settings → Registration |

## 6. Backup and recovery

Data lives in two places: the PostgreSQL database and the `uploads` volume.

```bash
./scripts/backup.sh                     # → backups/db-<UTC>.dump and backups/uploads-<UTC>.tar.gz (14-day retention)
```

Schedule it (hourly around the event, daily otherwise) and copy `backups/` off the server:

```cron
0 * * * * cd /opt/bit-cnii && ./scripts/backup.sh >> backups/backup.log 2>&1
```

Restore (stops the app, replaces data, asks for confirmation):

```bash
./scripts/restore.sh backups/db-20261221T090000Z.dump backups/uploads-20261221T090000Z.tar.gz
```

For an external database, set `DATABASE_URL` in the shell and install `postgresql-client` 16 on the host; the
scripts then use `pg_dump` / `pg_restore` directly. **Test a restore** on a spare machine before the event.

Disaster recovery: on a new server, clone the repository, copy `.env`, `docker compose up -d --build`, then run
`restore.sh` with the latest backup. Recovery point = backup interval; recovery time ≈ 15 minutes.

## 7. Pre-event checklist

- [ ] `docker compose up -d --build` succeeds; all services healthy
- [ ] `docker compose restart` — data, sessions and uploads persist
- [ ] HTTPS works; `curl -I https://<host>/` shows the security headers
- [ ] Register from a phone; the badge fits the screen; the QR scans in **Check-in** on another phone
- [ ] Export CSV/XLSX/PDF; upload, publish and download a material
- [ ] Backup and test restore
- [ ] Every admin user has signed in and changed their password; unused accounts deactivated
- [ ] `npm audit` reviewed (see SECURITY.md)
