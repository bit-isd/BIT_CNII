# Security

## Authentication and sessions

* Passwords hashed with **Argon2id** (`@node-rs/argon2`). Policy: at least 12 characters with upper-case,
  lower-case, a number and a symbol.
* Login responses never reveal whether an email exists. After **5** failed attempts an account is locked for
  **15 minutes** (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCK_MINUTES`); login is also rate-limited per IP (10/min).
* Sessions are server-side. The browser holds a random token in an **HTTP-only, `SameSite=Strict`** cookie
  (`Secure` when `COOKIE_SECURE=true`); the database stores only its SHA-256 hash.
* Sessions end after **60 minutes of inactivity** (`SESSION_IDLE_MINUTES`) and after 12 hours in any case. The
  portal warns 5 minutes before the idle sign-out.
* Logout, deactivation and administrator password resets revoke all of the user's sessions immediately.
* New accounts and administrator resets use single-use links (72 h / 24 h). Without SMTP, the link is shown once to
  the administrator, who passes it on through a secure channel. Users flagged `must_change_password` can call
  nothing except the password-change endpoints.

## CSRF and origin checks

* Synchroniser token: `bitcnii_csrf` cookie must be echoed in the `X-CSRF-Token` header on every unsafe request by
  a signed-in user.
* `Origin`/`Referer` of unsafe requests must match `FRONTEND_URL` / `CORS_ORIGINS`.
* Same-origin deployment (Nginx proxies `/api`) means CORS stays closed.

## Authorisation (RBAC)

Every admin endpoint declares its permission and the API checks it on every request; the portal only hides what a
role cannot use. Roles are editable in **Roles & permissions**; the table shows the defaults.

| Permission | Super Admin | Event Admin | Registration Officer | Data Analyst | Content Manager | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| dashboard.view | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| analytics.view | ✓ | ✓ | ✓ | ✓ | | ✓ |
| participants.read | ✓ | ✓ | ✓ | ✓ | | ✓ |
| participants.view_contact | ✓ | ✓ | ✓ | ✓ | | |
| participants.create | ✓ | ✓ | ✓ | | | |
| participants.update | ✓ | ✓ | ✓ | | | |
| participants.delete (archive/restore) | ✓ | ✓ | | | | |
| participants.bulk | ✓ | ✓ | | | | |
| checkin.perform | ✓ | ✓ | ✓ | | | |
| checkin.override (override, undo) | ✓ | ✓ | | | | |
| exports.run | ✓ | ✓ | | ✓ | | |
| event.manage | ✓ | ✓ | | | | |
| content.manage | ✓ | ✓ | | | ✓ | |
| agenda.manage | ✓ | ✓ | | | ✓ | |
| categories.manage | ✓ | ✓ | | | | |
| materials.manage | ✓ | ✓ | | | ✓ | |
| users.read / users.manage | ✓ | | | | | |
| roles.manage | ✓ | | | | | |
| audit.read | ✓ | | | | | |
| system.settings | ✓ | | | | | |

Privilege-escalation rules (server-side): users cannot change their own roles or deactivate themselves; only a
Super Administrator can assign the Super Administrator role or manage Super Administrators; nobody can grant
permissions they do not hold; the last active Super Administrator cannot be removed. Users without
`participants.view_contact` receive masked email and phone numbers from the API.

## Input, output and files

* All input is validated with Zod; text is normalised (Unicode NFC, control characters and `<` `>` removed).
  React escapes all output; no HTML from users is rendered.
* Exports neutralise spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR prefixes).
* Uploads: extension allow-list (PDF, Word, PowerPoint, Excel), size limit, **magic-byte content check**,
  macro-enabled Office files rejected (`vbaProject.bin`), random server-side file names outside the web root
  (or in a **private** object-storage bucket when `MATERIALS_BUCKET` is set; files are never served from the
  bucket directly, only streamed through the API after its publish and permission checks),
  downloads with `Content-Disposition: attachment`, `nosniff` and a sandboxing CSP. Unpublished documents return
  404 publicly.
* Public registration includes a honeypot field and rate limits (10/min per IP; lookups 5 per 15 min).
* Confirmation/verification links use 32-character random tokens; the public verification page shows only name,
  registration number, status and event — no contact details.

## Transport and headers

* TLS terminates at the reverse proxy; set `TRUST_PROXY=true` and `COOKIE_SECURE=true` (compose defaults).
* API: Helmet headers. Web: CSP (`script-src 'self'`), `X-Frame-Options: DENY`, `nosniff`, referrer policy,
  camera allowed only for this site (QR scanning).
* Swagger is off in production unless `ENABLE_SWAGGER=true`.

## Audit

Logged: sign-ins (success and failure), logouts, password changes/resets, user/role changes, registrations,
participant edits/archives/restores/bulk actions, check-ins/overrides/undos, exports (with filters and row count),
event/content/agenda/category/material/system changes. The table is append-only (database trigger).

## Secrets

`.env` files are git-ignored; only `*.example` files are committed. The API refuses to start in production with a
`SESSION_SECRET` shorter than 32 characters or that looks like an example value. Database credentials never reach
the browser.

## Operational notes

* Rate limits are per client IP. Delegates registering on shared venue Wi-Fi share one public IP; if on-site
  registration is expected, register walk-ins through the admin portal (no rate limit) or raise the limit in
  `backend/src/public/public.controller.ts`.
* `TRUST_PROXY` must be `true` behind a proxy, otherwise every client appears to have the proxy's IP.

## Dependency advisories (npm audit, 8 December 2026)

Frontend: **0 vulnerabilities**. Backend: the remaining advisories were reviewed and accepted:

| Package (via) | Severity | Why it does not affect this application |
|---|---|---|
| `deepmerge-ts`, `effect` (via `@prisma/config`, Prisma CLI) | high | Used only when the Prisma CLI loads its configuration at build/migration time from trusted files; not reachable from HTTP input |
| `unzipper` (via `exceljs`) | high | Zip Slip affects *extracting* archives. The app only *writes* XLSX files; it never opens uploaded spreadsheets |
| `uuid` (via `exceljs`) | moderate | Affects v3/v5/v6 with a caller-supplied buffer; exceljs does not use that path with external input |
| `glob`, `archiver-utils`, `zip-stream`, `rimraf` (via `exceljs`) | moderate | Affects ignore patterns with braces in the working directory; no user-controlled patterns |

Re-run `npm audit` before each deployment and upgrade `prisma`/`exceljs` when fixed releases are available.
