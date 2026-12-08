# User guide

## Participants (public website)

1. Open the website and choose **Register now**.
2. Fill in the form. Required fields are marked; organisation and LGA can be searched by typing. If your
   organisation is not listed, choose **"My organisation isn’t listed"** and type it.
3. Read the privacy notice, tick the box and submit.
4. The confirmation page shows your **registration number** and **digital badge**. Save it with **Image** or
   **PDF**, or print it. Bring it (on your phone or printed) to the event.
   If you gave an email address and the server has email set up, you also get a confirmation email with your
   registration number and a link back to your badge.
5. Lost it? Use **Find my registration** with your registration number and phone number.

Registering twice with the same email or phone number is blocked (depending on the settings); the form tells you
and links to **Find my registration**.

## Signing in (staff)

Go to `/admin`. New accounts receive a one-time link to set a password. Passwords need 12+ characters with
upper-case, lower-case, a number and a symbol. You are signed out after 60 minutes without activity (warning
shown 5 minutes before). Five wrong passwords lock the account for 15 minutes — an administrator can unlock it
under **Users**. Use **Forgot your password?** on the sign-in page if needed.

What you see depends on your role (see SECURITY.md for the full table).

## Dashboard and analytics

Live figures from the database: registrations (total, today, this week), check-ins, sectors, LGAs and
organisations represented. Use **Today**, **Last 7 days** or dates to filter. Each chart has a table view
(table icon).

## Participants

* **Search** by name, registration number, email, phone or organisation; **Filters** for sector, LGA,
  organisation, check-in status, status, source, dates and archived records. Click a column header to sort;
  **Columns** hides/shows columns (remembered on your device).
* Click a row to open the record: **Edit**, **Check in**, **Open badge**, **Archive** / **Restore**, mark as a
  duplicate of another registration number. Every change is recorded.
* Select rows for **Bulk actions** (check in, change status, archive, restore) or to export only those rows.
* **Register participant** adds walk-ins or assisted registrations, even when public registration is closed. If
  a possible duplicate is found you can open the existing record or knowingly create a separate one.

## Check-in (event day)

1. Open **Check-in** on a phone or tablet (HTTPS required for the camera).
2. **Scan QR** → **Start camera** and point at the badge. The participant's details appear; press **Check in**.
   Turn on **fast lane** to check in immediately on each scan.
3. **Manual**: type the registration number, or search by name/phone/organisation.
4. Colours: green = checked in; amber = already checked in (shows when and by whom); red = not found, archived,
   cancelled or duplicate. Supervisors (override permission) can **Override & check in** with a reason, or
   **Undo** a check-in.

## Reports and exports

**Reports & exports** offers ready-made reports (full register, attendance list, not checked in, manual
registrations) and a custom report. Formats: Excel, CSV (opens in Excel; Yoruba characters preserved), PDF.
Exports contain all matching records, not just one page, and are logged in the audit log. Exports contain
personal data — store and share them only as permitted by the privacy notice.

## Event settings (Event Administrator / Content Manager)

* **Event details**: title, theme, date and times (WAT), countdown, venue and map link, public contact.
* **Registration**: open/close switch, optional opening/closing times, closed message, duplicate rules,
  confirmation message, privacy notice and full privacy policy.
* **Website content**: about text, background and legal framework, policy pillars, mandate, objectives and
  stakeholder groups (with icons).
* **Agenda**: add, edit, delete and reorder programme items.
* **Materials**: upload PDF/Word/PowerPoint/Excel files, then **Publish** to make them downloadable on the
  website (optionally also on the confirmation page). **Unpublish** removes public access immediately.

## Dropdown lists

Manage titles, stakeholder sectors, LGAs, organisation lists and designations. Add options, rename, reorder
(arrows), tick **Ask for details** for "Other"-type options, and switch options off to hide them from new
registrations. Options already used by registrations cannot be deleted — switch them off instead. Changes appear
on the registration form immediately.

## Administration (Super Administrator)

* **Users**: add users (setup link), edit roles, reset passwords (one-time link), unlock, deactivate/activate.
* **Roles & permissions**: adjust built-in roles or create new ones; the matrix shows who can do what.
* **Audit log**: filter by action, outcome and date; click a row for details. Entries cannot be changed.
* **System settings**: upload size limit and allowed file types.
