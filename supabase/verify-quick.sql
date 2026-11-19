-- LeadSync quick check: ONE statement, ONE result grid, read-only.
-- Paste into the Supabase SQL Editor and Run. The `verdict` column flags anything
-- that needs action: EXPECTED 1 / RUN 202611160004 / GRANT NEEDED / RLS OFF.

with counts as (
  select
    (select count(*) from public.platform_admins)                  as owners,
    (select count(*) from public.businesses)                       as tenants,
    (select count(*) from public.businesses where module = 'hms')  as hms_tenants,
    (select count(*) from public.leads)                            as leads,
    (select count(*) from public.sales)                            as sales,
    (select count(*) from public.hms_workspaces)                   as clinic_workspaces,
    (select count(*) from public.hms_members)                      as clinic_members,
    (select count(*) from public.sheet_sync_jobs)                  as queued_jobs
),
owner_email as (
  select string_agg(u.email, ', ' order by u.email) as emails
  from public.platform_admins p
  join auth.users u on u.id = p.user_id
),
rls as (
  select count(*) as tables_without_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
)
select 'owners' as check, (select owners from counts)::text as value,
       case when (select owners from counts) = 1 then 'OK' else 'EXPECTED 1' end as verdict
union all select 'owner_email', coalesce((select emails from owner_email), '(none)'),
       case when (select emails from owner_email) is null then 'EXPECTED an email' else 'OK' end
union all select 'tenants', (select tenants from counts)::text, 'info'
union all select 'hms_tenants', (select hms_tenants from counts)::text, 'info'
union all select 'leads', (select leads from counts)::text, 'info'
union all select 'sales', (select sales from counts)::text, 'info'
union all select 'clinic_workspaces', (select clinic_workspaces from counts)::text, 'info'
union all select 'clinic_members', (select clinic_members from counts)::text, 'info'
union all select 'queued_sheet_jobs', (select queued_jobs from counts)::text, 'info'
union all select 'rls_tables_missing', (select tables_without_rls from rls)::text,
       case when (select tables_without_rls from rls) = 0 then 'OK' else 'RLS OFF' end
union all select 'anon_execute_has_business_role',
       has_function_privilege('anon', 'public.has_business_role(uuid,text[])', 'EXECUTE')::text,
       case when has_function_privilege('anon', 'public.has_business_role(uuid,text[])', 'EXECUTE')
            then 'OK' else 'RUN 202611160004' end
union all select 'anon_execute_is_platform_admin',
       has_function_privilege('anon', 'public.is_platform_admin()', 'EXECUTE')::text,
       case when has_function_privilege('anon', 'public.is_platform_admin()', 'EXECUTE')
            then 'OK' else 'RUN 202611160004' end
union all select 'authenticated_select_businesses',
       has_table_privilege('authenticated', 'public.businesses', 'SELECT')::text,
       case when has_table_privilege('authenticated', 'public.businesses', 'SELECT')
            then 'OK' else 'GRANT NEEDED' end
union all select 'authenticated_select_hms_members',
       has_table_privilege('authenticated', 'public.hms_members', 'SELECT')::text,
       case when has_table_privilege('authenticated', 'public.hms_members', 'SELECT')
            then 'OK' else 'GRANT NEEDED' end
union all select 'trigger_only_functions_hidden',
       (has_function_privilege('authenticated', 'public.queue_sheet_copy()', 'EXECUTE')
        or has_function_privilege('authenticated', 'public.enforce_module_owner()', 'EXECUTE'))::text,
       case when has_function_privilege('authenticated', 'public.queue_sheet_copy()', 'EXECUTE')
                 or has_function_privilege('authenticated', 'public.enforce_module_owner()', 'EXECUTE')
            then 'LEAKED' else 'OK' end;
