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
  // Optional: patients registered before these fields existed do not have them.
  allergies?: string; conditions?: string;
  // How the patient heard about the clinic, and who or what exactly.
  source?: string; sourceDetail?: string;
  createdAt: string;
};
export type Prescription = { medicine: string; dose: string; frequency: string; duration: string };
export type Consultation = { bloodPressure: string; temperature: string; pulse: string; weight: string; complaint: string; diagnosis: string; prescriptions: Prescription[] };
export type Addition = { id: string; at: string; by: string; text: string };
export type Payer = { type: 'self' | 'company' | 'nhis' | 'insurer'; providerId: string; memberNumber: string; expiry: string; providerName: string };
export type Appointment = { id: string; patientId: string; doctorId: string; start: string; minutes: number; reason: string; serviceId?:string; serviceName?:string; status: 'booked' | 'checked_in' | 'completed' | 'cancelled' | 'no_show' };
export type Visit = { id: string; patientId: string; doctorId: string; appointmentId: string; date: string; number: number; reason: string; serviceId?:string; serviceName?:string; payer: Payer; status: 'waiting' | 'consulting' | 'completed' | 'cancelled'; notes: string; consultation?: Consultation; additions?: Addition[]; createdAt: string; startedAt: string; completedAt: string };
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
export const directorySchema = z.object({ id, name: text.min(2, 'Enter the full name'), phone: z.union([z.literal(''), phone]), email: z.union([z.literal(''), z.email()]), active: z.boolean() });
export const staffSchema = directorySchema.extend({ role: z.enum(['admin', 'receptionist', 'doctor']), specialty: text });
export const patientSources = ['Meta', 'WhatsApp', 'TikTok', 'Google', 'Website', 'Referral', 'Walk-in', 'Other', 'Not known'] as const;
export const patientSchema = z.object({
  id, name: text.min(2, 'Enter the full name'), dob: date.refine(v => v <= clinicDay(), 'Date of birth cannot be in the future'), phone,
  address: text.min(2, 'Enter an address'), kinName: text.min(2, 'Enter next of kin name'), kinPhone: phone,
  ghanaCard: z.string().trim().refine(v => !v || /^GHA-\d{9}-\d$/.test(v), 'Use GHA-123456789-0 or leave blank'),
  photo: z.string().max(300000).refine(v => !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v), 'Use a PNG, JPEG or WebP photo'),
  whatsapp: z.enum(['yes', 'no'], { error: 'Choose Yes or No for WhatsApp consent' }), whatsappPhone: z.union([z.literal(''), phone]),
  nhisNumber: text, nhisExpiry: optionalDate, nhisStatus: z.enum(['unknown', 'active', 'expired']),
  insurerId: z.string(), insuranceNumber: text, insuranceExpiry: optionalDate, chargeFolder: z.boolean(), allergies: text.default(''), conditions: text.default(''),
  source: z.union([z.literal(''), z.enum(patientSources)]).default(''), sourceDetail: z.string().trim().max(200).default(''),
});
const vital = (min: number, max: number, message: string) => z.string().trim().refine(v => !v || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) >= min && Number(v) <= max), message);
const rxText = (message: string) => z.string().trim().min(1, message).max(200);
export const consultationSchema = z.object({
  bloodPressure: z.string().trim().refine(v => !v || /^\d{2,3}\/\d{2,3}$/.test(v), 'Enter blood pressure like 120/80'),
  temperature: vital(25, 45, 'Enter a temperature between 25 and 45 °C'), pulse: vital(20, 300, 'Enter a pulse between 20 and 300'), weight: vital(0.2, 500, 'Enter a weight between 0.2 and 500 kg'),
  complaint: text, diagnosis: text,
  prescriptions: z.array(z.object({ medicine: rxText('Enter the medicine name'), dose: rxText('Enter the dose'), frequency: rxText('Enter how often to take it'), duration: rxText('Enter how long to take it') })).max(30, 'Use at most 30 medicines'),
});
const choosePatient = z.string().min(1, 'Choose a patient').max(100), chooseDoctor = z.string().min(1, 'Choose a doctor').max(100);
export const appointmentSchema = z.object({ id, patientId: choosePatient, doctorId: chooseDoctor, start: z.iso.datetime({ offset: true }), minutes: z.number().int().min(5).max(240), serviceId:z.string().default(""), reason: text.min(2, 'Enter the reason for the visit') });
export const payerSchema = z.object({ type: z.enum(['self', 'company', 'nhis', 'insurer']), providerId: z.string(), memberNumber: text, expiry: optionalDate });
export const visitSchema = z.object({ id, patientId: choosePatient, doctorId: chooseDoctor, appointmentId: z.string(), serviceId:z.string().default(""), reason: text.min(2, 'Enter the reason for the visit'), payer: payerSchema });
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
/** Patients a doctor treats: they share a visit or booking that was not cancelled or missed. */
export function treatedPatients(s: ClinicState, doctorId: string | undefined) {
  const ids = new Set<string>();
  if (!doctorId) return ids;
  s.visits.forEach(v => { if (v.doctorId === doctorId && v.status !== 'cancelled') ids.add(v.patientId); });
  s.appointments.forEach(a => { if (a.doctorId === doctorId && !['cancelled', 'no_show'].includes(a.status)) ids.add(a.patientId); });
  return ids;
}
export const treats = (s: ClinicState, doctorId: string | undefined, patientId: string) => treatedPatients(s, doctorId).has(patientId);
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
      if (!old && !p.source) throw Error('Choose how the patient heard about the clinic.');
      if (p.insurerId && !s.insurers.some(v => v.id === p.insurerId && (v.active || old?.insurerId === v.id))) throw Error('Choose an active insurer.');
      const { chargeFolder, ...details } = p;
      // Changed only through patient.medical, so a form left open cannot undo a newer allergy.
      if (old) { details.allergies = old.allergies ?? ''; details.conditions = old.conditions ?? ''; }
      const consentChanged = !old || old.whatsapp !== p.whatsapp || old.whatsappPhone !== (p.whatsappPhone || p.phone);
      const record: Patient = { ...details, whatsappPhone: p.whatsappPhone || p.phone, consentAt: consentChanged ? now : old.consentAt, number: old?.number ?? `PT-${String(s.patients.length + 1).padStart(6, '0')}`, createdAt: old?.createdAt ?? now };
      s.patients = [...s.patients.filter(v => v.id !== p.id), record];
      if (chargeFolder && !old) { if (s.folderFee <= 0) throw Error('Ask the clinic admin to configure the folder fee first.'); s.charges.push({ id: `folder-${p.id}`, patientId: p.id, description: 'New patient folder', amount: s.folderFee, paid: 0, createdAt: now, paymentAt: '' }); }
      break;
    }
    case 'patient.medical': {
      const p = z.object({ id, allergies: text, conditions: text, previousAllergies: z.string(), previousConditions: z.string() }).parse(command.data); target = p.id;
      const patient = patientExists(s, p.id);
      if (actor.role === 'doctor' && !treats(s, actor.doctorId, p.id)) throw Error('You can only update patients you are treating.');
      if ((patient.allergies ?? '') !== p.previousAllergies || (patient.conditions ?? '') !== p.previousConditions) throw Error('Someone else updated these details. Close this form and check them before editing.');
      patient.allergies = p.allergies; patient.conditions = p.conditions; break;
    }
    case 'appointment.save': {
      requireAccess(actor, ['admin', 'receptionist']); const a = appointmentSchema.parse(command.data); a.start = new Date(a.start).toISOString(); target = a.id;
      patientExists(s, a.patientId); activeDoctor(s, a.doctorId);
      const old = s.appointments.find(v => v.id === a.id); if (old && old.status !== 'booked') throw Error('Only booked appointments can be rescheduled.');
      if (a.start.slice(0, 10) < now.slice(0, 10)) throw Error('Choose today or a later date.');
      const begin = Date.parse(a.start), end = begin + a.minutes * 60000;
      if (s.appointments.some(v => v.id !== a.id && v.doctorId === a.doctorId && ['booked', 'checked_in'].includes(v.status) && begin < Date.parse(v.start) + v.minutes * 60000 && end > Date.parse(v.start))) throw Error('This doctor already has an overlapping appointment.');
      s.appointments = [...s.appointments.filter(v => v.id !== a.id), { ...a, serviceName:resolveService(s,a.serviceId,old), status: 'booked' }]; break;
    }
    case 'appointment.status': {
      requireAccess(actor, ['admin', 'receptionist']); const p = z.object({ id, status: z.enum(['cancelled', 'no_show']) }).parse(command.data); target = p.id;
      const a = s.appointments.find(v => v.id === p.id); if (!a || a.status !== 'booked') throw Error('Only booked appointments can be cancelled or marked absent.'); if (p.status === 'no_show' && a.start.slice(0, 10) > now.slice(0, 10)) throw Error('Mark a patient absent on the appointment day, or cancel instead.'); a.status = p.status; break;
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
      const p = z.object({ id, status: z.enum(['consulting', 'cancelled']) }).parse(command.data); target = p.id;
      const v = s.visits.find(v => v.id === p.id); if (!v) throw Error('Visit not found.');
      if (actor.role === 'doctor' && v.doctorId !== actor.doctorId) throw Error('This visit belongs to another doctor.');
      if (p.status === 'cancelled') { requireAccess(actor, ['admin', 'receptionist']);
        // An admin can close a consultation its doctor never finished; the draft stays in the history.
        if (v.status !== 'waiting' && !(v.status === 'consulting' && actor.role === 'admin')) throw Error('Only a waiting visit can be cancelled.'); }
      else { requireAccess(actor, ['doctor']); if (v.status !== 'waiting') throw Error('Only a waiting visit can be started.'); }
      v.status = p.status; if (p.status === 'consulting') v.startedAt = now;
      const a = s.appointments.find(a => a.id === v.appointmentId); if (a && p.status === 'cancelled') a.status = 'cancelled'; break;
    }
    case 'visit.record': {
      // Saves a draft, or completes and locks the visit. Clinical records are written
      // by the visit's own doctor only; the admin can read them.
      requireAccess(actor, ['doctor']); const p = z.object({ id, notes: z.string().max(20000), consultation: consultationSchema, complete: z.boolean() }).parse(command.data); target = p.id;
      const v = s.visits.find(v => v.id === p.id); if (!v) throw Error('Visit not found.');
      if (actor.role === 'doctor' && v.doctorId !== actor.doctorId) throw Error('This visit belongs to another doctor.');
      if (v.status !== 'consulting') throw Error(v.status === 'completed' ? 'This visit is completed and locked. Add a dated note instead.' : 'Start the consultation first.');
      if (p.complete && !p.consultation.diagnosis) throw Error('Enter a diagnosis before completing the visit.');
      v.notes = p.notes; v.consultation = p.consultation;
      if (p.complete) { v.status = 'completed'; v.completedAt = now; const a = s.appointments.find(a => a.id === v.appointmentId); if (a) a.status = 'completed'; }
      break;
    }
    case 'visit.addition': {
      requireAccess(actor, ['doctor']); const p = z.object({ id, text: text.min(2, 'Enter the note') }).parse(command.data); target = p.id;
      const v = s.visits.find(v => v.id === p.id); if (!v) throw Error('Visit not found.');
      if (actor.role === 'doctor' && v.doctorId !== actor.doctorId) throw Error('This visit belongs to another doctor.');
      if (v.status !== 'completed') throw Error('Notes can be added once the visit is completed.');
      v.additions = [...(v.additions ?? []), { id: command.id, at: now, by: actor.name, text: p.text }]; break;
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
    const treatedPatientIds = treatedPatients(state, actor.doctorId);
    // Own visits, plus colleagues' visits for patients this doctor is treating.
    s.visits = s.visits.filter(v => v.doctorId === actor.doctorId || treatedPatientIds.has(v.patientId));
    const ids = new Set([...s.appointments, ...s.visits].map(a => a.patientId)), doctors = new Set(s.visits.map(v => v.doctorId));
    s.patients = s.patients.filter(p => ids.has(p.id)); s.charges = [];
    s.staff = s.staff.filter(p => p.id === actor.doctorId || doctors.has(p.id)).map(p => p.id === actor.doctorId ? p : { ...p, phone: '', email: '' });
  } else if (actor.role === 'receptionist') s.visits = s.visits.map(v => ({ ...v, notes: '', consultation: undefined, additions: undefined }));
  if (actor.role !== 'admin') s.audit = [];
  return s;
}

