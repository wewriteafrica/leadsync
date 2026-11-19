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
