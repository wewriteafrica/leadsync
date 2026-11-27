-- Contact details on a business tenant. Idempotent; safe to re-run.
alter table public.businesses add column if not exists phone text;
alter table public.businesses add column if not exists address text;