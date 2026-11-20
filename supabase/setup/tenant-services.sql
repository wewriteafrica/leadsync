-- Apply once after existing migrations. Tenant-only catalogue; no browser deletes.
begin;
create table public.tenant_services (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 name text not null check (name=btrim(name) and length(name) between 1 and 120),
 active boolean not null default true
);
create unique index tenant_services_name on public.tenant_services(business_id,lower(name));
alter table public.tenant_services enable row level security;
revoke all on public.tenant_services from anon,authenticated;
grant select,insert,update on public.tenant_services to authenticated;
grant all on public.tenant_services to service_role;
create policy "assigned members read services" on public.tenant_services for select to authenticated
 using (public.has_business_role(business_id,array['client_admin','receptionist']));
create policy "tenant admins add services" on public.tenant_services for insert to authenticated
 with check (public.has_business_role(business_id,array['client_admin']));
create policy "tenant admins update services" on public.tenant_services for update to authenticated
 using (public.has_business_role(business_id,array['client_admin']))
 with check (public.has_business_role(business_id,array['client_admin']));
-- Preserve historical descriptions on edits, but new sales must use an active service.
create function public.validate_sale_service() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if new.business_id=old.business_id and new.product_or_service=old.product_or_service then return new; end if;
 end if;
 if not exists(select 1 from public.tenant_services s where s.business_id=new.business_id and s.active and s.name=new.product_or_service) then
  raise exception 'Select an active service configured by this tenant administrator.';
 end if;
 return new;
end $$;
create trigger sales_service_check before insert or update on public.sales for each row execute function public.validate_sale_service();
commit;
