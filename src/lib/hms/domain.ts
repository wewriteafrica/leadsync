import { z } from 'zod';

export type ClinicRole = 'admin' | 'receptionist' | 'doctor';
export type Actor = { id: string; name: string; role: ClinicRole; doctorId?: string };
export type Directory = { id: string; name: string; phone: string; email: string; active: boolean };
export type Clinician = Directory & { role: ClinicRole; specialty: string };
export type Patient = {
  id: string; number: string; name: string; dob: string; phone: string; address: string;
  kinName: string; kinPhone: string; ghanaCard: string; photo: string;
  whatsapp: 'yes' | 'no'; whatsappPhone: string; consentAt: string;
  nhisNumber: string; nhisExpiry: string; nhisStatus: 'unknown' | 'active' | 'expired';
  insurerId: string; insuranceNumber: string; insuranceExpiry: string;
  createdAt: string;
};
export type Payer = { type: 'self' | 'company' | 'nhis' | 'insurer'; providerId: string; memberNumber: string; expiry: string; providerName: string };
export type Appointment = { id: string; patientId: string; doctorId: string; start: string; minutes: number; reason: string; serviceId?:string; serviceName?:string; status: 'booked' | 'checked_in' | 'completed' | 'cancelled' | 'no_show' };
export type Visit = { id: string; patientId: string; doctorId: string; appointmentId: string; date: string; number: number; reason: string; serviceId?:string; serviceName?:string; payer: Payer; status: 'waiting' | 'consulting' | 'completed' | 'cancelled'; notes: string; createdAt: string; startedAt: string; completedAt: string };
export type Charge = { id: string; patientId: string; description: string; amount: number; paid: number; createdAt: string; paymentAt: string };
export type Audit = { id: string; actor: string; action: string; target: string; at: string };
export type ClinicService = {id:string;name:string;active:boolean};
export type ClinicState = { services?: ClinicService[]; version: 1; name: string; folderFee: number; patients: Patient[]; appointments: Appointment[]; visits: Visit[]; staff: Clinician[]; companies: Directory[]; insurers: Directory[]; charges: Charge[]; audit: Audit[] };
export type Command = { id: string; type: string; data: unknown };
export const clinicDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Accra', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const cedis = (amount: number) => new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(amount);
export const localTime = (iso: string) => new Intl.DateTimeFormat('en-GH', { timeZone: 'Africa/Accra', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
export const uid = () => crypto.randomUUID();
const id = z.string().min(1).max(100);
const text = z.string().trim().max(2000);
const phone = z.string().trim().regex(/^\+?[\d ()-]{7,20}$/, 'Enter a valid phone number');
const date = z.string().refine(v => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, 'Choose a valid calendar date');
const optionalDate = z.union([z.literal(''), date]);
const amount = z.number().finite().min(0).max(10000000).refine(v => Math.abs(v * 100 - Math.round(v * 100)) < 0.00001, 'Use at most two decimal places');
export const directorySchema = z.object({ id, name: text.min(2), phone: z.union([z.literal(''), phone]), email: z.union([z.literal(''), z.email()]), active: z.boolean() });
export const staffSchema = directorySchema.extend({ role: z.enum(['admin', 'receptionist', 'doctor']), specialty: text });
export const patientSchema = z.object({
  id, name: text.min(2, 'Enter the full name'), dob: date.refine(v => v <= clinicDay(), 'Date of birth cannot be in the future'), phone,
  address: text.min(2, 'Enter an address'), kinName: text.min(2, 'Enter next of kin name'), kinPhone: phone,
  ghanaCard: z.string().trim().refine(v => !v || /^GHA-\d{9}-\d$/.test(v), 'Use GHA-123456789-0 or leave blank'),
  photo: z.string().max(300000).refine(v => !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v), 'Use a PNG, JPEG or WebP photo'),
  whatsapp: z.enum(['yes', 'no'], { error: 'Choose Yes or No for WhatsApp consent' }), whatsappPhone: z.union([z.literal(''), phone]),
  nhisNumber: text, nhisExpiry: optionalDate, nhisStatus: z.enum(['unknown', 'active', 'expired']),
  insurerId: z.string(), insuranceNumber: text, insuranceExpiry: optionalDate, chargeFolder: z.boolean(),
});
export const appointmentSchema = z.object({ id, patientId: id, doctorId: id, start: z.iso.datetime({ offset: true }), minutes: z.number().int().min(5).max(240), serviceId:z.string().default(""), reason: text.min(2) });
export const payerSchema = z.object({ type: z.enum(['self', 'company', 'nhis', 'insurer']), providerId: z.string(), memberNumber: text, expiry: optionalDate });
export const visitSchema = z.object({ id, patientId: id, doctorId: id, appointmentId: z.string(), serviceId:z.string().default(""), reason: text.min(2), payer: payerSchema });
export function requireAccess(actor: Actor, roles: ClinicRole[]) { if (!roles.includes(actor.role)) throw Error('Your role cannot perform this action.'); }
function patientExists(s: ClinicState, value: string) { const p = s.patients.find(p => p.id === value); if (!p) throw Error('Patient not found.'); return p; }
function activeDoctor(s: ClinicState, value: string) { if (!s.staff.some(p => p.id === value && p.active && p.role === 'doctor')) throw Error('Select an active doctor.'); }
export function resolvePayer(s: ClinicState, value: z.infer<typeof payerSchema>): Payer {
  let providerName = value.type === 'nhis' ? 'NHIS' : 'Self pay';
  if (value.type === 'company' || value.type === 'insurer') {
    const provider = (value.type === 'company' ? s.companies : s.insurers).find(p => p.id === value.providerId && p.active);
    if (!provider) throw Error('Select an active payer from the directory.');
    providerName = provider.name;
  }
  if (['nhis', 'insurer'].includes(value.type) && !value.memberNumber.trim()) throw Error('Enter the membership or policy number.');
  return { ...value, providerId: ['company', 'insurer'].includes(value.type) ? value.providerId : '', providerName };
}
function resolveService(s:ClinicState,serviceId:string,previous?:{serviceId?:string;serviceName?:string}){
 if(previous?.serviceId===serviceId&&previous.serviceName)return previous.serviceName;
 const service=s.services?.find(v=>v.id===serviceId&&v.active);
 if(!service)throw Error('Select an active service configured in clinic Settings.');
 return service.name;
}
export function applyCommand(state: ClinicState, command: Command, actor: Actor, now = new Date().toISOString()): ClinicState {
  z.object({ id, type: text.min(1), data: z.unknown() }).parse(command);
  if (state.audit.some(a => a.id === command.id)) return state;
  const s = structuredClone(state);
  let target = '';
  switch (command.type) {
    case 'patient.save': {
      requireAccess(actor, ['admin', 'receptionist']); const p = patientSchema.parse(command.data); target = p.id;
      const old = s.patients.find(v => v.id === p.id);
      if (p.ghanaCard && s.patients.some(v => v.id !== p.id && v.ghanaCard === p.ghanaCard)) throw Error('A patient with this Ghana Card already exists.');
      if (!old && s.patients.some(v => v.name.toLowerCase() === p.name.toLowerCase() && v.dob === p.dob && v.phone === p.phone)) throw Error('This patient is already registered. Search existing patients.');
      if (p.insurerId && !s.insurers.some(v => v.id === p.insurerId && (v.active || old?.insurerId === v.id))) throw Error('Choose an active insurer.');
      const { chargeFolder, ...details } = p;
      const consentChanged = !old || old.whatsapp !== p.whatsapp || old.whatsappPhone !== (p.whatsappPhone || p.phone);
      const record: Patient = { ...details, whatsappPhone: p.whatsappPhone || p.phone, consentAt: consentChanged ? now : old.consentAt, number: old?.number ?? `PT-${String(s.patients.length + 1).padStart(6, '0')}`, createdAt: old?.createdAt ?? now };
      s.patients = [...s.patients.filter(v => v.id !== p.id), record];
      if (chargeFolder && !old) { if (s.folderFee <= 0) throw Error('Ask the clinic admin to configure the folder fee first.'); s.charges.push({ id: `folder-${p.id}`, patientId: p.id, description: 'New patient folder', amount: s.folderFee, paid: 0, createdAt: now, paymentAt: '' }); }
      break;
    }
    case 'appointment.save': {
      requireAccess(actor, ['admin', 'receptionist']); const a = appointmentSchema.parse(command.data); a.start = new Date(a.start).toISOString(); target = a.id;
      patientExists(s, a.patientId); activeDoctor(s, a.doctorId);
      const old = s.appointments.find(v => v.id === a.id); if (old && old.status !== 'booked') throw Error('Only booked appointments can be rescheduled.');
      const begin = Date.parse(a.start), end = begin + a.minutes * 60000;
      if (s.appointments.some(v => v.id !== a.id && v.doctorId === a.doctorId && ['booked', 'checked_in'].includes(v.status) && begin < Date.parse(v.start) + v.minutes * 60000 && end > Date.parse(v.start))) throw Error('This doctor already has an overlapping appointment.');
      s.appointments = [...s.appointments.filter(v => v.id !== a.id), { ...a, serviceName:resolveService(s,a.serviceId,old), status: 'booked' }]; break;
    }
    case 'appointment.status': {
      requireAccess(actor, ['admin', 'receptionist']); const p = z.object({ id, status: z.enum(['cancelled', 'no_show']) }).parse(command.data); target = p.id;
      const a = s.appointments.find(v => v.id === p.id); if (!a || a.status !== 'booked') throw Error('Only booked appointments can be cancelled or marked absent.'); a.status = p.status; break;
    }
    case 'visit.create': {
      requireAccess(actor, ['admin', 'receptionist']); const v = visitSchema.parse(command.data); target = v.id;
      if (s.visits.some(e => e.id === v.id)) return state;
      patientExists(s, v.patientId); activeDoctor(s, v.doctorId);
      const day = now.slice(0, 10);
      if (s.visits.some(e => e.patientId === v.patientId && ['waiting', 'consulting'].includes(e.status))) throw Error('This patient already has an active visit.');
      if (v.appointmentId) { const a = s.appointments.find(a => a.id === v.appointmentId); if (!a || a.status !== 'booked' || a.patientId !== v.patientId || a.doctorId !== v.doctorId) throw Error('The appointment cannot be checked in.'); if (a.start.slice(0, 10) !== day) throw Error('Check in appointments on their scheduled day, or reschedule them first.'); a.status = 'checked_in'; }
      s.visits.push({ ...v, serviceName:resolveService(s,v.serviceId,s.appointments.find(a=>a.id===v.appointmentId)), payer: resolvePayer(s, v.payer), date: day, number: Math.max(0, ...s.visits.filter(e => e.date === day).map(e => e.number)) + 1, status: 'waiting', notes: '', createdAt: now, startedAt: '', completedAt: '' }); break;
    }
    case 'visit.status': {
      const p = z.object({ id, status: z.enum(['consulting', 'completed', 'cancelled']), notes: z.string().max(20000) }).parse(command.data); target = p.id;
      const v = s.visits.find(v => v.id === p.id); if (!v) throw Error('Visit not found.');
      if (actor.role === 'doctor' && v.doctorId !== actor.doctorId) throw Error('This visit belongs to another doctor.');
      if (p.status === 'cancelled') { requireAccess(actor, ['admin', 'receptionist']); if (v.status !== 'waiting') throw Error('Only a waiting visit can be cancelled.'); }
      else { requireAccess(actor, ['admin', 'doctor']); if (p.status === 'consulting' && v.status !== 'waiting') throw Error('Only a waiting visit can be started.'); if (p.status === 'completed' && v.status !== 'consulting') throw Error('Start the consultation before completing it.'); }
      v.status = p.status; if (actor.role !== 'receptionist') v.notes = p.notes;
      if (p.status === 'consulting') v.startedAt = now; if (p.status === 'completed') v.completedAt = now;
      const a = s.appointments.find(a => a.id === v.appointmentId); if (a && p.status === 'completed') a.status = 'completed'; if (a && p.status === 'cancelled') a.status = 'cancelled'; break;
    }
    case 'directory.save': {
      requireAccess(actor, ['admin']); const p = z.object({ kind: z.enum(['companies', 'insurers']), record: directorySchema }).parse(command.data); target = p.record.id;
      s[p.kind] = [...s[p.kind].filter(v => v.id !== p.record.id), p.record]; break;
    }
    case 'staff.save': {
      requireAccess(actor, ['admin']); const p = staffSchema.parse(command.data); target = p.id;
      const old = s.staff.find(v => v.id === p.id);
      if (old?.role === 'doctor' && (!p.active || p.role !== 'doctor') && (s.appointments.some(a => a.doctorId === p.id && ['booked', 'checked_in'].includes(a.status)) || s.visits.some(v => v.doctorId === p.id && ['waiting', 'consulting'].includes(v.status)))) throw Error('Reassign or finish this doctor’s appointments and visits before deactivation.');
      if (old?.role === 'doctor' && p.role !== 'doctor' && s.visits.some(v => v.doctorId === p.id)) throw Error('Preserve historical doctor profiles; deactivate this profile instead.');
      s.staff = [...s.staff.filter(v => v.id !== p.id), p]; break;
    }
    case 'service.save': {
      requireAccess(actor,['admin']);const p=z.object({id,name:z.string().trim().min(1).max(120),active:z.boolean()}).parse(command.data);target=p.id;
      if((s.services??[]).some(v=>v.id!==p.id&&v.name.toLowerCase()===p.name.toLowerCase()))throw Error('A service with that name already exists.');
      s.services=[...(s.services??[]).filter(v=>v.id!==p.id),p];break;
    }
    case 'settings.save': {
      requireAccess(actor, ['admin']); const p = z.object({ name: text.min(2), folderFee: amount }).parse(command.data); s.name = p.name; s.folderFee = p.folderFee; target = 'clinic'; break;
    }
    case 'charge.pay': {
      requireAccess(actor, ['admin', 'receptionist']); const p = z.object({ id, amount: amount.refine(v => v > 0, 'Enter a positive payment') }).parse(command.data); target = p.id;
      const charge = s.charges.find(c => c.id === p.id); if (!charge || p.amount > Math.round((charge.amount - charge.paid) * 100) / 100) throw Error('Payment exceeds the outstanding balance.'); charge.paid = Math.round((charge.paid + p.amount) * 100) / 100; charge.paymentAt = now; break;
    }
    default: throw Error('Unknown action.');
  }
  s.audit.push({ id: command.id, actor: actor.id, action: command.type, target, at: now });
  return s;
}
export function scopeClinic(state: ClinicState, actor: Actor): ClinicState {
  const s = structuredClone(state);
  if (actor.role === 'doctor') {
    s.appointments = s.appointments.filter(a => a.doctorId === actor.doctorId);
    s.visits = s.visits.filter(v => v.doctorId === actor.doctorId);
    const ids = new Set([...s.appointments, ...s.visits].map(a => a.patientId));
    s.patients = s.patients.filter(p => ids.has(p.id)); s.charges = []; s.staff = s.staff.filter(p => p.id === actor.doctorId);
  } else if (actor.role === 'receptionist') s.visits = s.visits.map(v => ({ ...v, notes: '' }));
  if (actor.role !== 'admin') s.audit = [];
  return s;
}

