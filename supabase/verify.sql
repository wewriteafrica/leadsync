-- LeadSync verification: read-only. Paste into the Supabase SQL Editor and Run.
-- The SQL Editor shows a result tab per statement; check them all.
-- Nothing here changes data.

-- ===== 1. TENANTS AND RECORDS =====
select
  (select count(*) from public.businesses)                          as tenants,
  (select count(*) from public.businesses where module = 'hms')     as hms_tenants,
  (select count(*) from public.leads)                               as leads,
  (select count(*) from public.sales)                              as sales,
  (select count(*) from public.hms_workspaces)                      as clinic_workspaces,
  (select count(*) from public.hms_members)                         as clinic_members,
  (select count(*) from public.sheet_sync_jobs)                     as queued_sheet_jobs;

-- ===== 2. TENANT DETAIL =====
select b.name, b.module, b.currency, b.timezone,
       (select count(*) from public.leads l where l.business_id = b.id) as leads,
       (select count(*) from public.sales s where s.business_id = b.id) as sales
from public.businesses b
order by b.module, b.name;

-- ===== 3. ROW LEVEL SECURITY IS ON FOR EVERY TABLE =====
select c.relname as table_name, c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- ===== 4. TABLE PRIVILEGES =====
-- auth_select must be true everywhere except hms_members, which is granted
-- select so a signed-in user can read their own clinic row and be routed.
select t.name as table_name,
       has_table_privilege('anon',          t.name, 'SELECT') as anon_select,
       has_table_privilege('authenticated', t.name, 'SELECT') as auth_select,
       has_table_privilege('authenticated', t.name, 'INSERT') as auth_insert,
       has_table_privilege('authenticated', t.name, 'UPDATE') as auth_update,
       has_table_privilege('authenticated', t.name, 'DELETE') as auth_delete
from (values
  ('public.businesses'), ('public.business_members'), ('public.leads'), ('public.sales'),
  ('public.sheet_sync_jobs'), ('public.platform_admins'), ('public.hms_members'), ('public.hms_workspaces')
) as t(name);

-- ===== 5. FUNCTION EXECUTE PRIVILEGES =====
-- anon_execute for the two policy helpers must be true, otherwise an anonymous
-- request fails with 42501 instead of returning an empty list.
-- queue_sheet_copy and enforce_module_owner are trigger-only and must NOT be
-- executable by anon or authenticated.
select p.proname as function_name,
       has_function_privilege('anon',          p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('has_business_role', 'is_platform_admin', 'queue_sheet_copy', 'enforce_module_owner')
order by p.proname;

-- ===== 6. TRIGGERS =====
select c.relname as table_name, t.tgname as trigger_name
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and not t.tgisinternal
order by c.relname, t.tgname;

-- ===== 7. THE PLATFORM OWNER (the one that matters) =====
-- Must return exactly one row with your email. Zero rows means the address in
-- seed.sql did not match a login, so sign-in would show
-- "Your account has no workspace assigned yet".
select u.email, u.id as user_id, p.created_at as owner_since
from public.platform_admins p
join auth.users u on u.id = p.user_id
order by p.created_at;
