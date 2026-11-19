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
