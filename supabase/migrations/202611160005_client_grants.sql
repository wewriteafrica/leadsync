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
