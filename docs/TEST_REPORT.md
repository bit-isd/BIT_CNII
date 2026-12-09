# Test report — 8 December 2026

Environment: Windows 11, Node.js 20.19, PostgreSQL 16 (local), Chromium (Playwright 1.65). Docker was not
available on this machine (see "Not verified").

## Summary

| Suite | Tool | Result |
|---|---|---|
| Backend unit + API integration | Jest + Supertest against PostgreSQL (`bit_cnii_test`) | **110 / 110 passed** (5 suites, `npm test` runs them serially) |
| Frontend unit / component | Vitest + Testing Library | **27 / 27 passed** |
| End-to-end workflows 1–5 + mobile | Playwright (Chromium desktop + Pixel 7) against a real API and database | **6 / 6 passed** |
| Type checks | `tsc` (backend, frontend incl. e2e) | Pass |
| Production builds | `nest build`, `vite build`, seed build | Pass |
| Live deployment (Vercel + Render + Neon), 2026-12-09 | Health through Vercel and direct; event details and form options; 8 MB material uploaded via the site landed in the Neon bucket and downloaded intact; visitor IP in the audit log for sign-ins through Vercel and direct, each with a forged `X-Forwarded-For` | All OK; the real IP is recorded on both paths, forged headers ignored |
| Event materials in object storage | Material workflow tests (upload, publish, public download with byte-for-byte comparison, unpublish, delete) run against a private Neon Object Storage bucket; direct 3 MB round trip, missing-file handling and clean-up | 16 / 16 passed; bucket left empty |
| PostgreSQL 18 compatibility (Neon's current version) | Migrations, seed and the full backend suite against `postgres:18-alpine`; a read-only connection to the Neon project with `channel_binding=require` | 103 / 103 passed; Neon connection OK, `pg_trgm` available |
| Docker Compose stack | `docker compose up --build` (db, migrate, api, web) on Docker 29 / Compose v5; browser run through Nginx on :8080 | All services healthy; migrate + seed idempotent on re-run; registration, badge PNG/PDF download, first-admin forced password change, dashboard, participant search, CSV/XLSX/PDF exports, session after reload; security headers (CSP, X-Frame-Options, nosniff) present |
| Production image simulation | Clean install with scripts disabled → generate → build → prune dev deps → start with `NODE_ENV=production` | Health OK, public API OK, Swagger hidden, PDF export OK |
| Dependency audit | `npm audit` | Frontend 0; backend: accepted advisories in build-time/unused code paths (SECURITY.md) |
| Secret scan | Tracked files checked for real passwords/secrets | None found (`.env` files not tracked) |

## Backend (Jest) — coverage of requirements

* **Auth:** login/logout, generic errors, lockout after 5 failures, idle expiry, absolute expiry, password change
  and reset (single use, expiry), forced password change, session revocation on deactivation/reset.
* **CSRF and origin checks:** unsafe requests without the token or from a foreign origin are rejected.
* **Registration:** validation (incl. Yoruba diacritics), honeypot, closed/scheduled registration, **30 parallel
  registrations → 30 unique, gap-free numbers**, duplicate prevention by email/phone **under concurrency**
  (database-level), idempotent replay, confirmation and minimal public verification, lookup.
* **Participants:** filters, search, sorting, pagination, edit with audit, archive/restore, mark duplicate, bulk
  actions, contact masking.
* **Check-in:** QR and manual, duplicate scans (simultaneous → exactly one check-in), overrides, undo, archived and
  ineligible records.
* **Dynamic dropdowns:** add/edit/deactivate/reorder, in-use deletion refused, public form reflects changes.
* **Analytics:** KPIs and breakdowns from real data, date filters in WAT.
* **Exports:** CSV/XLSX/PDF of the full filtered set, formula-injection neutralised, audit entry written.
* **Audit log:** UPDATE/DELETE blocked by the database.
* **RBAC:** every role against every protected route group; privilege-escalation rules.
* **Materials:** magic-byte validation, macro rejection, size limit (413), publish/unpublish visibility.

## Frontend (Vitest)

Registration schema rules and phone formats; API payload building; countdown phases (before / today / live /
ended); theme toggle and persistence; landing page renders API content including the 17 database agenda items;
navigation; dropdown options come from the API (new option appears, no hard-coded lists); field errors and no
submission when incomplete; "Other" sector asks for details; role-based menu visibility; route guard for pages a
role cannot use; redirect to sign-in without a session.

## End-to-end (Playwright)

1. **Participant registration** — website → register → confirmation; badge with QR; sequential unique numbers;
   PNG and PDF badge downloads; duplicate email blocked.
2. **Administrator** — Super Administrator signs in, dashboard counts, search, open, edit, CSV/XLSX/PDF exports
   (file contents checked).
3. **Dynamic categories** — Event Administrator adds a sector; it appears on the public form; deactivated; it
   disappears.
4. **RBAC** — Registration Officer sees only permitted menus, can check in; UI blocks `/admin/users`; the API
   returns 403 for user/role endpoints with the officer's session and 401 without a session.
5. **Event materials** — Content Manager uploads a PDF (draft not public), publishes, public download works
   (`%PDF`), unpublishes, public download returns 404.
6. **Mobile (Pixel 7)** — menu works, registration completes, badge fits the screen without scrolling, no
   horizontal overflow.

## Manual browser checks

Screenshots reviewed of the landing page (light and dark), mobile registration and confirmation, every admin page
(light, dark, mobile). The badge measured 295 × 415 px on an iPhone SE viewport (320 × 568), so it fits one
screen. Issues found and fixed during this pass: password field not registered in forms (ref forwarding),
dropdown-list page response mapping, scroll position kept between pages, public pages probing the admin session,
chart/PDF libraries loaded on the public site, required event fields labelled "optional".

## Not verified on this machine

* `docker compose build` / `up` (Docker not installed). The build and start steps were simulated without Docker;
  run the pre-event checklist in DEPLOYMENT.md on the server, including restart persistence and backup/restore.
* Camera QR scanning on a physical phone (needs HTTPS); the scan → lookup → check-in path is covered by the API
  and e2e tests with manual codes.
* Email delivery (no SMTP configured); the no-SMTP fallback (one-time links shown to administrators) is tested.
* Load beyond the concurrency tests (30 parallel registrations, simultaneous scans).

## Defects found by the Docker run (fixed)

* The API refused to start when optional settings were left blank in `.env`, because Compose passes them as empty
  strings. Blank values are now treated as unset (unit tests added).
* The badge **Image** download was blocked by the production Content Security Policy (`connect-src 'self'`),
  which the development server does not send. The image is now decoded without `fetch()` (unit test added).

* On the live service the visitor's address resolved to a Cloudflare address: the path is Vercel →
  Cloudflare → Render load balancer → local relay, not two proxies as assumed. The address is now taken from
  the headers Vercel and Cloudflare set (`CLIENT_IP_HEADERS`), verified live.

## Known limitations

* The public JavaScript entry bundle is about 278 kB (87 kB gzipped). Form pages and their validation libraries,
  admin screens, charts, PDF and QR scanner libraries load on demand.
* Per-IP rate limits can affect many people registering from one shared network (see SECURITY.md).
