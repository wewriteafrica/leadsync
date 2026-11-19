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
