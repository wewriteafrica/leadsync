-- Link an appointment to the lead it came from (a booking for a new person
-- creates a lead; an existing client is linked to their lead/customer record).
-- Idempotent; safe to re-run.
alter table public.appointments add column if not exists lead_id uuid references public.leads(id) on delete set null;