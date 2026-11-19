-- LeadSync seed: platform owner + optional sample tenants.
--
-- Run AFTER supabase/bootstrap.sql, in the Supabase SQL Editor.
-- Safe to run more than once: nothing is duplicated.
--
-- Create your login first (Authentication -> Users -> Add user), then run this.
-- If your project has exactly one login it becomes the platform owner
-- automatically. If it has more, set owner_email below and run again.

-- ===== 1. MAKE A LOGIN THE PLATFORM OWNER =====
do $$
declare
  owner_email text := '';   -- e.g. 'me@example.com'. Leave empty to use your only login.
  existing text;
  n integer;
begin
  select string_agg(u.email, ', ' order by u.email) into existing
  from public.platform_admins p
  join auth.users u on u.id = p.user_id;
  if existing is not null then
    raise notice 'Platform owner already set: %. Nothing to do.', existing;
    return;
  end if;

  if owner_email <> '' then
    if exists (select 1 from auth.users where lower(email) = lower(owner_email)) then
      insert into public.platform_admins (user_id)
      select id from auth.users where lower(email) = lower(owner_email)
      on conflict (user_id) do nothing;
      raise notice 'Platform owner set to %.', owner_email;
    else
      raise notice 'No login matches %. Create it, then run this again.', owner_email;
    end if;
    return;
  end if;

  select count(*) into n from auth.users;
  if n = 1 then
    insert into public.platform_admins (user_id)
    select id from auth.users
    on conflict (user_id) do nothing;
    raise notice 'Platform owner set to % (your only login).', (select email from auth.users);
  elsif n = 0 then
    raise notice 'No logins yet. Add one in Authentication -> Users, then run this again.';
  else
    raise notice 'Found % logins. Set owner_email in this block to one of these, then run again:', n;
    raise notice '  %', (select string_agg(email, ', ' order by created_at) from auth.users);
  end if;
end $$;

-- ===== 2. SAMPLE TENANTS =====
insert into public.businesses (id, name, currency, timezone, module) values
  ('11111111-1111-4111-8111-111111111111', 'Northstar Studio', 'USD', 'America/New_York', 'leadsync'),
  ('22222222-2222-4222-8222-222222222222', 'Fieldwork Co.',    'GBP', 'Europe/London',    'leadsync'),
  ('33333333-3333-4333-8333-333333333333', 'Harbor Clinic',   'GHS', 'Africa/Accra',     'hms')
on conflict (id) do nothing;

insert into public.hms_workspaces (id, business_id, state) values
  ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333',
   '{"version":1,"name":"Harbor Clinic","folderFee":0,"patients":[],"appointments":[],"visits":[],"staff":[],"companies":[],"insurers":[],"charges":[],"audit":[]}'::jsonb)
on conflict (business_id) do nothing;

-- ===== 3. SAMPLE RECORDS =====
-- Attributed to the owner so row-level security shows them immediately.
-- The count guard means a second run adds nothing, so re-running is safe.
insert into public.leads (business_id, customer_name, phone, lead_date, source, status, created_by)
select v.business_id, v.customer_name, v.phone, current_date - v.days_ago, v.source, v.status, p.user_id
from (values
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Amina Yusuf',    '+1 202 555 0101',  1, 'Instagram', 'new'),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Daniel Okafor',  '+1 202 555 0102',  4, 'Website',   'contacted'),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Maya Chen',      '+1 202 555 0103',  9, 'Referral',  'qualified'),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Omar Hassan',    '+44 20 7946 0104', 2, 'Google',    'new'),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Sofia Bennett',  '+44 20 7946 0105', 6, 'WhatsApp',  'contacted'),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'James Wilson',   '+44 20 7946 0106',12, 'Instagram', 'new')
) as v(business_id, customer_name, phone, days_ago, source, status)
cross join (select user_id from public.platform_admins limit 1) p
where (select count(*) from public.leads) = 0;

insert into public.sales (business_id, customer_name, phone, purchase_date, product_or_service, customer_type, total_amount, amount_paid, payment_status, payment_method, created_by)
select v.business_id, v.customer_name, v.phone, current_date - v.days_ago, v.product_or_service, v.customer_type, v.total_amount, v.amount_paid, v.payment_status, 'Card', p.user_id
from (values
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Amina Yusuf',   '+1 202 555 0101', 1, 'Brand consultation', 'new',      350.00, 350.00, 'paid'),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Maya Chen',     '+1 202 555 0103', 3, 'Monthly membership', 'recurring', 600.00, 300.00, 'partial'),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Omar Hassan',   '+44 20 7946 0104', 5, 'Design workshop',    'new',      480.00, 480.00, 'paid'),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Sofia Bennett', '+44 20 7946 0105', 8, 'Design workshop',    'recurring', 240.00,   0.00, 'unpaid')
) as v(business_id, customer_name, phone, days_ago, product_or_service, customer_type, total_amount, amount_paid, payment_status)
cross join (select user_id from public.platform_admins limit 1) p
where (select count(*) from public.sales) = 0;

-- ===== 4. OPTIONAL: CLINIC ACCESS FOR THE SAME OWNER =====
-- Needs SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) in .env.local,
-- because /api/hms reads the clinic with the secret key.
insert into public.hms_members (user_id, clinic_id, role, display_name)
select p.user_id, '44444444-4444-4444-8444-444444444444', 'admin', 'Platform owner'
from public.platform_admins p
on conflict (user_id) do nothing;

-- ===== 5. RESULT: ONE GRID, CHECK THE verdict COLUMN =====
with counts as (
  select
    (select count(*) from public.platform_admins)                 as owners,
    (select count(*) from public.businesses)                      as tenants,
    (select count(*) from public.businesses where module = 'hms') as hms_tenants,
    (select count(*) from public.leads)                           as leads,
    (select count(*) from public.sales)                           as sales,
    (select count(*) from public.hms_members)                     as clinic_members,
    (select count(*) from public.sheet_sync_jobs)                 as queued_jobs
),
who as (
  select string_agg(u.email, ', ' order by u.email) as emails
  from public.platform_admins p join auth.users u on u.id = p.user_id
)
select 'owners' as check, (select owners from counts)::text as value,
       case when (select owners from counts) = 1 then 'OK' else 'EXPECTED 1' end as verdict
union all select 'owner_email', coalesce((select emails from who), '(none)'),
       case when (select emails from who) is null then 'EXPECTED an email' else 'OK' end
union all select 'tenants', (select tenants from counts)::text, 'info'
union all select 'hms_tenants', (select hms_tenants from counts)::text, 'info'
union all select 'leads', (select leads from counts)::text, 'info'
union all select 'sales', (select sales from counts)::text, 'info'
union all select 'clinic_members', (select clinic_members from counts)::text, 'info'
union all select 'queued_sheet_jobs', (select queued_jobs from counts)::text, 'info';
