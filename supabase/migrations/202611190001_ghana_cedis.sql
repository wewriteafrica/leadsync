-- Ghana cedi is the default for businesses without a currency set.

alter table public.businesses alter column currency set default 'GHS';

update public.businesses set currency = 'GHS' where currency is null;
