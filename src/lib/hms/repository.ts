import { backend } from '@/lib/backend';
import { applyCommand, scopeClinic, type Actor, type ClinicState, type Command } from './domain';
import { demoClinic } from './demo';

const open = () => new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('leadsync-hms-demo', 1); r.onupgradeneeded = () => r.result.createObjectStore('clinic'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
async function readDemo() { const db = await open(); return new Promise<ClinicState>((resolve, reject) => { const tx = db.transaction('clinic'); const request = tx.objectStore('clinic').get('demo'); request.onsuccess = () => resolve(request.result ?? demoClinic()); request.onerror = () => reject(request.error); tx.oncomplete = () => db.close(); }); }
async function changeDemo(command: Command, actor: Actor) {
  const db = await open(); return new Promise<ClinicState>((resolve, reject) => { const tx = db.transaction('clinic', 'readwrite'); let next: ClinicState; const request = tx.objectStore('clinic').get('demo'); request.onsuccess = () => { try { next = applyCommand(request.result ?? demoClinic(), command, actor); tx.objectStore('clinic').put(next, 'demo'); } catch (error) { reject(error); tx.abort(); } }; tx.oncomplete = () => { db.close(); resolve(scopeClinic(next, actor)); }; tx.onerror = () => { db.close(); reject(tx.error); }; });
}
async function request(command?: Command) {
  if (!backend) throw Error('Backend is not configured.');
  const { data: { session } } = await backend.auth.getSession(); if (!session) throw Error('Sign in to continue.');
  const response = await fetch('/api/hms', { method: command ? 'POST' : 'GET', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: command ? JSON.stringify(command) : undefined, cache: 'no-store' });
  const data = await response.json(); if (!response.ok) throw Error(data.error ?? 'Unable to load the clinic.'); return data as { state: ClinicState; actor: Actor };
}
export async function loadClinic(actor?: Actor) { if (backend) { const data = await request() as { state: ClinicState; actor: Actor; hasLeadsync?: boolean }; return { state: data.state, actor: data.actor, hasLeadsync: !!data.hasLeadsync }; } if (!actor) throw Error('Choose a demo account.'); return { state: scopeClinic(await readDemo(), actor), actor, hasLeadsync: false }; }
export async function mutateClinic(command: Command, actor: Actor) { if (backend) return request(command); return { state: await changeDemo(command, actor), actor }; }
