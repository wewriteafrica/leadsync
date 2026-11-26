-- Tenant-scoped metadata and audit trail for WhatsApp Business messaging.
-- Tokens and Meta credentials are intentionally not stored in browser-readable tables.
create table if not exists public.whatsapp_connections (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  phone_number_id text,
  display_phone_number text,
  status text not null default 'not_connected' check (status in ('not_connected','pending','connected','suspended')),
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  recipient_name text not null,
  recipient_phone text not null,
  template_name text not null,
  rendered_body text not null,
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed','replied')),
  provider_message_id text unique,
  failure_reason text,
  created_by uuid references auth.users(id),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_messages_business_created_idx on public.whatsapp_messages(business_id, created_at desc);

alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_messages enable row level security;

create policy "members read whatsapp connection" on public.whatsapp_connections for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));
create policy "admins manage whatsapp connection" on public.whatsapp_connections for all
  using (public.has_business_role(business_id, array['client_admin']))
  with check (public.has_business_role(business_id, array['client_admin']));
create policy "members read whatsapp messages" on public.whatsapp_messages for select
  using (public.has_business_role(business_id, array['client_admin','receptionist']));

alter table public.leads add column if not exists whatsapp_consent boolean not null default false;
alter table public.leads add column if not exists whatsapp_consent_at timestamptz;
alter table public.sales add column if not exists whatsapp_consent boolean not null default false;
alter table public.sales add column if not exists whatsapp_consent_at timestamptz;
