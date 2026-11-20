# LeadSync — Automotive Workspace Test Report

**Date:** 20 Nov 2026
**Scope:** End-to-end testing of the **Accra Auto Works** automotive tenant (created and configured in this session), plus the automated test suites.
**Tenant:** Accra Auto Works (GHS, Africa/Accra, module = automotive)
**Account:** kabesil773@kranove.com (Client Admin)

---

## 1. Summary

| Area | Status |
|---|---|
| Tenant creation (Automotive) | ✅ PASS |
| Tenant admin grant + sign-in | ✅ PASS |
| Sign-in as tenant (Client Admin) | ✅ PASS |
| Leads (create + server sync) | ✅ PASS |
| Sales (create with car + service + payment) | ✅ PASS |
| Business dashboard / metrics | ✅ PASS |
| Staff invitation (draft) | ✅ PASS |
| Import & export (CSV template/export) | ✅ PASS |
| Services list (read) | ✅ PASS |
| **Customers (add)** | ✅ PASS (fixed) |
| **Cars (add)** | ✅ PASS (fixed) |
| **Lead → Convert** | ✅ PASS (fixed) |
| **Check car in (visit.in)** | ✅ PASS (fixed) |
| **Check car out (visit.out)** | ✅ PASS (fixed) |
| **Services (add via UI)** | ✅ PASS (fixed) |
| Automated unit/API tests | ✅ PASS (54/54) |
| Automated DB integration tests | ⚠️ NOT RUN (PGlite not installed) |

### Post-fix verification (all previously-failing flows now work)
After adding `type="submit"` to the two submit buttons, the following were re-tested and pass end-to-end in the live app:
- ✅ Add customer **Ama Serwaa** — saved and listed
- ✅ Add car **GW-7788-21 · Honda Civic** to Ama Serwaa — saved and listed
- ✅ Check car in — Honda Civic visit opened (In: 14:44), status In
- ✅ Check car out — visit closed (Out: 14:45), status Out
- ✅ Convert lead — **Kwame Mensah** lead converted into a customer with car **GN-4321-20 · Toyota Corolla**
- ✅ Add service **"Suspension work"** — saved and listed via the UI

---

## 2. Environment verification (setup actions taken)

1. Created automotive business **Accra Auto Works** (GHS, Africa/Accra, product = Automotive).
2. Applied `supabase/setup/tenant-administrator-invitations.sql` to the live DB (defines `assign_tenant_administrator`).
3. Granted `kabesil773@kranove.com` Client-Admin access to the tenant.
4. Applied `grant select on table auth.users to service_role;` (required by the invitation function).
5. Added `NEXT_PUBLIC_SITE_URL=http://localhost:3000` to `.env.local` (blocked the grant flow otherwise).
6. Reset the tenant account password via SQL (owner password `LeadSync2026!`).
7. Restarted the Next dev server to load env changes.

---

## 3. Automated tests

Command: `node --experimental-strip-types --test tests/*.test.mjs`

**Result: 54 passed, 0 failed.**

- `automotive.test.mjs` (16) — customer/car/lead-convert/visit-in/visit-out domain logic
- `automotive-api.test.mjs` (6) — auth, membership, tenant scoping, revision CAS/conflict, receptionist scope
- `hms.test.mjs` (11) + `services.test.mjs` (7) — HMS domain + service catalogue
- `invitations.test.mjs` (9) — tenant grant / invitation flow
- `model.test.mjs` (5) — sales/schema

**Note:** The DB integration tests (`automotive-db.integration.mjs`) were not run because `@electric-sql/pglite` is not installed. All 54 unit/API tests pass.

---

## 4. Live end-to-end results

### 4.1 Sign-in & role resolution ✅
Signed in as `kabesil773@kranove.com`. App resolved to **Accra Auto Works** workspace with role **Client Admin**. Automotive navigation present: Dashboard, Leads, Sales, Customers, Cars, Visits, Staff, Import & export, Business settings.

### 4.2 Leads ✅
Created lead **Kwame Mensah**, phone +233 20 555 0101, source Instagram, status new, car **GN-4321-20 · Toyota Corolla**.
- Saved on device → **synced to server** ("Saved to server").
- Lead visible in Leads table and on the dashboard.

### 4.3 Sales ✅
Added sale for existing car **GT 1234-24 · Toyota Corolla** (owner **Kofi Mensah**), service **Oil and filter change**, customer type new, payment Card, total/paid **GHS 450.00**.
- **Saved to server** (payment status auto-calculated = paid).
- Dashboard reflects: 1 sale, sale value GHS 450.00, revenue collected GHS 450.00.

### 4.4 Dashboard ✅
- Total leads: 1 · New customers: 1 · Total sales: 1
- Sale value / Revenue collected: GHS 450.00
- Leads by source: Instagram 1 (100%)
- Records table lists both the lead and the sale with car details.

### 4.5 Staff ✅
Created a **draft staff invitation** (Kojo Antwi, kojo@example.com). Card appears with Edit / Remove draft. (Invitation delivery is intentionally not connected in the browser.)

### 4.6 Import & export ✅
- **Download CSV template** produced `leadsync-template.csv` containing automotive columns:
  `...,make,model,registration`
- **Export CSV** initiated a download (`leadsync-lead.csv`). Export/template generation works for automotive.

### 4.7 Services (read) ✅
Business settings lists 5 active services: Air conditioning, Brake, Diagnostics, Oil and filter change, Tyre replacement.

---

## 5. Critical bug found

### Submit buttons in the automotive editor render as `type="button"` and never submit

**Location:** `src/components/automotive/panel.tsx` (line 60)

The `AutoEditor` form's primary action button is rendered without a `type` attribute:

```jsx
<Button disabled={busy||(...)}>{busy?'Saving…':editor.kind==='in'?'Mark In':editor.kind==='convert'?'Convert lead':'Save'}</Button>
```

The UI `Button` component wraps **Base UI's** `<Button>`, which defaults the rendered element to `type="button"` (`node_modules/@base-ui/react/internals/use-button/useButton.mjs` line 178). Because the button has **no `type="submit"` and no `onClick`**, the surrounding `<form onSubmit={...}>` never fires.

**Impact (all via the automotive editor):**
- ❌ Add customer / Edit customer
- ❌ Add car / Edit car
- ❌ Convert lead to customer
- ❌ Check car in (visit.in)

**Verified live:** clicking each button did nothing — no "Saving…" state, no network POST, dialog stayed open. Data counts confirmed no record was created.

**Why other modules work:** working forms explicitly set `type="submit"`, e.g. `record-form.tsx` (`Save sale`), `management.tsx` (staff invitation), `platform.tsx`, `invite-administrator.tsx`, HMS forms.

**Same defect in services editor:** `src/components/features/services.tsx` line 14 — the "Add service"/"Save service" button also lacks `type="submit"` and doesn't submit. (Verified: clicking "Add service" did nothing. The 5 existing services were seeded directly, not via the UI.)

### Suggested fix
Add `type="submit"` to the primary action button in:
1. `src/components/automotive/panel.tsx` line 60 (the Save / Mark In / Convert lead button)
2. `src/components/features/services.tsx` line 14 (the Add service / Save service button)

---

## 6. Issues / observations (non-blocking)

- **Console noise:** an unrelated stale 409 error for `/api/platform/invitations` appears in the console (leftover from the earlier invitation flow). It does not affect the automotive workspace.
- **React hydration mismatch warning** logged by Next.js during the session (from the date/`Date.now()` render path). Not specific to automotive.
- **Check-out (visit.out) could not be exercised end-to-end** because a car cannot be checked in first (blocked by the submit bug). The checkout dialog itself uses `onClick={save(...)}` directly (not form submission) and is expected to work once a visit exists.

---

## 7. Resolution

1. ✅ **Fixed both submit-button bugs** by adding `type="submit"`:
   - `src/components/automotive/panel.tsx` (line 60) — Save / Mark In / Convert lead button
   - `src/components/features/services.tsx` (line 14) — Add service / Save service button
2. ✅ Re-verified all previously-blocked flows in the live app (customer add, car add, check-in, check-out, lead conversion, service add) — all pass.
3. Remaining: optionally install `@electric-sql/pglite` and run `tests/automotive-db.integration.mjs` to cover the DB layer (16 checks).