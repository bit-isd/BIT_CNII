# API

Base path: **`/api/v1`**. JSON in and out. Interactive OpenAPI documentation is served at `/api/docs` when
`ENABLE_SWAGGER=true` (on by default in development, off in production).

## Conventions

* **Success:** `{ "data": … }`, lists add `"meta": { "page", "pageSize", "total", "totalPages" }`.
* **Errors:** `{ "error": { "statusCode", "code", "message", "fields"?: { field: message }, "details"?: … } }`.
  Common codes: `VALIDATION_FAILED` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404),
  `DUPLICATE_REGISTRATION` / `ALREADY_CHECKED_IN` / `CONFLICT` (409), `PAYLOAD_TOO_LARGE` (413),
  `RATE_LIMITED` (429).
* **Authentication:** session cookie `bitcnii_sid` (HTTP-only, path `/api`), set by `POST /auth/login`.
* **CSRF:** every `POST/PATCH/PUT/DELETE` by a signed-in user must send `X-CSRF-Token` equal to the
  `bitcnii_csrf` cookie, and an `Origin` matching `FRONTEND_URL` / `CORS_ORIGINS`.
* **Permissions:** each admin endpoint names its permission(s); see [SECURITY.md](SECURITY.md).

## Public (no sign-in)

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Database and storage check |
| GET | `/public/events/current` | Event, content, agenda, registration state |
| GET | `/public/privacy-policy` | Privacy policy text |
| GET | `/public/registration/options` | Active dropdown options |
| POST | `/public/registration` | Register (10/min per IP). Returns registration number and confirmation token |
| POST | `/public/registration/lookup` | Find a registration by number + phone (5 per 15 min per IP) |
| GET | `/public/registration/:token` | Confirmation and badge data |
| GET | `/public/registration/verify/:token` | Minimal verification (name, number, status, event) |
| GET | `/public/materials`, `/public/materials/:id/download` | Published materials only |

## Authentication

`POST /auth/login` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/password/forgot` ·
`POST /auth/password/reset` · `POST /auth/password/change` · `PATCH /auth/profile`

## Administration

| Area | Endpoints | Permission |
|---|---|---|
| Dashboard | `GET /admin/dashboard?from&to` | `dashboard.view` |
| Analytics | `GET /admin/analytics?from&to` | `analytics.view` |
| Participants | `GET /admin/participants` (q, page, pageSize, sort, order, sectorIds, lgaIds, organisationIds, organisation, status, source, checkedIn, from, to, archived) | `participants.read` |
| | `GET /admin/participants/:id` | `participants.read` (contact unmasked with `participants.view_contact`) |
| | `POST /admin/participants` (manual registration, optional `allowDuplicate`) | `participants.create` |
| | `PATCH /admin/participants/:id`, `POST …/:id/mark-duplicate` | `participants.update` |
| | `DELETE /admin/participants/:id` (archive), `POST …/:id/restore` | `participants.delete` |
| | `POST /admin/participants/bulk` (`archive`, `restore`, `set_status`, `check_in`) | `participants.bulk` + the action's own permission |
| Check-in | `GET /admin/check-ins/lookup?code`, `GET /admin/check-ins/recent`, `POST /admin/check-ins` | `checkin.perform` (`override: true` needs `checkin.override`) |
| | `POST /admin/check-ins/:participantId/undo` | `checkin.override` |
| Exports | `GET` or `POST /admin/exports/participants` (`format` csv/xlsx/pdf, `report` participants/checkins, same filters as the list, or `ids`) | `exports.run` + `participants.read` |
| Event | `GET /admin/event-settings`; `PATCH /admin/event-settings`; `PATCH …/registration`; `PUT …/content` | `event.manage` / `content.manage` |
| Agenda | `GET/POST /admin/agenda`, `PATCH/DELETE /admin/agenda/:id`, `POST /admin/agenda/reorder` | `agenda.manage` |
| Materials | `GET/POST(multipart) /admin/event-materials`, `PATCH/DELETE …/:id`, `POST …/reorder`, `GET …/:id/download` | `materials.manage` |
| Dropdown lists | `GET/POST /admin/categories`, `PATCH/DELETE …/:id`, `GET/POST …/:id/options`, `POST …/:id/options/reorder`, `PATCH/DELETE /admin/categories/options/:optionId` | `categories.manage` |
| Users | `GET /admin/users` · `POST`, `PATCH …/:id`, `POST …/:id/reset-password`, `POST …/:id/unlock` | `users.read` · `users.manage` |
| Roles | `GET /admin/permissions`, `POST/PATCH/DELETE /admin/roles…` · `GET /admin/roles` | `roles.manage` · `users.read` or `roles.manage` |
| Audit | `GET /admin/audit-logs`, `GET /admin/audit-logs/actions` | `audit.read` |
| System | `GET/PATCH /admin/system-settings` | `system.settings` |

## Examples

```bash
# Register (public)
curl -X POST https://HOST/api/v1/public/registration -H 'Content-Type: application/json' -d '{
  "firstName":"Adébáyọ̀","lastName":"Ògúnlèyè","designation":"Director, ICT","phone":"0803 123 4567",
  "sectorId":"<uuid>","organisationId":"<uuid>","lgaId":"<uuid>","privacyAccepted":true }'
# → 201 { "data": { "registrationNumber": "BITCNII26-000001", "token": "…", "fullName": "…", "replayed": false } }
```
