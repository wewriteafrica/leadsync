-- Isolated HMS workspace. Existing LeadSync tables and policies are unchanged.
create table public.hms_workspaces (
  id uuid primary key default gen_random_uuid(),
  business_id uuid unique references public.businesses(id),
  state jsonb not null default '{"version":1,"name":"Clinic","folderFee":0,"patients":[],"appointments":[],"visits":[],"staff":[],"companies":[],"insurers":[],"charges":[],"audit":[]}'::jsonb,
  revision bigint not null default 0,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(state) = 'object'),
  check (jsonb_typeof(state->'patients') = 'array'),
  check (jsonb_typeof(state->'appointments') = 'array'),
  check (jsonb_typeof(state->'visits') = 'array')
);
create table public.hms_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  clinic_id uuid not null references public.hms_workspaces(id),
  role text not null check (role in ('admin','receptionist','doctor')),
  display_name text not null,
  doctor_id text,
  active boolean not null default true,
  check (role <> 'doctor' or (doctor_id is not null and length(doctor_id)>0))
);
create index hms_members_clinic_idx on public.hms_members(clinic_id);
alter table public.hms_workspaces enable row level security;
alter table public.hms_members enable row level security;
-- No browser role can read a clinic document or write memberships directly.
-- /api/hms validates the Supabase JWT, resolves membership server-side, scopes
-- doctor reads and validates commands before using the server-only service key.
revoke all on public.hms_workspaces from anon, authenticated;
revoke all on public.hms_members from anon, authenticated;
grant all on public.hms_workspaces to service_role;
grant all on public.hms_members to service_role;
-- Account provisioning is a trusted server/admin operation, not a staff UI edit.
