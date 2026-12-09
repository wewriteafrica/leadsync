import { createClient } from '@supabase/supabase-js';
import { applyCommand, scopeClinic, type Actor, type ClinicState, type Command } from '@/lib/hms/domain';
import { automatic } from '@/lib/server/sms';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
async function handle(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !anon || !secret) return reply({ error: 'HMS server connection is not configured. Ask the administrator to complete HMS setup.' }, 503);
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return reply({ error: 'Sign in to continue.' }, 401);
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await auth.auth.getUser(token);
  // A dropped connection is not an expired session.
  if (authError?.name === 'AuthRetryableFetchError') return reply({ error: 'The server could not be reached. Check your connection and try again.' }, 503);
  if (authError || !user) return reply({ error: 'Your session has expired. Sign in again.' }, 401);
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const membership = await db.from('hms_members').select('clinic_id, role, doctor_id, display_name').eq('user_id', user.id).eq('active', true).maybeSingle();
  if (membership.error) return reply({ error: 'HMS database setup is incomplete.' }, 503);
  if (!membership.data) return reply({ error: 'You do not have an active clinic assignment.' }, 403);
  const member = membership.data;
  const actor: Actor = { id: user.id, name: member.display_name, role: member.role, doctorId: member.doctor_id ?? undefined };
  const result = await db.from('hms_workspaces').select('state, revision, business_id').eq('id', member.clinic_id).single();
  if (result.error || !result.data) return reply({ error: 'Clinic workspace could not be loaded.' }, 503);
  const state = result.data.state as ClinicState;
  if (actor.role === 'doctor' && !state.staff.some(s => s.id === actor.doctorId && s.role === 'doctor' && s.active)) return reply({ error: 'Your doctor profile is inactive or not linked to this clinic.' }, 403);
  // Lets the clinic sidebar offer a switch back to LeadSync for staff who hold both.
  const members = await db.from('business_members').select('*', { count: 'exact', head: true }).eq('user_id', user.id);
  const owner = await db.from('platform_admins').select('*', { count: 'exact', head: true }).eq('user_id', user.id);
  const hasLeadsync = (members.count ?? 0) > 0 || (owner.count ?? 0) > 0;
  // The clinic's business, used for SMS. Doctors do not send messages.
  const businessId = actor.role === 'doctor' ? null : (result.data.business_id as string | null);
  if (request.method === 'GET') return reply({ state: scopeClinic(state, actor), actor, hasLeadsync, businessId });
  try {
    const raw = await request.text(); if (raw.length > 400000) return reply({ error: 'The request is too large.' }, 413);
    const command = JSON.parse(raw) as Command;
    const next = applyCommand(state, command, actor);
    if (next !== state) {
      const saved = await db.from('hms_workspaces').update({ state: next, revision: result.data.revision + 1 }).eq('id', member.clinic_id).eq('revision', result.data.revision).select('revision').maybeSingle();
      if (saved.error) return reply({ error: 'The record could not be saved. Please retry.' }, 503);
      if (!saved.data) return reply({ error: 'Another staff member changed this workspace. Refresh and retry; your form is still open.' }, 409);
    }
    // A new or moved booking gets its SMS confirmation now, if the clinic turned them on.
    // The booking is already saved, so an SMS problem never fails it.
    if (next !== state && command.type === 'appointment.save' && result.data.business_id) {
      try { await automatic(db, result.data.business_id, 'clinic', user.id); } catch { /* shown on the Messages page */ }
    }
    return reply({ state: scopeClinic(next, actor), actor, hasLeadsync, businessId });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : 'Invalid request.' }, 400);
  }
}
export const GET = handle;
export const POST = handle;
