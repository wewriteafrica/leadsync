import { backend } from '@/lib/backend';
import type { Actor, ClinicState, Command } from './domain';
async function request(command?: Command) {
  if (!backend) throw Error('Backend is not configured.');
  const { data: { session } } = await backend.auth.getSession(); if (!session) throw Error('Sign in to continue.');
  const response = await fetch('/api/hms', { method: command ? 'POST' : 'GET', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: command ? JSON.stringify(command) : undefined, cache: 'no-store' });
  const data = await response.json(); if (!response.ok) throw Error(data.error ?? 'Unable to load the clinic.'); return data as { state: ClinicState; actor: Actor };
}
export async function loadClinic() { const data = await request() as { state: ClinicState; actor: Actor; hasLeadsync?: boolean; businessId?: string | null }; return { state: data.state, actor: data.actor, hasLeadsync: !!data.hasLeadsync, businessId: data.businessId ?? null }; }
export async function mutateClinic(command: Command) { return request(command); }
