-- LeadSync initial multi-tenant schema
create extension if not exists pgcrypto;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'UTC',
  currency char(3) not null default 'USD',
  created_at timestamptz not null default now()
);

create table public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('client_admin', 'receptionist')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  phone text not null,
  lead_date date not null default current_date,
  source text not null,
  status text not null default 'new',
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  phone text not null,
  purchase_date date not null default current_date,
  product_or_service text not null,
  customer_type text not null check (customer_type in ('new', 'recurring')),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total_amount),
  payment_status text not null check (payment_status in ('unpaid', 'partial', 'paid', 'refunded')),
  payment_method text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sheet_sync_jobs (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  record_type text not null check (record_type in ('lead', 'sale')),
  record_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'synced', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  synced_at timestamptz,
  unique (record_type, record_id)
);

create index leads_business_date_idx on public.leads (business_id, lead_date desc);
create index sales_business_date_idx on public.sales (business_id, purchase_date desc);
create index sheet_sync_pending_idx on public.sheet_sync_jobs (created_at) where status in ('pending', 'failed');

create function public.has_business_role(target_business uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.leads enable row level security;
alter table public.sales enable row level security;
alter table public.sheet_sync_jobs enable row level security;

create policy "members read assigned businesses" on public.businesses for select
  using (public.has_business_role(id, array['client_admin','receptionist']));
create policy "admins manage assigned business" on public.businesses for update
  using (public.has_business_role(id, array['client_admin']))
  with check (public.has_business_role(id, array['client_admin']));
create policy "members read business membership" on public.business_members for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "client admins manage membership" on public.business_members for all
  using (public.has_business_role(business_id, array['client_admin']))
  with check (public.has_business_role(business_id, array['client_admin']));
create policy "assigned staff read leads" on public.leads for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "assigned staff create leads" on public.leads for insert
  with check (public.has_business_role(business_id, array['client_admin','receptionist']) and created_by = (select auth.uid()));
create policy "assigned staff update leads" on public.leads for update
  using (public.has_business_role(business_id, array['client_admin','receptionist']))
  with check (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "admins delete leads" on public.leads for delete
  using (public.has_business_role(business_id, array['client_admin']));
create policy "assigned staff read sales" on public.sales for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "assigned staff create sales" on public.sales for insert
  with check (public.has_business_role(business_id, array['client_admin','receptionist']) and created_by = (select auth.uid()));
create policy "assigned staff update sales" on public.sales for update
  using (public.has_business_role(business_id, array['client_admin','receptionist']))
  with check (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "admins delete sales" on public.sales for delete
  using (public.has_business_role(business_id, array['client_admin']));
create policy "admins read sync jobs" on public.sheet_sync_jobs for select
  using (public.has_business_role(business_id, array['client_admin']));
