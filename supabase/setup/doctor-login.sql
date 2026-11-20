-- Create a doctor login for Korle-Bu Family Clinic and link it to Dr. Esi Asante.
-- Run once in the Supabase SQL Editor. Idempotent.

-- 1. Create the login (esi.asante@kranove.com), confirmed, with password LeadSync2026!
--    (skips an existing user so re-running is safe)
create extension if not exists pgcrypto with schema extensions;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
values (
  'e0000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated',
  'esi.asante@kranove.com',
  extensions.crypt('LeadSync2026!', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Dr. Esi Asante"}',
  now(), now()
)
on conflict (email) do update
set encrypted_password = extensions.crypt('LeadSync2026!', extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
    updated_at = now();

-- 2. Link the doctor membership: role = doctor, doctor_id = Dr. Esi Asante's staff id
--    inside the clinic workspace document (Korle-Bu Family Clinic).
insert into public.hms_members (user_id, clinic_id, role, display_name, doctor_id, active)
select
  u.id,
  w.id,
  'doctor',
  'Dr. Esi Asante',
  staff.id,
  true
from auth.users u
join public.hms_workspaces w
     on w.business_id = (select id from public.businesses where name = 'Korle-Bu Family Clinic')
cross join lateral (
  select s.id
  from jsonb_array_elements(w.state -> 'staff') s
  where s ->> 'name' = 'Dr. Esi Asante'
    and s ->> 'active' = 'true'
) staff
where lower(u.email) = 'esi.asante@kranove.com'
on conflict (user_id)
do update set role = 'doctor', display_name = 'Dr. Esi Asante', doctor_id = excluded.doctor_id, active = true;

-- 3. Verify
select u.email,
       m.role,
       m.display_name,
       (select b.name from public.businesses b where b.id = w.business_id) as clinic,
       m.doctor_id is not null as doctor_linked
from public.hms_members m
join auth.users u on u.id = m.user_id
join public.hms_workspaces w on w.id = m.clinic_id
where lower(u.email) = 'esi.asante@kranove.com';