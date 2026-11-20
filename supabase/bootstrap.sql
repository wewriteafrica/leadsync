-- LeadSync one-shot bootstrap for a fresh Supabase project.
-- Generated from supabase/migrations in order on 2026-11-18.
-- Run once in the Supabase SQL Editor, then never edit this file;
-- future schema changes belong in supabase/migrations.

-- ===== supabase/migrations/202611090001_initial_schema.sql =====
-- LeadSync initial multi-tenant schema
create extension if not exists pgcrypto;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'UTC',
  currency char(3) not null default 'GHS',
  created_at timestamptz not null default now()
);

create table public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('client_admin', 'receptionist')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  phone text not null,
  lead_date date not null default current_date,
  source text not null,
  status text not null default 'new',
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  phone text not null,
  purchase_date date not null default current_date,
  product_or_service text not null,
  customer_type text not null check (customer_type in ('new', 'recurring')),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total_amount),
  payment_status text not null check (payment_status in ('unpaid', 'partial', 'paid', 'refunded')),
  payment_method text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sheet_sync_jobs (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  record_type text not null check (record_type in ('lead', 'sale')),
  record_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'synced', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  synced_at timestamptz,
  unique (record_type, record_id)
);

create index leads_business_date_idx on public.leads (business_id, lead_date desc);
create index sales_business_date_idx on public.sales (business_id, purchase_date desc);
create index sheet_sync_pending_idx on public.sheet_sync_jobs (created_at) where status in ('pending', 'failed');

create function public.has_business_role(target_business uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.leads enable row level security;
alter table public.sales enable row level security;
alter table public.sheet_sync_jobs enable row level security;

create policy "members read assigned businesses" on public.businesses for select
  using (public.has_business_role(id, array['client_admin','receptionist']));
create policy "admins manage assigned business" on public.businesses for update
  using (public.has_business_role(id, array['client_admin']))
  with check (public.has_business_role(id, array['client_admin']));
create policy "members read business membership" on public.business_members for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "client admins manage membership" on public.business_members for all
  using (public.has_business_role(business_id, array['client_admin']))
  with check (public.has_business_role(business_id, array['client_admin']));
create policy "assigned staff read leads" on public.leads for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "assigned staff create leads" on public.leads for insert
  with check (public.has_business_role(business_id, array['client_admin','receptionist']) and created_by = (select auth.uid()));
create policy "assigned staff update leads" on public.leads for update
  using (public.has_business_role(business_id, array['client_admin','receptionist']))
  with check (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "admins delete leads" on public.leads for delete
  using (public.has_business_role(business_id, array['client_admin']));
create policy "assigned staff read sales" on public.sales for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "assigned staff create sales" on public.sales for insert
  with check (public.has_business_role(business_id, array['client_admin','receptionist']) and created_by = (select auth.uid()));
create policy "assigned staff update sales" on public.sales for update
  using (public.has_business_role(business_id, array['client_admin','receptionist']))
  with check (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "admins delete sales" on public.sales for delete
  using (public.has_business_role(business_id, array['client_admin']));
create policy "admins read sync jobs" on public.sheet_sync_jobs for select
  using (public.has_business_role(business_id, array['client_admin']));


-- ===== supabase/migrations/202611090002_scoped_access_and_sync.sql =====
-- Additive migration: review and apply after the original schema.
--
-- client_admin is the tenant admin and keeps full per-business access.
-- receptionists are limited to the records they created. Membership mutation
-- must be performed by a trusted invitation service, not a client.
alter table public.business_members drop constraint business_members_role_check;
alter table public.business_members add constraint business_members_role_check check (role in ('client_admin', 'receptionist'));
drop policy "client admins manage membership" on public.business_members;
drop policy "assigned staff read leads" on public.leads;
drop policy "assigned staff read sales" on public.sales;
create policy "scoped lead reads" on public.leads for select using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
create policy "scoped sale reads" on public.sales for select using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
drop policy "assigned staff update leads" on public.leads;
drop policy "assigned staff update sales" on public.sales;
create policy "scoped lead updates" on public.leads for update using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid())) with check (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
create policy "scoped sale updates" on public.sales for update using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid())) with check (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
create function public.queue_sheet_copy() returns trigger language plpgsql security definer set search_path='' as $$ begin
 insert into public.sheet_sync_jobs(business_id,record_type,record_id) values (new.business_id,case when TG_TABLE_NAME='leads' then 'lead' else 'sale' end,new.id)
 on conflict (record_type,record_id) do update set status='pending',last_error=null,synced_at=null;
 return new;
end; $$;
create trigger lead_sheet_copy after insert or update on public.leads for each row execute function public.queue_sheet_copy();
create trigger sale_sheet_copy after insert or update on public.sales for each row execute function public.queue_sheet_copy();


-- ===== supabase/migrations/202611120001_hms.sql =====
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


-- ===== supabase/migrations/202611160001_harden_functions.sql =====
-- Hardening for helper functions created in 202611090001 / 202611090002.
-- Postgres grants EXECUTE to PUBLIC on every new function, which makes these
-- helpers reachable through the Data API. They are only needed by RLS policies
-- (has_business_role) and by triggers (queue_sheet_copy), so narrow the grants.
revoke execute on function public.has_business_role(uuid, text[]) from public, anon;
grant execute on function public.has_business_role(uuid, text[]) to authenticated;

revoke execute on function public.queue_sheet_copy() from public, anon, authenticated;
grant execute on function public.queue_sheet_copy() to service_role;


-- ===== supabase/migrations/202611160002_platform_admin.sql =====
-- Platform owner (super admin).
--
-- platform_admins is deliberately NOT a business role: it is a separate table
-- with no client write access, so a tenant admin can never promote themselves.
-- Bootstrap the first owner with SQL (Supabase SQL Editor):
--
--   insert into public.platform_admins (user_id)
--   select id from auth.users where email = 'owner@example.com';
--
-- A platform admin manages every tenant, reads every record for reporting, and
-- chooses which product a tenant runs: the default LeadSync workspace
-- ('leadsync') or Clinic / HMS ('hms').

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant select on public.platform_admins to authenticated;

-- A platform admin can confirm their own row and nothing else.
create policy "read own platform admin row" on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Security definer avoids recursive RLS checks on platform_admins from the
-- business/record policies below.
create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = (select auth.uid())
  );
$$;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- Which product a tenant runs. Existing businesses keep the default.
alter table public.businesses
  add column module text not null default 'leadsync'
  check (module in ('leadsync', 'hms'));

-- Only the platform owner may change the product a tenant runs. Direct SQL and
-- the service role (no JWT) are still allowed for provisioning.
create function public.enforce_module_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.module is distinct from old.module
     and (select auth.uid()) is not null
     and not public.is_platform_admin() then
    raise exception 'Only the platform owner can change a business product';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_module_owner() from public, anon, authenticated;
create trigger businesses_module_owner before update on public.businesses
  for each row execute function public.enforce_module_owner();

-- Tenant administration.
create policy "platform admins read every business" on public.businesses
  for select to authenticated using ((select public.is_platform_admin()));
create policy "platform admins create businesses" on public.businesses
  for insert to authenticated with check ((select public.is_platform_admin()));
create policy "platform admins update every business" on public.businesses
  for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));
create policy "platform admins delete businesses" on public.businesses
  for delete to authenticated using ((select public.is_platform_admin()));

create policy "platform admins read all membership" on public.business_members
  for select to authenticated using ((select public.is_platform_admin()));
create policy "platform admins add membership" on public.business_members
  for insert to authenticated with check ((select public.is_platform_admin()));
create policy "platform admins change membership" on public.business_members
  for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));
create policy "platform admins remove membership" on public.business_members
  for delete to authenticated using ((select public.is_platform_admin()));

-- Cross-tenant reporting. Platform admins read records; they do not rewrite
-- tenant data, so no insert/update/delete policy is added here.
create policy "platform admins read every lead" on public.leads
  for select to authenticated using ((select public.is_platform_admin()));
create policy "platform admins read every sale" on public.sales
  for select to authenticated using ((select public.is_platform_admin()));

-- Clinic workspaces can be provisioned and inspected by the platform owner
-- without the service key. Every other role still gets zero rows.
alter table public.hms_workspaces
  drop constraint hms_workspaces_business_id_fkey,
  add constraint hms_workspaces_business_id_fkey
    foreign key (business_id) references public.businesses(id) on delete cascade;

grant select, insert, update, delete on public.hms_workspaces to authenticated;
create policy "platform admins manage clinic workspaces" on public.hms_workspaces
  for all to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));


-- ===== supabase/migrations/202611160003_own_membership_read.sql =====
-- The single sign-in page has to know which products an account can open, so a
-- signed-in user may read their OWN clinic membership row (and nothing else).
-- Clinic documents stay unreachable: hms_workspaces has no policy for regular
-- users, and /api/hms still resolves membership server-side with the secret key.
--
-- This mirrors public.platform_admins, where a user may read their own row.
grant select on public.hms_members to authenticated;

create policy "read own hms membership" on public.hms_members
  for select to authenticated
  using (user_id = (select auth.uid()));


-- ===== supabase/migrations/202611160004_anon_policy_helpers.sql =====
-- RLS policies on businesses, business_members, leads, sales and sheet_sync_jobs
-- call public.has_business_role(), and the platform policies call
-- public.is_platform_admin(). Revoking EXECUTE from anon (202611160001,
-- 202611160002) was too broad: Postgres evaluates a policy as the requesting
-- role, so an anonymous request failed with 42501 "permission denied for
-- function has_business_role" instead of returning an empty list.
--
-- Both helpers are SECURITY DEFINER and only ever match the caller's own
-- auth.uid(). Without a JWT that is null, so an anonymous call always returns
-- false and discloses nothing. Granting EXECUTE back restores the intended
-- model: RLS alone decides which rows are visible.
grant execute on function public.has_business_role(uuid, text[]) to anon;
grant execute on function public.is_platform_admin() to anon;


-- ===== supabase/migrations/202611160005_client_grants.sql =====
-- Table privileges for signed-in users.
--
-- Row level security filters rows; it does not grant access. Every policy in
-- 202611090001 assumes the caller already holds the matching table privilege,
-- but those privileges came from Supabase's "default privileges" on the public
-- schema rather than from this repository. That made the app depend on project
-- setup: on a project where the defaults differ (or were reset), a signed-in
-- request fails with
--
--   42501  permission denied for table businesses
--
-- before any policy is evaluated, which looks like a broken sign-in.
--
-- These grants are the least privilege that the policies allow, so RLS remains
-- the only thing deciding which rows a person sees:
--
--   businesses       platform admin: read/create/update/delete; tenant admin: update
--   business_members platform admin: read/create/update/delete; tenant admin: all
--   leads, sales     staff: read/create/update; client admin: delete
--   sheet_sync_jobs  read only; rows are written by the queue_sheet_copy trigger,
--                    which is SECURITY DEFINER
--
-- Deliberately not granted here: anon (signed-out requests keep whatever the
-- project default is), hms_members (own row only, 202611160003),
-- hms_workspaces and platform_admins (already granted explicitly).

grant usage on schema public to authenticated;

grant select, insert, update, delete on public.businesses       to authenticated;
grant select, insert, update, delete on public.business_members to authenticated;
grant select, insert, update, delete on public.leads            to authenticated;
grant select, insert, update, delete on public.sales            to authenticated;
grant select                        on public.sheet_sync_jobs   to authenticated;

-- Result grid: every row must read true. A false means the signed-in app cannot
-- reach that table at all, regardless of RLS.
select t.name as table_name,
       has_table_privilege('authenticated', t.name, 'SELECT') as authenticated_select
from (values
  ('public.businesses'), ('public.business_members'), ('public.leads'),
  ('public.sales'), ('public.sheet_sync_jobs'), ('public.platform_admins'),
  ('public.hms_workspaces'), ('public.hms_members')
) as t(name)
order by t.name;

-- ============================================================================
-- 202611190001_ghana_cedis.sql
-- ============================================================================
alter table public.businesses alter column currency set default 'GHS';

update public.businesses set currency = 'GHS' where currency is null;

-- ============================================================================
-- 202611200001_service_role_grants.sql
-- ============================================================================
-- The server APIs (/api/hms, /api/automotive) use the service role, which
-- bypasses RLS but still needs table privileges.
grant usage on schema public to service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

