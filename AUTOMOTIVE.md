# Automotive tenant setup

Platform Admin → Tenants → Manage → Product → Automotive → Save business. Invite its administrator through the existing invitation action. Automotive uses `business_members` roles (`client_admin` / `receptionist`), and the existing shared login opens its workspace.

## Deployment

1. Apply existing migrations. If not already applied, run `supabase/setup/tenant-services.sql` once.
2. Run `supabase/setup/automotive.sql` once in the trusted Supabase SQL editor. It adds the Automotive product value, protected workspace storage, car snapshots on leads/sales, and database validation. Existing tenants and records remain intact.
3. Reapply the updated `supabase/setup/tenant-administrator-invitations.sql` to allow invitations for Automotive tenants. This setup is rerunnable and does not remove existing grants.
4. Configure the server-only `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY`, alongside the existing public URL/key. Invitation email also requires its existing site URL/email configuration. Never put server keys in `NEXT_PUBLIC_` variables.
5. Restart the app. Set the tenant to Automotive, sign in with an assigned tenant account, and add services in Business settings.

These SQL scripts have not been applied to a live database by this implementation. Production tenant access and the email flow require the deployment setup above. Existing clients without the new schema must deploy SQL before using Automotive.

## Workflow

- Leads capture the person only: name, phone, source, status and notes. The car is added at Convert lead, where make, model and registration are required; matching customer phone numbers and registered cars are reused. Sync a device-only lead before converting when possible; an offline conversion and later changes stay queued until its lead syncs. The original lead is retained, and the conversion ledger prevents duplicate conversion.
- Add customers manually when there is no lead; add multiple cars under each customer. Registrations are unique within a tenant (case, spaces and hyphens ignored). A car cannot be reassigned to another customer through editing.
- Cars → Check in, or Visits → Check car in: select an active service and arrival time. The input uses the device's local timezone; saved timestamps are UTC and displayed in the business timezone. Arrival cannot be in the future or overlap an earlier visit.
- Visits → Mark Out → Confirm Out records server time. Double checkout is idempotent, and a car can have only one open visit. Completed visits preserve car, customer and service descriptions even after later edits.
- Sales selects an existing customer/car and a tenant service. Payment stays in Sales; checking a car in or out never records a payment automatically. Car History shows visits and linked sales.
- Automotive CSV/Excel templates include make, model and registration. Sales imports require an existing car and matching customer name/phone. Existing LeadSync/HMS behaviour remains separate.

Customers, cars and visits are stored on the server when online; pending changes remain on the device where they were made and are not shared with other devices until synced. Sync uploads leads first, then Automotive changes, then sales that may reference those cars. Records use revision checks to reject conflicting updates rather than silently overwriting another staff member's work. On a conflict, use Refresh records in the open form and retry.

## Lookup data

`public/automotive-makes-models.json` contains 216 makes and 3,640 unique models from https://github.com/gor3a/vehicle-makes-models (downloaded 2026-11-19). It is a sorted projection of the upstream make/model CSV; generations, years and engine details are excluded. Upstream attribution includes autoevolution.com. This adapted reference database is offered under ODbL 1.0 via the public JSON URL, with notices at `/automotive-data-license.txt`. It is separate from private tenant records. Manual entries remain available for missing or differently named vehicles.

## Verification

Run `node --experimental-strip-types --test tests/automotive.test.mjs` for domain checks. Run TypeScript, ESLint, and the existing regression suites before deployment. Live database RLS/trigger verification and authenticated browser checks require a configured tenant.

Validation completed: production build, TypeScript and lint passed; 54 application tests and 16 isolated PostgreSQL integration checks passed. Authenticated visual QA remains unverified: saved login credentials were rejected and the synthetic browser preview timed out. No test preview route remains.

Database tests live in `tests/automotive-db.integration.mjs` and use an optional temporary PGlite installation, not a production dependency. Set `PGLITE_ENTRY` to the installed `@electric-sql/pglite/dist/index.js`, then run `node tests/automotive-db.integration.mjs`. Unit/API regression tests use `node --experimental-strip-types --test tests/*.test.mjs`.
