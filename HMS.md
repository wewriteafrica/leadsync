# LeadSync HMS

Open `/hms`. Existing LeadSync data and screens are unchanged. HMS has its own clinic identity, account roles and storage. Clients never select or see other businesses.

There is no clinic sign-in page. Sign in once at `/`; the app resolves your membership and sends clinic-only accounts here. A session with no active clinic assignment sees an access notice instead of the workspace.

## Local preview

When Supabase is not configured, sign in at `/` with these synthetic demo accounts and password `LeadSyncDemo1!`. Clinic demo accounts are clinic-only and are redirected to `/hms`:

- `clinic@leadsync.demo`: clinic admin
- `frontdesk@leadsync.demo`: reception
- `doctor@leadsync.demo`: Dr. Kwame Asare
- `doctor2@leadsync.demo`: Dr. Efua Boateng

Use sample data only. Demo data is persisted in a separate IndexedDB database (`leadsync-hms-demo`). All demo accounts share one synthetic clinic; doctor views are projections, not security boundaries on a shared browser. Never store real patient details in this mode. Live patient records are not cached to IndexedDB.

## Flows

1. Admin sets the clinic name and new-folder fee in Settings, in GHS. Default fee is zero until configured; reception cannot change it.
2. Register a patient with full name, DOB, phone, address, next of kin, kin phone, optional Ghana Card, optional photo, NHIS and private insurance details. Ghana Card is optional to allow patients without one; when supplied its format is checked. Photos are PNG/JPEG/WebP, at most 200 KB. No identity or coverage verification is implied.
3. WhatsApp consent requires Yes or No without a default. The decision, phone and timestamp are recorded; editing allows withdrawal. There is no connected messaging provider and no outbound messages are sent.
4. An optional folder charge is created once on initial registration. It is unpaid until an actual payment is recorded in the patient profile. Retrying registration does not create a second charge. Later edits never retroactively add a new-folder charge.
5. Book an appointment for an active doctor. Doctor time overlaps are rejected, and booked appointments can be rescheduled, cancelled or marked absent.
6. Check in a booked appointment on its scheduled day, or create a walk-in visit. Select self pay, company, NHIS or insurer. Membership details are required for NHIS/private insurance. Payer name and details are snapshotted on the visit. Expiry is flagged without pretending to verify eligibility.
7. Check-in and queue creation save atomically. Clinic-day queue numbers are assigned once. A patient can have only one active visit. Doctor starts consultation, adds an optional summary and completes the visit, which also completes a linked appointment.
8. Corporate and Insurers are managed directories, not claims integrations. Deactivation preserves old visits and removes entries from new payer choices. Staff doctor profiles drive scheduling. Changing a profile does not create an auth account or change authenticated access.

All clinic date/time input uses Africa/Accra (UTC/GMT), not the browser timezone. Lists refresh every 20 seconds while no form/profile is open; manual refresh is available. Demo mutations use one IndexedDB transaction; live mutations use optimistic revision checks. Keep forms open and refresh on a concurrency conflict, then retry. Visit IDs and command IDs prevent duplicate retries. Queue sequence is per clinic and calendar day, not per doctor.

## Live backend setup

1. Preserve/apply the existing LeadSync migrations. Apply `supabase/migrations/202611120001_hms.sql` using a trusted administrator.
2. Configure existing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Add `SUPABASE_SERVICE_ROLE_KEY` on the server only. Never use a NEXT_PUBLIC prefix for it or expose it to browser code.
3. Create a row in `hms_workspaces`, optionally linked to the existing business_id. The default state is an empty clinic. Configure a human-readable clinic name in Settings after login.
4. Provision Supabase Auth users through a trusted administrative process. Insert `hms_members` entries with user_id, clinic_id, role (`admin`, `receptionist`, `doctor`) and display_name. Each account belongs to one clinic. For doctors, create an active doctor profile via Staff and copy its `state.staff[].id` into `hms_members.doctor_id`. Doctor email/name alone is not an authorization binding. Membership changes and login invitations are not implemented in the browser.
5. Test using two independent clinic memberships and two doctor memberships before entering real data. Confirm direct browser table reads/writes are denied. Check backup, retention and deployment requirements for your clinic before real patient use.

`/api/hms` validates the Supabase JWT on every request. It resolves the active clinic membership from the database, never accepts a clinic ID or role from the browser, and checks doctor profile activation. Browser database roles have no direct access to HMS workspace documents or memberships. Only the server uses the service key. Every write passes the same Zod schemas and role/transition validation used by tests. Doctors receive only their appointments, visits and related patients; reception does not receive clinical notes. Clinic admins see their own clinic only. An append-only-by-application audit entry (actor, action, target, timestamp, command ID) is saved in the same atomic document update as the mutation. This is not a tamper-proof external audit service.

This first version uses a clinic JSON document with optimistic revision control to make related registration, charges, appointment and queue changes atomic. It is suitable for a pilot; normalize and index high-volume clinical data before a large deployment. Uploaded patient photos are held within the protected clinic document, not public media URLs. The production API/database setup has not been exercised without supplied Supabase credentials. RLS blocks browser table access; server authorization is enforced in the route and shared domain reducer.

## Out of scope / not connected

- WhatsApp provider, templates and actual message delivery
- NHIS/insurer eligibility checks, claims submission, corporate invoicing and general clinical billing (folder charges/payments work)
- Prescriptions, laboratory, dispensing and inpatient care
- Self-service user invitations, password provisioning and changing authenticated role assignments
- Offline cold starts or closed-app background sync

## Validation

`npm run lint`, `npx tsc --noEmit`, `npm run build`

`node --experimental-strip-types --test tests/hms.test.mjs`

Tests cover duplicate registration, folder charges, WhatsApp consent/withdrawal, appointment overlap, atomic check-in, queue transitions, doctor scope, role restrictions, payer snapshots, note redaction and bounded payments.
