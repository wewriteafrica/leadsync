-- LeadSync: fix the platform owner's sign-in, in one paste.
-- Run in the Supabase SQL Editor. Read-only except step 3, which sets a known
-- password on the account already recorded as the platform owner.
--
-- Use this when signing in fails with "Invalid login credentials" or
-- "Email not confirmed". If the message is instead
-- "Your account has no workspace assigned yet", step 1 tells you why.

-- ===== 1. EVERY LOGIN, AND WHICH ONE IS THE OWNER =====
-- The owner row must exist and is_owner must be true for the address you type
-- into the login form. Remember the exact spelling of the email.
select u.email,
       u.email_confirmed_at is not null            as confirmed,
       u.email_confirmed_at,
       u.last_sign_in_at,
       exists (select 1 from public.platform_admins p where p.user_id = u.id) as is_owner
from auth.users u
order by u.created_at;

-- ===== 2. pgcrypto, used to hash the new password the way GoTrue expects =====
create extension if not exists pgcrypto with schema extensions;

-- ===== 3. SET A KNOWN PASSWORD ON THE OWNER AND CONFIRM THE LOGIN =====
-- Affects every row of public.platform_admins (there should be exactly one).
-- The returned row is the account to sign in with, using:
--
--     password: LeadSync2026!
--
-- Change the password string on the next line before running if you prefer.
-- Never leave a temporary password in place once you are signed in: change it
-- from the app, or re-run this with a different string.
update auth.users u
set encrypted_password = extensions.crypt('LeadSync2026!', extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(u.email_confirmed_at, now()),
    updated_at = now()
where u.id in (select user_id from public.platform_admins)
returning u.email,
          u.email_confirmed_at is not null as confirmed,
          u.last_sign_in_at;

-- ===== 4. WHAT THE APP WILL SEE AFTER SIGN IN =====
-- platform_owner must be true, and tenants/leads/sales must be non-zero for the
-- Platform console to show anything.
select (select count(*) from public.platform_admins)  as platform_owner,
       (select count(*) from public.businesses)      as tenants,
       (select count(*) from public.businesses where module = 'hms') as hms_tenants,
       (select count(*) from public.leads)           as leads,
       (select count(*) from public.sales)           as sales;
