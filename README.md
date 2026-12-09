# BIT–CNII 2026 — Event Website & Stakeholder Registration Portal

Web application for the **Strategic Stakeholder Engagement Meeting on Critical National Information
Infrastructure (CNII) Protection**, hosted by the Ogun State Bureau of Information Technology (BIT) in
collaboration with the Nigerian Communications Commission (NCC) — Monday, 21 December 2026.

| Area | What it does |
|---|---|
| Public website | Event information, background and legal framework, objectives, stakeholders, programme (from the database), venue, downloadable materials, light/dark theme, mobile-first |
| Registration | Validated registration form with database-driven dropdowns, duplicate prevention, sequential numbers (`BITCNII26-000001`), confirmation page and QR badge (PNG / PDF / print), verification page, "find my registration" |
| Admin portal (`/admin`) | Dashboard and analytics, participant management (search, filters, bulk actions, edit, archive), manual registration, QR and manual check-in, CSV/XLSX/PDF exports, event settings, agenda, materials, dropdown lists, users, roles and permissions, audit log, system settings |
| Security | Server-side sessions in HTTP-only cookies, Argon2id passwords, CSRF protection, permission checks on every API request, login lockout, 60-minute idle timeout, append-only audit log |

**Stack:** React 18 + Vite + TypeScript + Tailwind (frontend) · NestJS 11 + Prisma 6 (API) · PostgreSQL 16 ·
Nginx · Docker Compose.

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, request flow, design decisions |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, ER diagram, constraints, migrations |
| [docs/API.md](docs/API.md) | REST endpoints and conventions (interactive docs at `/api/docs` when enabled) |
| [docs/SECURITY.md](docs/SECURITY.md) | Authentication, RBAC matrix, protections, dependency advisories |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment, first administrator, TLS, backup and recovery |
| [docs/DEPLOY_RENDER_VERCEL.md](docs/DEPLOY_RENDER_VERCEL.md) | Step-by-step hosting on Vercel (website) + Render (server) + Neon (database) |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Guide for administrators, registration officers and content managers |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | Test results and verification |

## Quick start (local development)

Requirements: Node.js 20.12+ (22 recommended), npm, PostgreSQL 16 (local install, or
`docker compose -f docker-compose.dev.yml up -d`).

```bash
# 1. API
cd backend
cp .env.example .env            # set DATABASE_URL, SESSION_SECRET (32+ random characters), ADMIN_* values
npm ci
npx prisma migrate deploy
npm run seed                    # roles, permissions, dropdown lists, event, agenda, first Super Administrator
npm run start:dev               # http://localhost:3000/api/v1  (docs: /api/docs when ENABLE_SWAGGER=true)

# 2. Web app (second terminal)
cd frontend
npm ci
npm run dev                     # http://localhost:5173 — /api is proxied to the API
```

Sign in at <http://localhost:5173/admin> with `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD`; you will be asked to
choose a new password.

> npm 11 blocks dependency install scripts unless approved. The approvals are recorded under
> `allowScripts` in each `package.json` (Prisma engines in the backend, esbuild in the frontend).

## Tests

```bash
cd backend  && cp .env.test.example .env.test && npm test        # Jest: 93 API/integration tests (database must end in _test)
cd frontend && npm test                                           # Vitest + Testing Library: 26 tests
cd frontend && npx playwright install chromium && npm run e2e     # Playwright: workflows 1–5 + mobile badge check
```

The Jest suite and the Playwright API both use the `_test` database and reset it, so run them one at a time.
On Windows, run Vitest from PowerShell or cmd (from Git Bash the lowercase `c:` drive path loads Vitest twice).

## Production

```bash
cp .env.example .env     # fill in every CHANGE ME value
docker compose up -d --build
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for TLS, external PostgreSQL, upgrades, backups and restore.

## Branding

Official logos are in `frontend/public/brand/` (Ogun State crest, BIT, NCC) and, for PDF reports, in
`backend/assets/brand/`. To replace one, keep the file name (or update `frontend/src/lib/brand.ts`) and rebuild.
Event content, the legal framework text and contact details are editable in the admin portal and must be checked
against official, approved sources before going live.
