-- Apply once through a trusted Supabase SQL session after existing migrations.
-- SECURITY INVOKER: callable only by service_role; never exposed to browser roles.
-- This transaction assigns access, creates an HMS workspace if needed, and logs
-- the grant. It cannot change passwords or grant platform ownership.
create table if not exists public.tenant_admin_grants (
 id bigint generated always as identity primary key,
 tenant_id uuid not null references public.businesses(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 granted_by uuid not null references auth.users(id),
 granted_at timestamptz not null default now()
);
alter table public.tenant_admin_grants enable row level security;
revoke all on public.tenant_admin_grants from public, anon, authenticated;
grant all on public.tenant_admin_grants to service_role;
grant usage, select on sequence public.tenant_admin_grants_id_seq to service_role;

create or replace function public.assign_tenant_administrator(
 p_actor uuid,p_tenant uuid,p_user uuid,p_name text,p_validate_only boolean default false
) returns void language plpgsql security invoker set search_path='' as $$
declare tenant public.businesses%rowtype; clinic uuid; existing_clinic uuid;
begin
 if not exists(select 1 from public.platform_admins where user_id=p_actor) then
  raise exception 'Only Platform Admins can assign tenant administrators.';
 end if;
 if length(trim(p_name))<2 or length(p_name)>120 then raise exception 'Enter a valid administrator name.'; end if;
 select * into tenant from public.businesses where id=p_tenant for update;
 if not found then raise exception 'Tenant no longer exists. Refresh the tenant list.'; end if;
 if p_user is null then
  if p_validate_only then return; else raise exception 'A user account is required.'; end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 if not exists(select 1 from auth.users where id=p_user) then raise exception 'The user account no longer exists.'; end if;
 if exists(select 1 from public.platform_admins where user_id=p_user) then raise exception 'Use a separate tenant account. Platform Admin accounts cannot be assigned through this flow.'; end if;
 if exists(select 1 from public.business_members where user_id=p_user and business_id<>p_tenant) then raise exception 'This account belongs to another tenant. Use a separate email; access was not transferred.'; end if;
 select m.clinic_id into existing_clinic from public.hms_members m where m.user_id=p_user;
 if existing_clinic is not null and not exists(select 1 from public.hms_workspaces w where w.id=existing_clinic and w.business_id=p_tenant) then raise exception 'This account belongs to another clinic. Access was not transferred.'; end if;
 if p_validate_only then return; end if;
 if tenant.module='hms' then
  insert into public.hms_workspaces(business_id,state)
  values(p_tenant,jsonb_build_object('version',1,'name',tenant.name,'folderFee',0,'patients','[]'::jsonb,'appointments','[]'::jsonb,'visits','[]'::jsonb,'staff','[]'::jsonb,'companies','[]'::jsonb,'insurers','[]'::jsonb,'charges','[]'::jsonb,'audit','[]'::jsonb))
  on conflict(business_id) do nothing;
  select id into clinic from public.hms_workspaces where business_id=p_tenant;
  insert into public.hms_members(user_id,clinic_id,role,display_name,active)
  values(p_user,clinic,'admin',trim(p_name),true)
  on conflict(user_id) do update set role='admin',display_name=excluded.display_name,active=true;
 elsif tenant.module in ('leadsync','automotive') then
  insert into public.business_members(business_id,user_id,role) values(p_tenant,p_user,'client_admin')
  on conflict(business_id,user_id) do update set role='client_admin';
 else raise exception 'Unsupported tenant product.';
 end if;
 insert into public.tenant_admin_grants(tenant_id,user_id,granted_by) values(p_tenant,p_user,p_actor);
end $$;
revoke all on function public.assign_tenant_administrator(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.assign_tenant_administrator(uuid,uuid,uuid,text,boolean) to service_role;
