-- Running invoice numbers per business: the first sale is 1, the next is 2...
-- The app shows them as INV-0001. Run this whole file once in the SQL editor.
--
-- The app saves sales with INSERT ... ON CONFLICT DO UPDATE, so the insert
-- trigger also fires for every edit. It must recognise a sale that already has
-- a number, or each edit would use one up.
begin;

alter table public.sales add column if not exists invoice_number integer;

-- Only the trigger below touches this table; signed-in users have no access.
create table if not exists public.invoice_counters (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  last_number integer not null default 0 check (last_number >= 0)
);
alter table public.invoice_counters enable row level security;
revoke all on public.invoice_counters from public, anon, authenticated;
grant all on public.invoice_counters to service_role;

-- Keep new sales out while existing ones are numbered, oldest first.
lock table public.sales in share row exclusive mode;
drop trigger if exists sales_invoice_number on public.sales;
with numbered as (
  select s.id,
         coalesce((select max(x.invoice_number) from public.sales x where x.business_id = s.business_id), 0)
         + row_number() over (partition by s.business_id order by s.created_at, s.id) as n
  from public.sales s
  where s.invoice_number is null
)
update public.sales s set invoice_number = numbered.n from numbered where numbered.id = s.id;

insert into public.invoice_counters (business_id, last_number)
select business_id, max(invoice_number) from public.sales group by business_id
on conflict (business_id) do update
  set last_number = greatest(public.invoice_counters.last_number, excluded.last_number);

create unique index if not exists sales_invoice_number_unique
  on public.sales (business_id, invoice_number);

create or replace function public.assign_invoice_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare existing integer;
begin
  if TG_OP = 'UPDATE' then
    -- A number never changes while the sale stays in the same business.
    if new.business_id = old.business_id and old.invoice_number is not null then
      new.invoice_number = old.invoice_number;
      return new;
    end if;
  end if;

  -- Serialize allocation and retries for this business before checking the sale.
  insert into public.invoice_counters (business_id, last_number)
  values (new.business_id, 0)
  on conflict (business_id) do nothing;
  perform c.last_number from public.invoice_counters c
    where c.business_id = new.business_id for update;

  if TG_OP = 'INSERT' then
    -- An edit arriving as an upsert: keep the number the sale already has.
    select s.invoice_number into existing from public.sales s
      where s.id = new.id and s.business_id = new.business_id and s.invoice_number is not null;
    if found then
      new.invoice_number = existing;
      return new;
    end if;
    -- Restoring a backup with the service role keeps the original numbers.
    if auth.uid() is null and new.invoice_number is not null then
      update public.invoice_counters
        set last_number = greatest(last_number, new.invoice_number)
        where business_id = new.business_id;
      return new;
    end if;
  end if;

  -- The counter row is locked until commit, so two devices cannot get the same
  -- number, and a sale that fails to save gives its number back.
  update public.invoice_counters
    set last_number = last_number + 1
    where business_id = new.business_id
  returning last_number into new.invoice_number;
  return new;
end $$;
revoke execute on function public.assign_invoice_number() from public, anon, authenticated;

create trigger sales_invoice_number before insert or update on public.sales
  for each row execute function public.assign_invoice_number();

commit;

-- Make the new column visible to the app straight away.
notify pgrst, 'reload schema';

-- Result: every row must show 0 sales without a number.
select b.name, count(s.id) as sales, count(*) filter (where s.id is not null and s.invoice_number is null) as without_number
from public.businesses b left join public.sales s on s.business_id = b.id
group by b.name order by b.name;
