"use client";

import {useState} from "react";
import {Warning} from "@phosphor-icons/react";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {PrintPortal} from "@/components/features/print-portal";
import {displayDate} from "@/lib/model";
import {clinicDay, localTime, uid, type Actor, type ClinicState, type Command, type Patient, type Visit} from "@/lib/hms/domain";
import {ErrorMessage, FormActions, Modal, errorText} from "./shared";

type Save = (c: Command) => Promise<void>;

export function ageOn(dob: string, day = clinicDay()) {
  const years = Number(day.slice(0, 4)) - Number(dob.slice(0, 4)) - (day.slice(5) < dob.slice(5) ? 1 : 0);
  return years < 1 ? "Under 1 year" : `${years} year${years === 1 ? "" : "s"}`;
}

/** Only the visit's own doctor writes to it or prints its prescription. */
export const canRecord = (actor: Actor, visit: Visit) => actor.role === "doctor" && visit.doctorId === actor.doctorId;

// "None known" is an answer, not a warning.
const noneKnown = (text?: string) => /^(none|nil|nka|nkda|no|no known|none known|no known allergies|no allergies)\.?$/i.test((text ?? "").trim());

/** Allergies and ongoing conditions, always visible above a patient's record. */
export function MedicalAlerts({patient, save}: {patient: Patient; save: Save}) {
  const [editing, setEditing] = useState(false);
  const warn = !!patient.allergies && !noneKnown(patient.allergies);
  return <div className={`medical-alerts ${warn ? "alert" : ""}`}>
    <div>
      <p><strong>{warn ? <><Warning aria-hidden weight="bold"/> Allergies: {patient.allergies}</> : patient.allergies ? "No known allergies" : "Allergies not recorded yet"}</strong></p>
      <p>Ongoing conditions: {patient.conditions || "none recorded"}</p>
    </div>
    <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>Update</Button>
    {editing && <MedicalDialog patient={patient} save={save} onClose={() => setEditing(false)}/>}
  </div>;
}

function MedicalDialog({patient, save, onClose}: {patient: Patient; save: Save; onClose: () => void}) {
  // What this person saw when they opened the form; the server refuses the
  // change if a colleague has updated it since.
  const [before] = useState({allergies: patient.allergies ?? "", conditions: patient.conditions ?? ""});
  const [allergies, setAllergies] = useState(before.allergies), [conditions, setConditions] = useState(before.conditions);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <Modal title="Allergies and conditions" description={patient.name} onClose={onClose}>
    <form className="stack" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError("");
      try {
        await save({id: uid(), type: "patient.medical", data: {id: patient.id, allergies, conditions, previousAllergies: before.allergies, previousConditions: before.conditions}});
        onClose();
      } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
    }}>
      <div className="field"><Label htmlFor="medical-allergies">Allergies</Label><Textarea id="medical-allergies" maxLength={2000} value={allergies} onChange={e => setAllergies(e.target.value)}/><p className="caption-5">If the patient has none, write “None known” so it is clear someone asked.</p></div>
      <div className="field"><Label htmlFor="medical-conditions">Ongoing conditions</Label><Textarea id="medical-conditions" maxLength={2000} value={conditions} onChange={e => setConditions(e.target.value)}/></div>
      <ErrorMessage message={error}/>
      <FormActions busy={busy} onClose={onClose}/>
    </form>
  </Modal>;
}

export function PrescriptionPrint({visit, patient, state, onDone}: {visit: Visit; patient: Patient; state: ClinicState; onDone: () => void}) {
  const doctor = state.staff.find(d => d.id === visit.doctorId);
  return <PrintPortal title={`Prescription ${patient.name} ${visit.date}`} onDone={onDone}>
    <article className="invoice-sheet">
      <header className="invoice-head">
        <div><h2>{state.name}</h2></div>
        <div className="invoice-meta"><p className="invoice-title">Prescription</p><p>{displayDate(visit.date)}</p></div>
      </header>
      <section className="invoice-parties">
        <div><h3>Patient</h3><p><strong>{patient.name}</strong></p><p>{patient.number} · {ageOn(patient.dob, visit.date)}</p><p>Allergies: {patient.allergies || "not recorded"}</p></div>
        <div><h3>Doctor</h3><p><strong>{doctor?.name}</strong></p>{doctor?.specialty && <p>{doctor.specialty}</p>}</div>
      </section>
      <table className="prescription-lines">
        <thead><tr><th scope="col">Medicine</th><th scope="col">Dose</th><th scope="col">How often</th><th scope="col">How long</th></tr></thead>
        <tbody>{visit.consultation?.prescriptions.map((p, i) => <tr key={i}><td><strong>{p.medicine}</strong></td><td>{p.dose}</td><td>{p.frequency}</td><td>{p.duration}</td></tr>)}</tbody>
      </table>
      <p className="prescription-sign">Signature and stamp</p>
    </article>
  </PrintPortal>;
}

export function VisitHistory({visits, patient, state, actor, save, onConsult}: {visits: Visit[]; patient: Patient; state: ClinicState; actor: Actor; save: Save; onConsult?: (id: string) => void}) {
  const [printId, setPrintId] = useState(""), [noteFor, setNoteFor] = useState("");
  const printing = visits.find(v => v.id === printId);
  if (!visits.length) return <p className="muted">No visits recorded.</p>;
  return <div className="stack">
    {visits.map(v => {
      const c = v.consultation, mine = canRecord(actor, v);
      const vitals = c ? [["Blood pressure", c.bloodPressure, ""], ["Temperature", c.temperature, " °C"], ["Pulse", c.pulse, " bpm"], ["Weight", c.weight, " kg"]].filter(x => x[1]) : [];
      return <article key={v.id} className="hms-history">
        <div className="between"><strong>{displayDate(v.date)} · Queue {v.number}</strong><span className="actions">{actor.role === "doctor" && v.doctorId !== actor.doctorId && <Badge variant="outline">Other doctor</Badge>}<Badge variant="secondary" className="status-badge">{v.status}</Badge></span></div>
        <p>{state.staff.find(d => d.id === v.doctorId)?.name ?? "Doctor not listed"} · {v.reason}</p>
        {c?.diagnosis && <p><strong>Diagnosis:</strong> {c.diagnosis}</p>}
        {c?.complaint && <p><strong>Complaint:</strong> {c.complaint}</p>}
        {vitals.length > 0 && <p className="muted">{vitals.map(x => `${x[0]} ${x[1]}${x[2]}`).join(" · ")}</p>}
        {!!c?.prescriptions.length && <div><strong>Prescribed</strong><ul className="prescribed">{c.prescriptions.map((p, i) => <li key={i}>{p.medicine}: {p.dose}, {p.frequency}, {p.duration}</li>)}</ul></div>}
        {v.notes && <p className="whitespace-pre-wrap">{c ? <strong>Plan and notes: </strong> : null}{v.notes}</p>}
        {v.additions?.map(a => <p key={a.id} className="visit-addition whitespace-pre-wrap"><span className="muted">Added {localTime(a.at)} by {a.by}</span><br/>{a.text}</p>)}
        <p className="muted">Payer: {v.payer.providerName}{v.payer.type !== "self" && " · Coverage not verified"}</p>
        {mine && <div className="actions wrap">
          {v.status === "consulting" && onConsult && <Button type="button" size="sm" onClick={() => onConsult(v.id)}>Continue consultation</Button>}
          {v.status === "completed" && <Button type="button" variant="outline" size="sm" onClick={() => setNoteFor(v.id)}>Add note</Button>}
          {v.status === "completed" && !!c?.prescriptions.length && <Button type="button" variant="outline" size="sm" disabled={!!printId} onClick={() => setPrintId(v.id)}>Print prescription</Button>}
        </div>}
        {noteFor === v.id && <AdditionDialog visit={v} save={save} onClose={() => setNoteFor("")}/>}
      </article>;
    })}
    {printing && <PrescriptionPrint visit={printing} patient={patient} state={state} onDone={() => setPrintId("")}/>}
  </div>;
}

function AdditionDialog({visit, save, onClose}: {visit: Visit; save: Save; onClose: () => void}) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <Modal title="Add a note to this visit" description={`Visit of ${displayDate(visit.date)}. The original record stays as it is; your note is added with your name and the time.`} onClose={onClose}>
    <form className="stack" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError("");
      try { await save({id: uid(), type: "visit.addition", data: {id: visit.id, text}}); onClose(); }
      catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
    }}>
      <div className="field"><Label htmlFor="visit-addition">Note</Label><Textarea id="visit-addition" required maxLength={2000} rows={4} value={text} onChange={e => setText(e.target.value)}/></div>
      <ErrorMessage message={error}/>
      <FormActions busy={busy} onClose={onClose} label="Add note"/>
    </form>
  </Modal>;
}
