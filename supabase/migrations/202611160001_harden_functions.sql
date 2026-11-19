-- Hardening for helper functions created in 202611090001 / 202611090002.
-- Postgres grants EXECUTE to PUBLIC on every new function, which makes these
-- helpers reachable through the Data API. They are only needed by RLS policies
-- (has_business_role) and by triggers (queue_sheet_copy), so narrow the grants.
revoke execute on function public.has_business_role(uuid, text[]) from public, anon;
grant execute on function public.has_business_role(uuid, text[]) to authenticated;

revoke execute on function public.queue_sheet_copy() from public, anon, authenticated;
grant execute on function public.queue_sheet_copy() to service_role;
