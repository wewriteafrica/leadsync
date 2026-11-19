-- Additive migration: review and apply after the original schema.
--
-- client_admin is the tenant admin and keeps full per-business access.
-- receptionists are limited to the records they created. Membership mutation
-- must be performed by a trusted invitation service, not a client.
alter table public.business_members drop constraint business_members_role_check;
alter table public.business_members add constraint business_members_role_check check (role in ('client_admin', 'receptionist'));
drop policy "client admins manage membership" on public.business_members;
drop policy "assigned staff read leads" on public.leads;
drop policy "assigned staff read sales" on public.sales;
create policy "scoped lead reads" on public.leads for select using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
create policy "scoped sale reads" on public.sales for select using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
drop policy "assigned staff update leads" on public.leads;
drop policy "assigned staff update sales" on public.sales;
create policy "scoped lead updates" on public.leads for update using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid())) with check (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
create policy "scoped sale updates" on public.sales for update using (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid())) with check (public.has_business_role(business_id,array['client_admin']) or (public.has_business_role(business_id,array['receptionist']) and created_by=auth.uid()));
create function public.queue_sheet_copy() returns trigger language plpgsql security definer set search_path='' as $$ begin
 insert into public.sheet_sync_jobs(business_id,record_type,record_id) values (new.business_id,case when TG_TABLE_NAME='leads' then 'lead' else 'sale' end,new.id)
 on conflict (record_type,record_id) do update set status='pending',last_error=null,synced_at=null;
 return new;
end; $$;
create trigger lead_sheet_copy after insert or update on public.leads for each row execute function public.queue_sheet_copy();
create trigger sale_sheet_copy after insert or update on public.sales for each row execute function public.queue_sheet_copy();
