"use client";

import Image from "next/image";
import {useState} from "react";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card";
import {displayDate} from "@/lib/model";
import {cedis, localTime, uid, type Actor, type ClinicState, type Command, type Patient} from "@/lib/hms/domain";
import {ErrorMessage, Field, errorText} from "./shared";
import {MedicalAlerts, VisitHistory, ageOn} from "./clinical";

export function PatientPage({patient, state, actor, save, onEdit, onBook, onVisit, onConsult}: {
  patient: Patient; state: ClinicState; actor: Actor; save: (c: Command) => Promise<void>;
  onEdit: () => void; onBook: () => void; onVisit: () => void; onConsult: (id: string) => void;
}) {
  const [amount, setAmount] = useState(""), [chargeId, setChargeId] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const booked = state.appointments.filter(a => a.patientId === patient.id && a.status === "booked").sort((a, b) => a.start.localeCompare(b.start));
  const charges = state.charges.filter(c => c.patientId === patient.id);
  const visits = state.visits.filter(v => v.patientId === patient.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const details = [
    ["Date of birth", `${displayDate(patient.dob)} (${ageOn(patient.dob)})`],
    ["Phone", patient.phone],
    ["Address", patient.address],
    ["Heard about us through", [patient.source || "Not recorded", patient.sourceDetail].filter(Boolean).join(" · ")],
    ["Next of kin", `${patient.kinName} · ${patient.kinPhone}`],
    ["Ghana Card", patient.ghanaCard || "Not recorded"],
    ["WhatsApp consent", `${patient.whatsapp === "yes" ? "Agreed" : "Declined"} · ${localTime(patient.consentAt)}`],
    ["NHIS", patient.nhisNumber ? `${patient.nhisNumber} · ${patient.nhisStatus} · ${patient.nhisExpiry ? displayDate(patient.nhisExpiry) : "Expiry not recorded"}` : "Not recorded"],
    ["Private insurance", patient.insuranceNumber ? `${state.insurers.find(i => i.id === patient.insurerId)?.name ?? "Provider not recorded"} · ${patient.insuranceNumber}` : "Not recorded"],
  ];
  const desk = actor.role !== "doctor";
  return <>
    {desk && <div className="actions wrap"><Button onClick={onVisit}>Create visit</Button><Button variant="outline" onClick={onBook}>Book appointment</Button><Button variant="outline" onClick={onEdit}>Edit patient / consent</Button></div>}
    <MedicalAlerts patient={patient} save={save}/>
    <div className="patient-grid">
      <Card><CardHeader><CardTitle>{desk ? "Visit history" : "Visits"}</CardTitle>{actor.role === "doctor" && <CardDescription>Includes visits with other doctors at this clinic while you are treating this patient.</CardDescription>}{actor.role === "receptionist" && <CardDescription>Clinical notes are visible to doctors and the clinic admin only.</CardDescription>}</CardHeader>
        <CardContent><VisitHistory visits={visits} patient={patient} state={state} actor={actor} save={save} onConsult={onConsult}/></CardContent></Card>
      <div className="stack">
        <Card><CardHeader><CardTitle>Details</CardTitle></CardHeader><CardContent className="stack">
          {patient.photo && <Image unoptimized width={96} height={96} src={patient.photo} alt={`${patient.name}'s photo`} className="h-24 w-24 rounded-lg object-cover"/>}
          <dl className="patient-details">{details.map(([label, value]) => <div key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}</dl>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Booked appointments</CardTitle></CardHeader><CardContent className="stack">
          {booked.map(a => <div key={a.id}><strong>{localTime(a.start)}</strong><p className="muted">{state.staff.find(d => d.id === a.doctorId)?.name} · {a.reason}</p></div>)}
          {!booked.length && <p className="muted">No booked appointments.</p>}
        </CardContent></Card>
        {desk && <Card><CardHeader><CardTitle>Folder charges</CardTitle></CardHeader><CardContent className="stack">
          {charges.map(c => <div className="between" key={c.id}><div><strong>{c.description}</strong><p className="muted">{cedis(c.amount)} charged · {cedis(c.paid)} paid</p></div>{c.paid < c.amount ? <Button variant="outline" size="sm" onClick={() => { setChargeId(c.id); setAmount(String(Math.round((c.amount - c.paid) * 100) / 100)); setError(""); }}>Record payment</Button> : <Badge>Paid</Badge>}</div>)}
          {!charges.length && <p className="muted">No folder charge recorded.</p>}
          {chargeId && <form className="stack" onSubmit={async e => {
            e.preventDefault(); setBusy(true); setError("");
            try { await save({id: uid(), type: "charge.pay", data: {id: chargeId, amount: Number(amount)}}); setChargeId(""); }
            catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
          }}>
            <Field name="payment-amount" label="Amount received (GH₵)" type="number" value={amount} onChange={setAmount} required/>
            <ErrorMessage message={error}/>
            <div className="actions"><Button type="button" variant="outline" onClick={() => setChargeId("")}>Cancel</Button><Button type="submit" disabled={busy}>Confirm payment received</Button></div>
          </form>}
        </CardContent></Card>}
      </div>
    </div>
  </>;
}
