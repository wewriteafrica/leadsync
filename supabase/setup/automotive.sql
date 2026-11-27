-- Apply once after the existing migrations and tenant-services.sql.
-- Invitation setup is patched separately by reapplying tenant-administrator-invitations.sql.
begin;
create schema if not exists automotive_private;
revoke all on schema automotive_private from public,anon,authenticated;
alter table public.businesses drop constraint if exists businesses_module_check;
alter table public.businesses add constraint businesses_module_check check (module in ('leadsync','hms','automotive'));
create table if not exists public.automotive_workspaces (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 state jsonb not null default '{"customers":[],"cars":[],"visits":[],"commands":[],"convertedLeads":[]}'::jsonb,
 revision bigint not null default 0,
 check(jsonb_typeof(state)='object'),
 check(jsonb_typeof(state->'customers')='array'),
 check(jsonb_typeof(state->'cars')='array'),
 check(jsonb_typeof(state->'visits')='array')
);
alter table public.automotive_workspaces enable row level security;
revoke all on public.automotive_workspaces from public,anon,authenticated;
grant all on public.automotive_workspaces to service_role;
-- Only the authenticated server API can read or mutate customer/car documents.
create or replace function automotive_private.provision_automotive() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if new.module is not distinct from old.module then return new; end if;
 end if;
 if auth.uid() is not null and not public.is_platform_admin() then raise exception 'Only the platform owner can change a business product'; end if;
 if new.module='automotive' then
  insert into public.automotive_workspaces(business_id) values(new.id) on conflict(business_id) do nothing;
 end if;
 return new;
end $$;
revoke execute on function automotive_private.provision_automotive() from public,anon,authenticated;
drop trigger if exists businesses_automotive on public.businesses;
create trigger businesses_automotive after insert or update of module on public.businesses
 for each row execute function automotive_private.provision_automotive();
insert into public.automotive_workspaces(business_id) select id from public.businesses where module='automotive' on conflict do nothing;
alter table public.leads add column if not exists vehicle jsonb;
alter table public.sales add column if not exists vehicle jsonb;
-- Snapshots preserve the car description on old records. Leads capture the
-- person only, so their vehicle is optional; a car is required on a sale and
-- must reference a registered car and customer within the same tenant.
create or replace function automotive_private.validate_automotive_record() returns trigger
language plpgsql security definer set search_path='' as $$
declare product text; car jsonb; customer jsonb;
begin
 if auth.uid() is not null and not public.has_business_role(new.business_id,array['client_admin','receptionist']) then raise exception 'No access to this business'; end if;
 select module into product from public.businesses where id=new.business_id;
 if product<>'automotive' then return new; end if;
 if TG_OP='UPDATE' then
  if new.business_id=old.business_id and new.vehicle is not distinct from old.vehicle then return new; end if;
 end if;
 if TG_TABLE_NAME='leads' and new.vehicle is null then return new; end if;
 if new.vehicle is null or jsonb_typeof(new.vehicle)<>'object'
    or coalesce(length(trim(new.vehicle->>'make')),0) not between 1 and 120
    or coalesce(length(trim(new.vehicle->>'model')),0) not between 1 and 120
    or coalesce(length(trim(new.vehicle->>'registration')),0) not between 2 and 40
    or coalesce(regexp_replace(new.vehicle->>'registration','[^a-zA-Z0-9]','','g'),'')='' then
  raise exception 'Make, model and registration are required for automotive records.';
 end if;
 if TG_TABLE_NAME='sales' then
  select c into car from public.automotive_workspaces w,
   lateral jsonb_array_elements(w.state->'cars') c
   where w.business_id=new.business_id and c->>'id'=new.vehicle->>'carId';
  if car is null or car->>'customerId' is distinct from new.vehicle->>'customerId' then
   raise exception 'Select a registered car and its customer in this business.';
  end if;
  select c into customer from public.automotive_workspaces w,
   lateral jsonb_array_elements(w.state->'customers') c
   where w.business_id=new.business_id and c->>'id'=car->>'customerId';
  if customer is null then raise exception 'Customer not found in this business.'; end if;
  new.vehicle=jsonb_build_object('carId',car->>'id','customerId',car->>'customerId','make',car->>'make','model',car->>'model','registration',car->>'registration');
  new.customer_name=customer->>'name';new.phone=customer->>'phone';
 end if;
 return new;
end $$;
revoke execute on function automotive_private.validate_automotive_record() from public,anon,authenticated;
drop trigger if exists leads_automotive on public.leads;
create trigger leads_automotive before insert or update on public.leads for each row execute function automotive_private.validate_automotive_record();
drop trigger if exists sales_automotive on public.sales;
create trigger sales_automotive before insert or update on public.sales for each row execute function automotive_private.validate_automotive_record();
commit;
