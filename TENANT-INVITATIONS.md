# Tenant administrator invitations

Platform Admin → Tenants → Manage → Invite administrator. Save a new tenant first. Enter the recipient's full name and email, then send. HMS tenants receive clinic `admin` access; LeadSync tenants receive `client_admin` access. Existing accounts require the explicit “Grant access to an existing account” option and keep their password. Accounts belonging to another tenant are rejected.

## Required deployment setup

1. Apply existing migrations, then run `supabase/setup/tenant-administrator-invitations.sql` in the project's trusted SQL editor. This standalone setup script has not been applied automatically. It adds a service-role-only assignment function and an access-grant audit table.
2. Configure `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`) on the server only. Never prefix it with `NEXT_PUBLIC_` or commit the value.
3. Configure `NEXT_PUBLIC_SITE_URL` with the app's HTTPS origin (local development may use `http://localhost:3000`). Restart the app after setting environment variables.
4. Add the exact app URL ending in `/accept-invitation` to Supabase Auth's redirect allowlist. Configure email delivery/SMTP and keep the invite template's confirmation link. See [Supabase invitations](https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail).
5. Test with an email address you own: invite, open the email link, set a password, and confirm the correct tenant workspace opens. No live invitations were sent during implementation.

The API verifies the caller through Supabase Auth and `platform_admins`; role and tenant product are resolved on the server. Recipient metadata is never trusted for authorization. Existing workspace contents are preserved. Each successful assignment is logged in `tenant_admin_grants`.

Auth invitation and SQL assignment cannot share a transaction. If email was requested but assignment fails, the UI reports that partial outcome. After resolving the error, retry using the existing-account option; do not send a second invitation. Email requested does not mean delivered; inspect Supabase email logs for delivery failures. An invited account that has not set a password may need the normal password recovery flow if its original link expires.
