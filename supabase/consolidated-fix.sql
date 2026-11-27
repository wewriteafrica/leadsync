-- =====================================================================
-- LeadSync consolidated repair — idempotent, safe to re-run in full.
--
-- Pasting the whole block is fine. Every statement is idempotent
-- (create-or-replace / if-not-exists / drop-then-create), so re-running
-- never duplicates tables, policies, functions or grants.
--
-- What this fixes, in order:
--   1. The RLS helper has_business_role() that the WhatsApp (and every
--      other) migration's policies call but that the WhatsApp file does
--      not itself define. Its absence is what produced
--      "syntax error at or near "business_role"" in the SQL editor.
--   2. The WhatsApp tables, consent columns and policies from
--      202611260001_whatsapp_messaging.sql (made fully idempotent, so a
--      partial earlier run that already created the tables is fine).
--   3. The additive grants / hardening / currency-default migrations.
-- =====================================================================


-- ---------------------------------------------------------------
-- 1. Repair the RLS helper functions (idempotent).
-- ---------------------------------------------------------------
create or replace function public.has_business_role(target_business uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = (select auth.uid())
  );
$$;

-- Policy helpers must be executable by the roles policies run for.
grant execute on function public.has_business_role(uuid, text[]) to authenticated;
grant execute on function public.has_business_role(uuid, text[]) to anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_platform_admin() to anon;
-- Keep them out of the public catch-all as the hardening step intended.
revoke execute on function public.has_business_role(uuid, text[]) from public;
revoke execute on function public.is_platform_admin() from public;


-- ---------------------------------------------------------------
-- 2. WhatsApp feature (202611260001_whatsapp_messaging.sql), idempotent.
-- ---------------------------------------------------------------
create table if not exists public.whatsapp_connections (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  phone_number_id text,
  display_phone_number text,
  status text not null default 'not_connected' check (status in ('not_connected','pending','connected','suspended')),
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  recipient_name text not null,
  recipient_phone text not null,
  template_name text not null,
  rendered_body text not null,
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed','replied')),
  provider_message_id text unique,
  failure_reason text,
  created_by uuid references auth.users(id),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_messages_business_created_idx on public.whatsapp_messages(business_id, created_at desc);

alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_messages enable row level security;

drop policy if exists "members read whatsapp connection" on public.whatsapp_connections;
create policy "members read whatsapp connection" on public.whatsapp_connections for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
drop policy if exists "admins manage whatsapp connection" on public.whatsapp_connections;
create policy "admins manage whatsapp connection" on public.whatsapp_connections for all
  using (public.has_business_role(business_id, array['client_admin']))
  with check (public.has_business_role(business_id, array['client_admin']));
drop policy if exists "members read whatsapp messages" on public.whatsapp_messages;
create policy "members read whatsapp messages" on public.whatsapp_messages for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));

alter table public.leads add column if not exists whatsapp_consent boolean not null default false;
alter table public.leads add column if not exists whatsapp_consent_at timestamptz;
alter table public.sales add column if not exists whatsapp_consent boolean not null default false;
alter table public.sales add column if not exists whatsapp_consent_at timestamptz;


-- ---------------------------------------------------------------
-- 3. Grants so the policies, clients and server APIs can read/write.
-- ---------------------------------------------------------------
-- Browser roles: tenant members (per the RLS policies) and platform admins.
-- The RLS policies decide who may read vs. manage; these table privileges let
-- client admins actually write a connection and members read messages.
grant select, insert, update, delete on public.whatsapp_connections to authenticated;
grant select on public.whatsapp_messages to authenticated;
grant all privileges on public.whatsapp_messages to service_role;
grant all privileges on public.whatsapp_connections to service_role;
grant select on public.whatsapp_messages to authenticated;
grant all privileges on public.whatsapp_messages to service_role;

-- Server-only APIs (service role) read healthy on every table.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;


-- ---------------------------------------------------------------
-- 4. Currency default (202611190001_ghana_cedis.sql), idempotent.
-- ---------------------------------------------------------------
alter table public.businesses alter column currency set default 'GHS';
update public.businesses set currency = 'GHS' where currency is null;


-- ---------------------------------------------------------------
-- Verification. Every row under "ok" should read true.
-- ---------------------------------------------------------------
select
  exists(select 1 from pg_proc where proname = 'has_business_role'  and pronamespace = 'public'::regnamespace) as has_business_role_ok,
  exists(select 1 from pg_proc where proname = 'is_platform_admin'  and pronamespace = 'public'::regnamespace) as is_platform_admin_ok,
  exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'whatsapp_connections') as connections_table_ok,
  exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'whatsapp_messages')     as messages_table_ok,
  exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leads' and column_name = 'whatsapp_consent') as leads_consent_ok,
  exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sales' and column_name = 'whatsapp_consent') as sales_consent_ok;