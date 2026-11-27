-- Shared "Book appointment" feature for LeadSync and Automotive tenants.
-- Idempotent; safe to re-run.
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  phone text not null,
  service text not null,
  date_time timestamptz not null,
  status text not null default 'confirmed'
    check (status in ('requested','confirmed','served','cancelled')),
  notes text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists appointments_business_datetime_idx on public.appointments (business_id, date_time);

alter table public.appointments enable row level security;

-- Tenant members can read and record appointments for their own business.
drop policy if exists "members read appointments" on public.appointments;
create policy "members read appointments" on public.appointments for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
drop policy if exists "members record appointments" on public.appointments;
create policy "members record appointments" on public.appointments for insert
  with check (public.has_business_role(business_id, array['client_admin','receptionist']));
drop policy if exists "members update appointments" on public.appointments;
create policy "members update appointments" on public.appointments for update
  using (public.has_business_role(business_id, array['client_admin','receptionist']))
  with check (public.has_business_role(business_id, array['client_admin','receptionist']));

-- Browser roles need table privileges before RLS can let them act.
grant select, insert, update on public.appointments to authenticated;
grant all privileges on public.appointments to service_role;