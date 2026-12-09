# Architecture

## Overview

```
Browser ──HTTPS──► TLS proxy (host Nginx / Traefik / load balancer)
                     │
                     ▼
                 web (Nginx, :8080) ── serves the React SPA (static files)
                     │  /api/* (same origin)
                     ▼
                 api (NestJS, :3000) ──► PostgreSQL 16
                     │
                     └─► uploads volume, or a private S3-compatible bucket such as
                         Neon Object Storage when MATERIALS_BUCKET is set (event materials)
```

* **One origin.** The SPA and the API are served from the same host name; Nginx forwards `/api/*` to the API.
  Session cookies can therefore be `SameSite=Strict`, and no CORS is needed. In development, Vite's proxy does
  the same job.
* **Stateless containers.** All state is in PostgreSQL or the `uploads` volume, so containers can be restarted
  or replaced at any time.
* **Release task.** The `migrate` service applies Prisma migrations and runs the idempotent seed before the API
  starts (`backend/scripts/migrate-and-seed.js`, also `npm run release`).

## Backend (`backend/`)

NestJS modules under `src/`:

| Module | Responsibility |
|---|---|
| `auth` | Login/logout, sessions, password change/reset, guards (`Authenticated`, `RequirePermissions`, `RequireAnyPermission`) |
| `public` | Unauthenticated endpoints: event, registration options, registration, confirmation, verification, lookup |
| `registration` | Registration engine: validation schemas, duplicate detection, sequential numbering |
| `participants` | Admin list/detail/edit/archive/restore/duplicates/bulk actions, server-side filtering |
| `check-ins` | QR/manual check-in, overrides, undo, recent activity |
| `analytics` | Dashboard KPIs and breakdowns (SQL aggregates, Africa/Lagos dates) |
| `exports` | CSV (UTF-8 BOM, formula-injection safe), XLSX, PDF (DejaVu fonts for Yoruba diacritics) |
| `event`, `categories`, `event-materials`, `system` | Event settings and content, agenda, dropdown lists, document uploads, system settings |
| `users`, `roles`, `audit-logs` | Administration, privilege-escalation rules, audit trail |
| `common` | Environment validation, Zod validation pipe, error envelope, mail, origin check, utilities |

Key decisions:

* **Server-side sessions, not JWTs.** The session token is random; only its SHA-256 hash is stored. Sessions can
  be revoked instantly (logout, deactivation, password reset). Idle expiry 60 minutes, absolute 12 hours.
* **Zod everywhere.** Request bodies and queries are parsed with Zod schemas; text is normalised (whitespace,
  Unicode NFC) before storage.
* **Concurrency-safe numbering.** `UPDATE events SET registration_seq = registration_seq + 1 … RETURNING` inside
  the registration transaction gives gap-free, unique numbers under parallel load (tested with 30 simultaneous
  registrations).
* **Duplicates enforced by the database.** Normalised email/phone "dedupe keys" carry partial unique indexes, so
  two simultaneous submissions cannot both succeed. The keys are only filled when the corresponding setting is on.
* **One check-in wins.** Check-in uses a conditional update (`WHERE checked_in = false`), so simultaneous scans
  of the same badge produce one check-in and one "already checked in" response.
* **Append-only audit log.** A database trigger rejects `UPDATE` and `DELETE` on `audit_logs`.
* **Generic dropdown lists.** Titles, sectors, LGAs, organisation groups and designations are rows in
  `lookup_categories` / `lookup_options`; nothing is hard-coded in the UI. Options in use cannot be deleted, only
  deactivated.

## Frontend (`frontend/`)

* React 18, React Router, TanStack Query (server state), React Hook Form + Zod (forms), Tailwind CSS with CSS
  variables for light/dark themes, Radix UI primitives, Recharts.
* `src/pages/public` — public site; `src/pages/admin` — admin screens (lazy-loaded, so public visitors never
  download admin code, charts or the QR scanner).
* `src/lib/api.ts` — fetch wrapper: same-origin cookies, `X-CSRF-Token` header on unsafe methods, error envelope
  to `ApiError` with field errors.
* Role-based navigation mirrors the API's permissions (`useAuth().can`), but the API is the authority.
* Theme: `public/theme-init.js` applies the stored or OS theme before first paint (no flash); stored under
  `localStorage["bitcnii-theme"]`.
* Badge: sized with container-query units so it fits a phone screen; downloads as PNG (html-to-image) or A6 PDF
  (jsPDF), loaded on demand.

## Time zone

All event times are stored as UTC instants and displayed in **Africa/Lagos (WAT)** regardless of the visitor's
device setting. Date filters ("today", "from/to") are evaluated in WAT on the server.
