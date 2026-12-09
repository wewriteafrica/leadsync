import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand, scopeClinic} from '../src/lib/hms/domain.ts';

const admin = {id: 'u0', name: 'Admin', role: 'admin'}, desk = {id: 'u3', name: 'Desk', role: 'receptionist'};
const d1 = {id: 'u1', name: 'Dr One', role: 'doctor', doctorId: 'd1'}, d2 = {id: 'u2', name: 'Dr Two', role: 'doctor', doctorId: 'd2'}, d3 = {id: 'u4', name: 'Dr Three', role: 'doctor', doctorId: 'd3'};
const now = '2026-12-03T10:00:00.000Z';
const person = (id, name) => ({id, name, phone: '0240000000', email: 'x@example.test', active: true, role: 'doctor', specialty: ''});
const patient = id => ({id, name: `Patient ${id}`, dob: '1990-01-01', phone: '0240000001', address: 'Street', kinName: 'Kin', kinPhone: '0240000002', ghanaCard: '', photo: '', whatsapp: 'no', whatsappPhone: '', nhisNumber: '', nhisExpiry: '', nhisStatus: 'unknown', insurerId: '', insuranceNumber: '', insuranceExpiry: '', chargeFolder: false, source: 'Meta', sourceDetail: ''});
const base = () => ({version: 1, name: 'Clinic', folderFee: 0, patients: [], appointments: [], visits: [], staff: [person('d1', 'Dr One'), person('d2', 'Dr Two'), person('d3', 'Dr Three')], companies: [], insurers: [], charges: [], audit: [], services: [{id: 's', name: 'Consult', active: true}]});
let n = 0;
const run = (s, type, data, actor = admin) => applyCommand(s, {id: `c${++n}`, type, data}, actor, now);
const visit = (s, id, doctorId, patientId = 'p1') => run(s, 'visit.create', {id, patientId, doctorId, appointmentId: '', serviceId: 's', reason: 'Reason', payer: {type: 'self', providerId: '', memberNumber: '', expiry: ''}});
const form = (over = {}) => ({bloodPressure: '120/80', temperature: '37.5', pulse: '80', weight: '70', complaint: 'C', diagnosis: 'Dx', prescriptions: [{medicine: 'M', dose: '1', frequency: 'daily', duration: '5 days'}], ...over});
const record = (s, id, actor, over = {}, complete = true) => run(s, 'visit.record', {id, notes: 'Plan', consultation: form(over), complete}, actor);
const start = () => { let s = run(base(), 'patient.save', {...patient('p1'), allergies: 'Penicillin'}); s = visit(s, 'v1', 'd1'); return run(s, 'visit.status', {id: 'v1', status: 'consulting'}, d1); };

test('a draft keeps the visit open; completing needs a diagnosis and then locks it', () => {
  let s = record(start(), 'v1', d1, {diagnosis: ''}, false);
  assert.equal(s.visits[0].status, 'consulting');
  assert.throws(() => record(s, 'v1', d1, {diagnosis: '  '}), /diagnosis/);
  s = record(s, 'v1', d1);
  assert.equal(s.visits[0].status, 'completed');
  assert.throws(() => record(s, 'v1', d1), /locked/);
  assert.throws(() => run(s, 'visit.status', {id: 'v1', status: 'consulting'}, d1), /waiting/);
});
test('impossible vitals and incomplete medicines are refused', () => {
  for (const over of [{bloodPressure: 'high'}, {temperature: '375'}, {pulse: 'abc'}, {prescriptions: [{medicine: 'M', dose: '', frequency: 'x', duration: 'y'}]}]) assert.throws(() => record(start(), 'v1', d1, over));
});
test('only the doctor of a visit can start, record or add notes; the admin reads', () => {
  assert.throws(() => record(start(), 'v1', d2), /another doctor/);
  for (const actor of [desk, admin]) assert.throws(() => record(start(), 'v1', actor), /role/);
  assert.throws(() => run(visit(run(base(), 'patient.save', patient('p1')), 'v1', 'd1'), 'visit.status', {id: 'v1', status: 'consulting'}, admin), /role/);
  let s = start();
  assert.throws(() => run(s, 'visit.addition', {id: 'v1', text: 'Later'}, d1), /completed/);
  s = run(record(s, 'v1', d1), 'visit.addition', {id: 'v1', text: 'Later'}, d1);
  assert.deepEqual([s.visits[0].additions[0].by, s.visits[0].additions[0].at, s.visits[0].notes], ['Dr One', now, 'Plan']);
  assert.throws(() => run(s, 'visit.addition', {id: 'v1', text: 'Mine'}, d2), /another doctor/);
  for (const actor of [desk, admin]) assert.throws(() => run(s, 'visit.addition', {id: 'v1', text: 'Not mine'}, actor), /role/);
  assert.equal(scopeClinic(s, admin).visits[0].consultation.diagnosis, 'Dx');
});
test('an admin, not reception, can close an unfinished consultation and the draft is kept', () => {
  let s = record(start(), 'v1', d1, {}, false);
  assert.throws(() => run(s, 'visit.status', {id: 'v1', status: 'cancelled'}, desk), /waiting/);
  s = run(s, 'visit.status', {id: 'v1', status: 'cancelled'}, admin);
  assert.deepEqual([s.visits[0].status, s.visits[0].consultation.diagnosis], ['cancelled', 'Dx']);
  assert.throws(() => record(s, 'v1', d1));
  assert.throws(() => run(record(start(), 'v1', d1), 'visit.status', {id: 'v1', status: 'cancelled'}, admin), /waiting/);
});
test('colleagues\' visits are shared only while treating the patient', () => {
  let s = record(start(), 'v1', d1);
  assert.equal(scopeClinic(s, d2).visits.length, 0);
  assert.equal(scopeClinic(s, d2).patients.length, 0);
  s = visit(s, 'v2', 'd2');
  const seen = scopeClinic(s, d2);
  assert.equal(seen.visits.find(v => v.id === 'v1').consultation.diagnosis, 'Dx');
  assert.deepEqual([seen.staff.find(x => x.id === 'd1').phone, seen.staff.some(x => x.id === 'd3')], ['', false]);
  assert.equal(scopeClinic(s, d3).visits.length, 0);
  s = run(s, 'visit.status', {id: 'v2', status: 'cancelled'});
  assert.deepEqual(scopeClinic(s, d2).visits.map(v => v.id), ['v2']);
});
test('colleague visits are not shared based on cancelled or missed appointments', () => {
  const s = base();
  s.visits = [
    {id: 'booked-patient', patientId: 'p1', doctorId: 'd2', status: 'completed'},
    {id: 'cancelled-patient', patientId: 'p2', doctorId: 'd2', status: 'completed'},
    {id: 'missed-patient', patientId: 'p3', doctorId: 'd2', status: 'completed'},
    {id: 'own-cancelled', patientId: 'p4', doctorId: 'd1', status: 'cancelled'},
    {id: 'colleague-p4', patientId: 'p4', doctorId: 'd2', status: 'completed'},
    {id: 'own-p5', patientId: 'p5', doctorId: 'd1', status: 'completed'},
    {id: 'colleague-p5', patientId: 'p5', doctorId: 'd2', status: 'completed'}
  ];
  s.appointments = [
    {id: 'a1', patientId: 'p1', doctorId: 'd1', status: 'booked'},
    {id: 'a2', patientId: 'p2', doctorId: 'd1', status: 'cancelled'},
    {id: 'a3', patientId: 'p3', doctorId: 'd1', status: 'no_show'}
  ];
  assert.deepEqual(scopeClinic(s, d1).visits.map(v => v.id), ['booked-patient', 'own-cancelled', 'own-p5', 'colleague-p5']);
});
test('reception never receives clinical details', () => {
  const s = run(record(start(), 'v1', d1), 'visit.addition', {id: 'v1', text: 'Later'}, d1);
  const v = scopeClinic(s, desk).visits[0];
  assert.deepEqual([v.notes, v.consultation, v.additions], ['', undefined, undefined]);
});
test('allergies cannot be overwritten by a stale form or by a doctor not treating the patient', () => {
  let s = start();
  const change = (allergies, previousAllergies, actor) => run(s, 'patient.medical', {id: 'p1', allergies, conditions: '', previousAllergies, previousConditions: ''}, actor);
  assert.throws(() => change('None', 'Penicillin', d2), /treating/);
  s = change('Penicillin, nuts', 'Penicillin', d1);
  assert.throws(() => change('Penicillin, latex', 'Penicillin', desk), /Someone else/);
  s = run(s, 'patient.save', {...patient('p1'), allergies: ''}, desk);
  assert.equal(s.patients[0].allergies, 'Penicillin, nuts');
});
test('a new patient needs a known source; older records can be edited without one', () => {
  assert.throws(() => run(base(), 'patient.save', {...patient('p9'), source: ''}), /heard about/);
  assert.throws(() => run(base(), 'patient.save', {...patient('p9'), source: 'Billboard'}));
  let s = run(base(), 'patient.save', {...patient('p9'), source: 'Referral', sourceDetail: 'Dr Sample'});
  assert.deepEqual([s.patients[0].source, s.patients[0].sourceDetail], ['Referral', 'Dr Sample']);
  delete s.patients[0].source;
  s = run(s, 'patient.save', {...patient('p9'), source: '', address: 'New street'});
  assert.equal(s.patients[0].address, 'New street');
});
test('patients and visits saved before these fields existed still work', () => {
  let s = start(); delete s.patients[0].allergies; delete s.patients[0].conditions;
  s = run(s, 'patient.medical', {id: 'p1', allergies: 'Dust', conditions: '', previousAllergies: '', previousConditions: ''}, d1);
  assert.equal(s.patients[0].allergies, 'Dust');
});
