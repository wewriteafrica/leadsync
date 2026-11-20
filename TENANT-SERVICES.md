# Tenant services

LeadSync: Business settings → Services. Tenant administrators add, rename, activate or deactivate services. Sales use the tenant's service dropdown. Apply `supabase/setup/tenant-services.sql` once in the trusted Supabase SQL editor after existing migrations. This script has NOT been applied automatically. It enables RLS and validates new sales and imports against the active catalogue. Historical descriptions remain unchanged. Previously queued sales with unconfigured names remain pending until an admin creates those services.

HMS: Settings → Services. Clinic administrators manage the catalogue in the existing clinic document; no new SQL is needed for HMS. Staff select a service when booking appointments or creating visits. The clinical reason remains a separate field. Previously booked appointments retain their selected service when checked in, even if deactivated. Old appointments without a service require selecting one when rescheduling/checking in. Service selection does not automatically charge the patient or change the payer.

Catalogues are scoped to each tenant. Only tenant/clinic administrators may modify them. No live database setup or real patient records were changed during implementation.
