# LeadSync

Next.js App Router, React, TypeScript, Tailwind and existing shadcn Base UI components.

## Run
`npm install`, then `npm run dev`. Open http://localhost:3000. `npm run lint`, `npx tsc --noEmit`, and `npm run build` validate the app.

## Install on a Windows laptop (desktop icon, starts at sign-in)
1. Install Node.js LTS (20 or newer) from https://nodejs.org.
2. Copy the project folder to the laptop (or `git clone` it), for example to `C:\LeadSync`.
3. Copy `.env.local` from a computer that already runs LeadSync into that folder. It is not in git and holds the Supabase keys, so copy it by USB or another private channel, never by email or chat.
4. Double-click `scripts\install-leadsync.cmd`. It installs packages, builds the app, adds a **LeadSync** icon to the desktop, adds **LeadSync server** to Windows Startup, and starts LeadSync. Sign in once online on that laptop so it can work offline later.

The icon opens LeadSync in its own window (http://localhost:3000) and starts the server first if needed; after a code update it rebuilds automatically. Close the minimized **LeadSync server** window to stop it. Run `scripts\install-leadsync.cmd -NoAutoStart` to skip starting at sign-in, or `-Uninstall` to remove both shortcuts. Port 3000 must be free (do not run `npm run dev` at the same time).

`.env.local` with `SUPABASE_SERVICE_ROLE_KEY` gives full access to every tenant's data. Any laptop that runs the server holds that key: only install it on a computer you control. For a client's own computer, deploy the app to a hosted URL instead and install that site from the browser (Edge: Apps > Install this site as an app), which gives the same desktop icon and offline support without the key on their machine.

## Current behavior
Supabase must be configured for authentication and workspace access. LeadSync caches authenticated workspace data in IndexedDB for reconnect sync.

Sale value sums total_amount; collected revenue sums amount_paid. Customer counts deduplicate phone within a business and customer type in the selected period. A person can appear in both new and recurring categories. Currency totals are never combined across currencies. Date filters are inclusive calendar dates; entry defaults use business timezone. Businesses default to GHS (Ghana cedi); the platform owner can change any tenant's currency in Manage business.

## Sign in

There is one sign-in page (`/`) and one password reset page (`/reset-password`), shared by both products. Authentication is a single Supabase user pool; membership decides where you land. After sign in the app resolves `public.platform_admins`, `public.business_members` and `public.hms_members` for that user: a platform owner or business member opens the LeadSync workspace, a clinic-only account is sent to `/hms`, and an account with no assignment is told to ask an administrator. Someone who holds both sees a product link in the sidebar of each workspace. There is no sign-up: accounts and memberships are provisioned by SQL or the service role.

Password fields have a show/hide control. Once signed in, the account menu in the sidebar (LeadSync and Clinic / HMS) offers **Change details** (display name, under Settings), **Change password**, and **Sign out**. A password change calls `auth.updateUser` for the signed-in account and keeps the current session.

The sign-in card is `src/components/ui/clean-minimal-sign-in.tsx` (`SignIn2`), rendered by `src/components/features/auth.tsx`. It is email and password only: there is no social or third-party sign-in, and the form validates locally (`noValidate`) so messages are consistent. The same card style is used on `/reset-password`.

## Backend connection
Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local using the existing .env.example (legacy NEXT_PUBLIC_SUPABASE_ANON_KEY still works). Never place a service role key in public variables. Existing tables and RLS are used directly by the authenticated Supabase client. Password sign in, recovery, record reads, edits and reconnect sync are implemented but not verified against a deployed project. Configure the /reset-password redirect in Supabase Auth.

The original migration is preserved. Review and apply 202611090002_scoped_access_and_sync.sql after it. This adds own-record reads/edits for receptionists and transactional Sheets jobs. Provision initial business memberships through a trusted administrative process. Client admins only access their assigned business. Business creation, staff invitation delivery and membership changes require a trusted server endpoint; production provisioning is not implemented. The UI saves invitation drafts, never claims delivery. Dashboard UI is unavailable to receptionists; RLS restricts them to their own operational records.

202611160003_own_membership_read.sql lets a signed-in user read their own `hms_members` row so the single sign-in page can route them to the right product. Clinic documents stay unreachable: `hms_workspaces` has no policy for regular users, and `/api/hms` still resolves membership server-side with the secret key.

Apply every file in `supabase/migrations` in filename order. `202611260001_whatsapp_messaging.sql` adds `whatsapp_consent` / `whatsapp_consent_at` to leads and sales plus the messaging tables; without it every record save is rejected with a schema-cache error, and the app reports that the workspace is missing the WhatsApp consent update.

IndexedDB stores are separated by authenticated user ID. Each successful online load also stores the role and product access it verified, valid for 30 days, so a cold start without a connection opens the same account from the device copy. A device that has never loaded the workspace online cannot open offline, and signing out removes that device door. Entries keep their UUID during retries and are upserted on the server by primary key. This prevents duplicate rows after uncertain network responses. Edits use last write wins; multi-device conflict resolution is not implemented. Do not use shared browser profiles for sensitive data. Clearing browser storage deletes unsynced records.

## Invoices
Every sale has an **Invoice** button that opens a print-ready invoice (print it, or choose "Save as PDF" as the printer). Printing needs no connection. Run `supabase/migrations/202612020001_invoice_numbers.sql` once to turn on running numbers per business (INV-0001, INV-0002). The database assigns the number when the sale uploads, so a sale still on the device prints as a draft. Before the migration has run, every invoice prints as a draft and sales save as usual. The invoice always reflects the sale as it is now; editing a sale keeps its number. There are no tax lines.

## Roles

`platform_admin` is the platform owner. It is not a business role: the account lives in `public.platform_admins` (no client write access) and is the only role that can create, edit or delete businesses, choose whether a tenant runs the default LeadSync workspace (`businesses.module = 'leadsync'`) or Clinic / HMS (`'hms'`), and read every tenant's records for reporting. Tenant records stay tenant-owned: leads, sales and imports are authored by tenant staff, so the console shows records without offering to add or edit them. The business roles are `client_admin` (tenant admin) and `receptionist` (own records only), scoped by `business_members` and RLS. Clinic / HMS has its own roles `admin`, `receptionist` and `doctor` (`hms_members`).

Bootstrap the first owner after running the migrations:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'owner@example.com';
```

Only SQL or the service role can insert a platform admin; the browser cannot promote itself.

## Clinic / HMS
Patient photos are taken with the device camera (`getUserMedia`) or uploaded as PNG, JPEG or WebP up to 200 KB. Live capture needs a secure context (HTTPS or localhost) and camera permission; when the camera is blocked or missing the form stays usable and points to the upload option. A capture is downscaled to at most 512 px on its long edge and JPEG-compressed until it fits the 200 KB limit. The live preview is never stored — only the captured frame is saved with the patient record, and the camera track is stopped when capture is done or cancelled.

## Sheets integration still required
Implement server-owned OAuth/service-account storage, spreadsheet mappings, a retryable worker consuming sheet_sync_jobs, and health reporting. The browser never calls Sheets with private credentials. The new database trigger creates pending jobs transactionally. Workers must update by record UUID rather than blindly append, handle concurrent claims, and mark jobs synced only after Sheets acknowledges. Current UI deliberately reports Sheets not connected and never marks entries as synced to Sheets.

Offline use needs a production build (`npm run build` then `npm start`): `next dev` deliberately skips the service worker so edited code is never served stale. A service worker (`public/sw.js`) caches the app shell for `/` and `/hms`, and the workspace opens from IndexedDB with a visible "Working offline" notice. Leads and sales can then be recorded with no connection; on reconnect the device records push first and the workspace pulls what other devices recorded meanwhile. Background sync while the app is closed is not implemented: open the app to drain the queue.

The automotive workspace (customers, cars, conversions, check-in/check-out) also works offline. Automotive records already persist as an idempotent command ledger, so `src/lib/automotive/offline.ts` mirrors each business's state in IndexedDB, applies commands locally as an outbox, and replays them to the server when a connection returns (the server dedups by command id, and a revision conflict from another device is retried against the fresh state — only a command the server still refuses is dropped and reported). The Customers / Cars / Visits screens show how many offline changes are waiting and sync automatically on reconnect. Clinic / HMS remains server-only and says so instead of failing as an access denial. A device that has never opened a workspace online cannot edit it offline, because there is no local copy yet.

CSV and XLSX imports require template column names, ISO dates, and a maximum of 1,000 rows / 5 MB. Correct all invalid rows before confirmation. File exports escape leading spreadsheet formula characters. Reimporting a file intentionally creates new records; transport retries preserve IDs. Live staff/profile management and Sheets integration remain connection work, not production-complete services.

## SMS (mNotify)

LeadSync, Automotive and Clinic businesses can send SMS through mNotify from the **Messages** page.

1. Run `supabase/migrations/202612090001_sms.sql` once in the Supabase SQL editor.
2. Add `MNOTIFY_API_KEY=` (from your mNotify dashboard) to `.env.local` on the server, then restart. Never put the key in the browser or in git.
3. Register a sender name (up to 11 characters) in mNotify and wait for approval. An admin then enters it on the Messages page.
4. Optionally turn on **automatic confirmations and next-day reminders** there.

Rules:
- Only people who agreed to WhatsApp updates (leads and sales `whatsapp_consent`; patients "WhatsApp: yes") can receive SMS. The server checks this again on every send.
- Only Ghana numbers are sent. Staff send to one person; only admins send to groups. Clinic doctors do not send SMS.
- Automatic messages are checked when staff open the app (at most hourly per device) and when a booking is saved. Each one is sent once, and a failed one is retried at the next check. They contain no clinical details.
- Every send is logged with its mNotify campaign id and credits on the Messages page.
