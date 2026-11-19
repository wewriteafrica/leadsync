import { clinicDay, type ClinicState, type Actor } from './domain';
export const demoActors: Record<string, Actor> = {
  'clinic@leadsync.demo': { id: 'admin-demo', name: 'Ama Mensah', role: 'admin' },
  'frontdesk@leadsync.demo': { id: 'reception-demo', name: 'Akua Owusu', role: 'receptionist' },
  'doctor@leadsync.demo': { id: 'doctor-demo', name: 'Dr. Kwame Asare', role: 'doctor', doctorId: 'doctor-asare' },
  'doctor2@leadsync.demo': { id: 'doctor2-demo', name: 'Dr. Efua Boateng', role: 'doctor', doctorId: 'doctor-boateng' },
};
export function emptyClinic(): ClinicState { return { version: 1, name: 'Northstar Clinic', folderFee: 0, patients: [], appointments: [], visits: [], staff: [], companies: [], insurers: [], charges: [], audit: [] }; }
export function demoClinic(): ClinicState {
  const day = clinicDay(), s = emptyClinic();
  s.staff = [{ id: 'doctor-asare', name: 'Dr. Kwame Asare', role: 'doctor', specialty: 'General practice', phone: '', email: 'doctor@leadsync.demo', active: true }, { id: 'doctor-boateng', name: 'Dr. Efua Boateng', role: 'doctor', specialty: 'Family medicine', phone: '', email: 'doctor2@leadsync.demo', active: true }, { id: 'reception-demo', name: 'Akua Owusu', role: 'receptionist', specialty: '', phone: '', email: 'frontdesk@leadsync.demo', active: true }];
  s.companies = [{ id: 'company-demo', name: 'Adinkra Textiles (sample)', phone: '', email: '', active: true }];
  s.insurers = [{ id: 'insurer-demo', name: 'Unity Health Cover (sample)', phone: '', email: '', active: true }];
  s.patients = ['Abena Osei', 'Kofi Agyeman', 'Esi Annan', 'Yaw Adjei'].map((name, i) => ({ id: `patient-${i}`, number: `PT-${String(i + 1).padStart(6, '0')}`, name, dob: `199${i}-04-12`, phone: `020000000${i}`, address: 'Sample address, Accra', kinName: 'Sample next of kin', kinPhone: '0200000010', ghanaCard: '', photo: '', whatsapp: 'no', whatsappPhone: `020000000${i}`, consentAt: day + 'T08:00:00Z', nhisNumber: '', nhisExpiry: '', nhisStatus: 'unknown', insurerId: '', insuranceNumber: '', insuranceExpiry: '', createdAt: day + 'T08:00:00Z' }));
  s.appointments = s.patients.map((p, i) => ({ id: `appointment-${i}`, patientId: p.id, doctorId: i % 2 ? 'doctor-boateng' : 'doctor-asare', start: `${day}T${String(9 + i).padStart(2, '0')}:00:00Z`, minutes: 30, reason: 'General consultation', status: 'booked' }));
  return s;
}
