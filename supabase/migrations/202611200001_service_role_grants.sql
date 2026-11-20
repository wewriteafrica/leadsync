-- Table privileges for the server-only APIs.
--
-- /api/hms and /api/automotive call PostgREST with the service role key so they
-- can read tables that are revoked from browser roles. The service role bypasses
-- row level security, but it still needs table privileges; on this project the
-- default privileges do not include it, so the APIs failed with
--
--   42501  permission denied for table business_members
--
-- before any query ran. These grants restore the standard Supabase behaviour
-- (service role: full access to public) without exposing anything to anon or
-- authenticated, whose least-privilege grants live in 202611160005.

grant usage on schema public to service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Keep future tables working without another migration.
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

-- Result grid: every row must read true for the server APIs to work.
select t.name as table_name,
       has_table_privilege('service_role', t.name, 'SELECT') as service_role_select
from (values
  ('public.businesses'), ('public.business_members'), ('public.leads'),
  ('public.sales'), ('public.tenant_services'), ('public.automotive_workspaces'),
  ('public.hms_workspaces'), ('public.hms_members'), ('public.platform_admins')
) as t(name)
order by t.name;
