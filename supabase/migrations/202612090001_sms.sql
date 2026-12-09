-- SMS through mNotify, for LeadSync, Automotive and Clinic businesses.
-- Run this whole file once in the Supabase SQL editor. Safe to run again.
-- The mNotify API key is never stored here: it lives in the server's
-- MNOTIFY_API_KEY setting. Only the server (service role) reads or writes these
-- tables; the app reaches them through /api/sms.
begin;

-- Per-business choices made by the business or clinic admin.
create table if not exists public.sms_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  -- The sender name shown on phones. It must be registered and approved in mNotify.
  sender_id text check (sender_id is null or sender_id ~ '^[A-Za-z0-9 .-]{1,11}$'),
  -- Appointment confirmations and next-day reminders.
  auto_messages boolean not null default false,
  updated_at timestamptz not null default now()
);

-- One row per send to mNotify: a single message, a bulk campaign, or an
-- automatic confirmation or reminder.
create table if not exists public.sms_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('single', 'bulk', 'confirmation', 'reminder')),
  -- Set for automatic messages, e.g. 'reminder:<appointment>:<day>'. A row is
  -- written before sending, so the same message can never go out twice.
  ref text,
  recipients jsonb not null,
  recipient_count integer not null check (recipient_count > 0),
  body text not null,
  -- 'unknown': mNotify gave no clear answer, so it may have been sent. Never retried automatically.
  status text not null default 'sending',
  provider_id text,
  credit_used numeric,
  failure_reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
-- When mNotify last refused it; a refused automatic message is retried only some hours later.
alter table public.sms_messages add column if not exists failed_at timestamptz;
-- Set separately so running this file again also updates an older copy of the table.
alter table public.sms_messages drop constraint if exists sms_messages_status_check;
alter table public.sms_messages add constraint sms_messages_status_check check (status in ('sending', 'sent', 'failed', 'unknown'));
create unique index if not exists sms_messages_ref_unique on public.sms_messages (business_id, ref);
create index if not exists sms_messages_business_created_idx on public.sms_messages (business_id, created_at desc);

alter table public.sms_settings enable row level security;
alter table public.sms_messages enable row level security;
revoke all on public.sms_settings, public.sms_messages from public, anon, authenticated;
grant all on public.sms_settings, public.sms_messages to service_role;

commit;

notify pgrst, 'reload schema';

-- Result: both tables listed means the setup worked.
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('sms_settings', 'sms_messages') order by 1;
