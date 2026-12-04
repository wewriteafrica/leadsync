# LeadSync HMS

Open `/hms`. Existing LeadSync data and screens are unchanged. HMS has its own clinic identity, account roles and storage. Clients never select or see other businesses.

There is no clinic sign-in page. Sign in once at `/`; the app resolves your membership and sends clinic-only accounts here. A session with no active clinic assignment sees an access notice instead of the workspace.

## Flows

1. Admin sets the clinic name and new-folder fee in Settings, in GHS. Default fee is zero until configured; reception cannot change it.
2. Register a patient with full name, DOB, phone, address, next of kin, kin phone, optional Ghana Card, optional photo, NHIS and private insurance details. Ghana Card is optional to allow patients without one; when supplied its format is checked. Photos are PNG/JPEG/WebP, at most 200 KB. No identity or coverage verification is implied.
3. WhatsApp consent requires Yes or No without a default. The decision, phone and timestamp are recorded; editing allows withdrawal. There is no connected messaging provider and no outbound messages are sent.
4. An optional folder charge is created once on initial registration. It is unpaid until an actual payment is recorded in the patient profile. Retrying registration does not create a second charge. Later edits never retroactively add a new-folder charge.
5. Book an appointment for an active doctor. Doctor time overlaps are rejected, and booked appointments can be rescheduled, cancelled or marked absent.
6. Check in a booked appointment on its scheduled day, or create a walk-in visit. Select self pay, company, NHIS or insurer. Membership details are required for NHIS/private insurance. Payer name and details are snapshotted on the visit. Expiry is flagged without pretending to verify eligibility.
7. Check-in and queue creation save atomically. Clinic-day queue numbers are assigned once. A patient can have only one active visit. The doctor starts the consultation, which opens its own page for vitals, complaint, diagnosis, plan and prescriptions. Drafts can be saved. Completing needs a diagnosis, locks the record and completes a linked appointment; later notes are added with the author and time. Prescriptions print on one page. The app does not check doses, interactions or allergies.
8. Corporate and Insurers are managed directories, not claims integrations. Deactivation preserves old visits and removes entries from new payer choices. Staff doctor profiles drive scheduling. Changing a profile does not create an auth account or change authenticated access.

All clinic date/time input uses Africa/Accra (UTC/GMT), not the browser timezone. Lists refresh every 20 seconds while no form or consultation is open; manual refresh is available. Mutations use optimistic revision checks. Keep forms open and refresh on a concurrency conflict, then retry. Visit IDs and command IDs prevent duplicate retries. Queue sequence is per clinic and calendar day, not per doctor.

### Who sees clinical details

- Doctors: their own visits, plus visits with other doctors for patients they are treating (a shared visit or booking that was not cancelled or missed). They can only record, add notes to and print their own visits.
- Clinic admin: reads everything but cannot start, record or complete consultations, add clinical notes or print prescriptions. An admin can close a consultation its doctor never finished, which cancels the visit and keeps the saved draft. An admin who also treats patients needs a separate doctor login. Reception: allergies and ongoing conditions, but no notes, vitals, diagnosis or prescriptions.
- Allergies and conditions are changed in their own form, which the server refuses if someone else updated them in the meantime.

Patients and consultations open as pages with their own address (`#patient/<id>`, `#visit/<id>`). Every running copy of LeadSync must be on this version before clinical records are entered: older copies do not know these fields and can drop them when they save a patient.

### Where patients come from

Registration asks how the patient heard about the clinic (Meta, WhatsApp, TikTok, Google, Website, Referral, Walk-in, Other or Not known), with room for the advert or the person who referred them. It is required for new patients and can be corrected by editing the patient. The admin dashboard lists patients, completed visits and folder fees paid per source for a registration period. Patients registered before this show as "Not recorded".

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
- Laboratory, dispensing and inpatient care
- Self-service user invitations, password provisioning and changing authenticated role assignments
- Offline cold starts or closed-app background sync

## Validation

`npm run lint`, `npx tsc --noEmit`, `npm run build`

`node --test tests/hms-consultation.test.mjs`

Tests cover drafts, completing and locking a visit, vitals and prescription checks, who can record and add notes, sharing visits between treating doctors, hiding clinical details from reception, and protecting allergies from stale forms.
