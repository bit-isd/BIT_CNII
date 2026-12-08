# Database

PostgreSQL 16, managed with Prisma (`backend/prisma/schema.prisma`). Table and column names are snake_case.

## Entity relationships

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : "assigned to"
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : "granted by"
  users ||--o{ sessions : "signs in with"
  users ||--o{ password_reset_tokens : resets
  events ||--|| registration_settings : configures
  events ||--o{ agenda_items : schedules
  events ||--o{ participants : registers
  events ||--o{ event_materials : publishes
  lookup_categories ||--o{ lookup_options : contains
  lookup_options ||--o{ participants : "title / sector / organisation / LGA"
  participants ||--o{ check_ins : "checked in by"
  participants |o--o{ participants : "duplicate of"
  users ||--o{ audit_logs : performs
```

## Tables

| Table | Purpose |
|---|---|
| `users` | Administrators: email (unique, lower-case), Argon2id hash, active flag, lockout counters, `must_change_password` |
| `roles`, `permissions`, `user_roles`, `role_permissions` | RBAC. Built-in roles have `is_system`; the Super Administrator role has `is_super_admin` |
| `sessions` | Server-side sessions: SHA-256 of the token, CSRF token, last activity, expiry, IP and user agent |
| `password_reset_tokens` | Single-use, hashed, time-limited reset / account-setup tokens |
| `events` | Event details, venue, times (UTC), countdown, contact, registration prefix and **counter** (`registration_seq`), landing-page `content` (JSON) |
| `registration_settings` | Open/closed switch and schedule, duplicate rules, confirmation message, privacy notice and policy |
| `agenda_items` | Programme rows (HH:mm WAT, title, responsible party, kind, order) |
| `lookup_categories`, `lookup_options` | All configurable dropdown lists (titles, sectors, LGAs, organisation groups, designations) |
| `participants` | Registrations: number, opaque verification token, names, designation, contact, sector/organisation/LGA references and an organisation-name snapshot, status, source, check-in state, soft-delete columns, created/updated by |
| `check_ins` | Every check-in, override and undo (method QR/MANUAL, officer, note) |
| `event_materials` | Uploaded documents: stored as random file names on the uploads volume with SHA-256, size, MIME type, published flag |
| `system_settings` | Key/value settings (upload size, allowed file types) |
| `audit_logs` | Append-only audit trail (actor, action, resource, IP, user agent, metadata JSON) |

## Integrity rules (in the database, not only in code)

* Registration numbers and verification tokens are unique.
* Partial unique indexes `participants_event_email_dedupe_uq` and `participants_event_phone_dedupe_uq`
  (on normalised keys, ignoring archived records) enforce duplicate prevention under concurrency.
* Only one event can be current (`events_single_current_uq`).
* Check constraints: E.164 phone numbers, lower-case emails, `HH:mm` agenda times, positive file sizes.
* Lookup options referenced by participants cannot be deleted (foreign keys `ON DELETE RESTRICT`).
* Trigger `audit_logs_block_mutation` rejects `UPDATE` and `DELETE` on `audit_logs`.
* A trigram (`pg_trgm`) GIN index supports fast participant search.

Participants are never hard-deleted from the admin portal: archiving sets `deleted_at` / `deleted_by` and the
record can be restored.

## Migrations and seed

```bash
npx prisma migrate deploy      # apply migrations (production / CI)
npx prisma migrate dev         # create a new migration during development
npm run seed                   # idempotent reference data and first Super Administrator
npm run release                # migrate deploy + seed (used by the Docker "migrate" service)
```

The seed only inserts what is missing; it never overwrites changes made in the admin portal. The first Super
Administrator is created from `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` only if no user with that email exists,
and must change the password at first sign-in.

## Retention

Expired sessions and used/expired reset tokens are purged hourly. Audit logs are kept indefinitely (archive or
truncate them with a database administrator's approval only — `TRUNCATE` is intentionally still possible for that).
