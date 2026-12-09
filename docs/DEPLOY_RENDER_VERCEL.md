# Going live on Vercel + Render + Neon

This guide puts the BIT–CNII 2026 portal online using three hosted services. You only need a web
browser. Each service is connected to the GitHub repository, so later changes pushed to `main` go live
automatically.

| Part | Service | What it runs | Cost |
|---|---|---|---|
| Website | **Vercel**, Hobby (free) | The pages people see | $0 |
| Server | **Render**, Starter | Registration, admin portal, exports | $7/month |
| Database and files | **Neon**, Free | All registrations, accounts and settings, plus uploaded event materials (Object Storage) | $0 |

Visitors only ever see the Vercel address. Vercel forwards everything under `/api` to Render, so sign-in
cookies and the security checks work exactly as they do in the Docker setup.

> **Trying it free first.** Render's free plan works for a trial, but the server sleeps after
> 15 minutes without visitors (the next visitor waits about a minute). Use `render.free.yaml` in step 3
> for a trial and switch to `render.yaml` (step 8) **before you announce registration**, or keep the free
> server awake with an uptime monitor (step 8). Uploaded materials are safe on either plan once Neon
> Object Storage is set up (step 1b).

**Have ready:** access to the `bit-isd` GitHub account (to approve the Vercel and Render apps), the
email address for the first Super Administrator, and a payment card for Render (Starter plan).

---

## 1. Create the database (Neon)

1. Go to <https://neon.com> and sign up (signing in with GitHub is fine).
2. Create a project:
   * **Name:** `bit-cnii`
   * **Postgres version:** 16 or newer (tested on 16 and 18)
   * **Region:** *AWS Europe (Frankfurt)*, which is closest to the Render server in step 3
3. On the project dashboard click **Connect**. In the window that opens:
   * turn **Connection pooling** **off**: the address must *not* contain `-pooler`;
   * copy the connection string. It looks like
     `postgresql://neondb_owner:…@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
   * **Using the Neon CLI instead?** `neon init` (run it in a folder *outside* this repository) writes
     `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) to `.env.local`. Use the
     **`DATABASE_URL_UNPOOLED`** value. Don't run `neon init` inside this repository: it would point the
     local `.env` at the live database.
   * The string may end with `channel_binding=require&sslmode=require`. Keep it as it is: it works.
4. Keep it somewhere private for step 3. It contains the database password: don't email it or put it
   in the repository.

The server creates all tables itself on its first start, including the `pg_trgm` search extension,
which Neon supports.

## 1b. Create the storage bucket for event materials (Neon Object Storage)

Uploaded event materials (agenda PDFs, slides, brochures) are kept in a private Neon bucket, so they
survive server restarts and redeploys on any Render plan. Object Storage is available in Neon's
Frankfurt region.

1. In the Neon project, open **Storage** (Object Storage) and create a bucket named `event-materials`
   with access **Private**. With the Neon CLI: `neon bucket create event-materials --access-level private`.
2. Get the storage credentials for the **production** branch: the values `AWS_ENDPOINT_URL_S3`,
   `AWS_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. `neon init` or `neon env pull` writes
   them to `.env.local` next to the database strings. Keep them private: they allow writing to the bucket.

Without a bucket the server keeps files on its own disk, which Render wipes on every restart.

## 2. Put the website on Vercel

1. Go to <https://vercel.com>, sign up with GitHub, and choose **Add New → Project**.
2. Import **bit-isd/BIT_CNII**. If it isn't listed, choose **Adjust GitHub App Permissions** and allow
   Vercel to see that repository. Someone who controls the `bit-isd` account must approve this.
3. Before deploying:
   * **Project Name:** `bit-cnii`, which gives the address `https://bit-cnii.vercel.app`. If that name is
     taken, pick another and note the address Vercel shows.
   * **Root Directory:** click **Edit** and choose `frontend`.
   * Leave the framework (Vite), build and output settings as detected. `frontend/vercel.json` sets them.
   * No environment variables are needed.
4. Click **Deploy**. When it finishes, open the address: the home page appears, but event details won't
   load yet because the server doesn't exist. That's expected until step 3 is done.

Write down the website address exactly, for example `https://bit-cnii.vercel.app` (no `/` at the end).

## 3. Put the server on Render

1. Go to <https://render.com>, sign up with GitHub, and add a payment card (**Account → Billing**) if
   you are using Starter.
2. Click **New → Blueprint** and connect **bit-isd/BIT_CNII**. As with Vercel, allow Render's GitHub
   app to see the repository.
3. **Blueprint path:** `render.yaml` for the live event, or `render.free.yaml` for a free trial.
4. Render lists one service, `bit-cnii-api`, and asks for these values:

   | Setting | What to enter |
   |---|---|
   | `DATABASE_URL` | The Neon connection string from step 1 |
   | `FRONTEND_URL` | The website address from step 2, e.g. `https://bit-cnii.vercel.app` |
   | `ADMIN_EMAIL` | Email address of the first Super Administrator |
   | `ADMIN_INITIAL_PASSWORD` | A temporary password: at least 12 characters with upper-case, lower-case, a number and a symbol. It must be changed at first sign-in. |
   | `MATERIALS_BUCKET` | `event-materials` |
   | `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | The four storage values from step 1b, without quote marks |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Your email provider's details, or **leave all blank** to run without email (see step 7) |

   `SESSION_SECRET` is generated by Render automatically. The other settings are fixed in the file.
5. Click **Apply**. The first build takes about 5–10 minutes. Open the service and watch **Logs**. A good
   first start shows:

   ```
   All migrations have been successfully applied.
   super administrator ready: <your admin email> (password change required at first login)
   seed complete
   Nest application successfully started
   ```

6. Check the server directly: open `https://bit-cnii-api.onrender.com/api/v1/health`. It should show
   `"status":"ok"` with `database` and `storage` both `ok`.

**If Render gave the service a different address** (shown at the top of the service page, e.g.
`https://bit-cnii-api-x1y2.onrender.com`): edit `frontend/vercel.json`, replace
`https://bit-cnii-api.onrender.com` in the first `rewrites` line with the real address, then commit and
push. Vercel redeploys by itself.

## 4. Check everything works

Use the website address (Vercel), not the Render one.

1. **Home page** shows the event date, venue and agenda.
2. **Register** a test participant. The confirmation page shows a badge with a QR code. Download it as
   **Image** and as **PDF**.
3. Open `/admin`, sign in with `ADMIN_EMAIL` and the temporary password. You are asked to set a new
   password. Then the dashboard shows the test registration.
4. **Visitor addresses:** go to **Audit log**. Your sign-in should show **your own** IP address (compare
   with a "what is my IP" site), not an address belonging to Vercel or Render. If every entry shows the
   same unfamiliar address, see *Troubleshooting*.
5. **Upload test:** under **Materials**, upload a PDF of about 10 MB, publish it, and download it from
   the home page. Then on Render choose **Manual Deploy → Restart service** and check the file still
   downloads. The Render log line `Event materials are stored in object storage.` confirms the bucket
   is in use.
6. **Reports:** export the participant list as PDF and Excel.
7. Delete the test registration (**Participants → the record → Archive**).

## 5. Before announcing registration

* Using the free trial? Switch to Starter first (step 8).
* Check the event details, agenda, speakers and privacy notice in the admin portal (**Event**, **Agenda**).
* Create staff accounts under **Users** and give each the right role. Don't share the Super Administrator
  account.
* Decide on email (step 7).

## 6. Your own web address (optional)

1. In Vercel: **Project → Settings → Domains → Add**, e.g. `cnii.ogunstate.gov.ng`, and create the DNS
   record Vercel shows at your domain's DNS provider. Vercel issues the HTTPS certificate.
2. In Render: **bit-cnii-api → Environment**, change `FRONTEND_URL` to the new address
   (`https://cnii.ogunstate.gov.ng`) and save. Render restarts the server.
3. Badges and QR codes created **after** the change point to the new address. Make the change before
   registration opens so every badge uses the final address.

Until step 2 is done, sign-in and registration on the new address are refused with "Request origin not
allowed". That's the security check working as intended.

## 7. Email

Without email the portal works fully, but registrants get no confirmation email, and admins hand out
password-reset links themselves (shown in **Users**). To turn email on, fill the `SMTP_*` and
`MAIL_FROM` settings in Render (**Environment**) with details from your email provider, for example the
Ogun State mail server, Microsoft 365, Google Workspace, or a sending service such as Brevo, Mailgun or
Amazon SES. Use port `587` with `SMTP_SECURE` left `false`, or port `465` and change `SMTP_SECURE` to `true`.
Then do a password reset for your own account to confirm mail arrives.

## 8. Switching from the free trial to Starter

1. In Render open the Blueprint (**Blueprints → the BIT_CNII blueprint → Settings**) and change the
   Blueprint path from `render.free.yaml` to `render.yaml`. Save and **Sync**: Render moves the service
   to Starter.
2. If Render refuses to change it in place, create a new Blueprint with `render.yaml` as in step 3
   (same values; the database and the files stay in Neon, so nothing is lost) and delete the free service.

**Staying on the free plan instead:** create a free monitor at an uptime service (for example
UptimeRobot or cron-job.org) that opens `https://<your Render address>/api/v1/health` every 10 minutes.
That keeps the server from sleeping. Render's 750 free hours a month cover one server running all the
time. With materials in Neon storage, nothing is lost when the free server restarts.

## 9. Updating the site later

Push to the `main` branch on GitHub. Vercel rebuilds the website and Render rebuilds the server. Each
time the server starts it applies any new database changes before taking traffic, so there are no
manual database steps.

## Backups

* **Exports:** during registration, download the full participant list (**Reports**) at least daily and
  keep it somewhere safe.
* **Neon:** Neon can restore the database to an earlier point in time (its *Backup & Restore* feature).
  How far back depends on the Neon plan. Check it in the Neon dashboard before the event.
* **Uploaded materials** live in the Neon `event-materials` bucket. Keep your original files as well.

## Troubleshooting

| What you see | Cause and fix |
|---|---|
| Home page loads but shows an error or no event details | The server isn't reachable. Check the Render service is *Live* and the address in `frontend/vercel.json` matches it. On the free plan, wait a minute and reload: it was asleep. |
| "Request origin not allowed" when registering or signing in | `FRONTEND_URL` in Render doesn't match the address in the browser exactly (`https`, no trailing `/`). |
| Render log: `Invalid environment configuration` | The log lists the setting at fault. Fix it under **Environment**. |
| Render log: can't reach or authenticate to the database | Re-copy the Neon string with pooling **off** (the `DATABASE_URL_UNPOOLED` value). Check nothing was cut off when pasting. |
| Render log: `ADMIN_INITIAL_PASSWORD is too weak` | Use 12+ characters with upper-case, lower-case, a number and a symbol. |
| Audit log shows the same unfamiliar IP for everyone | Rate limits would then treat all visitors as one. In Render set `TRUST_PROXY` to `3` (one more proxy than expected) and test again, or ask a developer to check. |
| Large uploads fail but small ones work | Vercel may limit large requests forwarded to Render. Keep files smaller or lower **Max upload size** in the admin settings. |
| Uploaded materials disappear after a restart | Object storage isn't in use: the log says `stored in the upload directory`. Set `MATERIALS_BUCKET` and the four `AWS_*` values (step 3). |
| Health check shows `"storage":"fail"` | The bucket can't be reached. Check the `AWS_*` values were pasted completely and the bucket name matches. The log line `Storage check failed` names the error. |
| Render log: `MATERIALS_BUCKET is set, so … must be set too` | One of the `AWS_*` values is missing. Add it under **Environment**. |
