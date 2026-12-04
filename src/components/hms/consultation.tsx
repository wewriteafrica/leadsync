"use client";

import {useEffect, useState} from "react";
import {Plus, Printer, Trash} from "@phosphor-icons/react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card";
import {consultationSchema, uid, type Actor, type ClinicState, type Command, type Patient, type Prescription, type Visit} from "@/lib/hms/domain";
import {ErrorMessage, Field, errorText} from "./shared";
import {MedicalAlerts, PrescriptionPrint, VisitHistory} from "./clinical";

type Row = Prescription & {key: string};
const blankRow = (): Row => ({key: uid(), medicine: "", dose: "", frequency: "", duration: ""});
const columns = [["medicine", "Medicine"], ["dose", "Dose"], ["frequency", "How often"], ["duration", "How long"]] as const;

/** One doctor's working page for a visit in progress. */
export function ConsultationPage({visit, patient, state, actor, save, onDirty}: {
  visit: Visit; patient: Patient; state: ClinicState; actor: Actor;
  save: (c: Command) => Promise<void>; onDirty: (dirty: boolean) => void;
}) {
  const saved = visit.consultation;
  const [v, set] = useState({bloodPressure: saved?.bloodPressure ?? "", temperature: saved?.temperature ?? "", pulse: saved?.pulse ?? "", weight: saved?.weight ?? "", complaint: saved?.complaint ?? "", diagnosis: saved?.diagnosis ?? ""});
  const [rows, setRows] = useState<Row[]>(() => saved?.prescriptions.map(p => ({...p, key: uid()})) ?? []);
  const [notes, setNotes] = useState(visit.notes);
  const [baseVisit, setBaseVisit] = useState(visit);
  const [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [printing, setPrinting] = useState(false);
  const refreshed = !dirty && baseVisit !== visit;
  const current = refreshed ? visit.consultation : undefined;
  const currentValues = refreshed
    ? {bloodPressure: current?.bloodPressure ?? "", temperature: current?.temperature ?? "", pulse: current?.pulse ?? "", weight: current?.weight ?? "", complaint: current?.complaint ?? "", diagnosis: current?.diagnosis ?? ""}
    : v;
  const currentRows = refreshed
    ? current?.prescriptions.map((p, i) => ({...p, key: `saved-${i}`})) ?? []
    : rows;
  const currentNotes = refreshed ? visit.notes : notes;

  // Warn before closing or leaving with unsaved clinical notes.
  useEffect(() => {
    onDirty(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); onDirty(false); };
  }, [dirty, onDirty]);

  const change = (key: keyof typeof v, value: string) => { setBaseVisit(visit); set({...currentValues, [key]: value}); setDirty(true); };
  const changeRow = (key: string, field: keyof Prescription, value: string) => { setBaseVisit(visit); setRows(currentRows.map(r => r.key === key ? {...r, [field]: value} : r)); setDirty(true); };

  async function store(complete: boolean, print = false) {
    if (busy) return;
    setError(""); setBusy(true);
    try {
      // Rows left completely empty are ignored; half-filled ones are refused.
      const filled = currentRows.filter(r => columns.some(([k]) => r[k].trim()));
      const consultation = consultationSchema.parse({...currentValues, prescriptions: filled.map(r => ({medicine: r.medicine, dose: r.dose, frequency: r.frequency, duration: r.duration}))});
      if (complete && !consultation.diagnosis) throw Error("Enter a diagnosis before completing the visit.");
      if (print && !consultation.prescriptions.length) throw Error("Add a medicine before printing the prescription.");
      await save({id: uid(), type: "visit.record", data: {id: visit.id, notes: currentNotes, consultation, complete}});
      setBaseVisit(visit); set(currentValues); setRows(filled); setNotes(currentNotes); setDirty(false);
      if (print) setPrinting(true);
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  const field = (key: keyof typeof v, label: string) => <Field key={key} name={`consult-${key}`} label={label} value={currentValues[key]} onChange={x => change(key, x)}/>;
  const earlier = state.visits.filter(x => x.patientId === patient.id && x.id !== visit.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return <>
    <MedicalAlerts patient={patient} save={save}/>
    <form className="stack" onSubmit={e => { e.preventDefault(); void store(true); }} noValidate>
      <fieldset disabled={busy} className="stack m-0 min-w-0 border-0 p-0">
      <Card><CardHeader><CardTitle>Vitals</CardTitle></CardHeader><CardContent><div className="vitals-grid">
        {field("bloodPressure", "Blood pressure")}{field("temperature", "Temperature (°C)")}{field("pulse", "Pulse (bpm)")}{field("weight", "Weight (kg)")}
      </div></CardContent></Card>
      <Card><CardHeader><CardTitle>Assessment</CardTitle><CardDescription>Reason given at check-in: {visit.reason}</CardDescription></CardHeader><CardContent className="stack">
        {field("complaint", "Complaint")}
        {field("diagnosis", "Diagnosis *")}
        <div className="field"><Label htmlFor="consult-notes">Treatment plan and notes</Label><Textarea id="consult-notes" rows={5} maxLength={20000} value={currentNotes} onChange={e => { setBaseVisit(visit); setNotes(e.target.value); setDirty(true); }}/></div>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Prescription</CardTitle><CardDescription>The app does not check doses, interactions or allergies.</CardDescription></CardHeader><CardContent className="stack">
        {currentRows.map((r, i) => <fieldset key={r.key} className="rx-row"><legend className="sr-only">Medicine {i + 1}</legend>
          {columns.map(([k, label]) => <div className="field" key={k}><Label htmlFor={`rx-${r.key}-${k}`}>{label}</Label><Input id={`rx-${r.key}-${k}`} maxLength={200} value={r[k]} onChange={e => changeRow(r.key, k, e.target.value)}/></div>)}
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove medicine ${i + 1}`} onClick={() => { setBaseVisit(visit); setRows(currentRows.filter(x => x.key !== r.key)); setDirty(true); }}><Trash/></Button>
        </fieldset>)}
        {!currentRows.length && <p className="muted">No medicines prescribed.</p>}
        <div><Button type="button" variant="outline" disabled={currentRows.length >= 30} onClick={() => { setBaseVisit(visit); setRows([...currentRows, blankRow()]); setDirty(true); }}><Plus/>Add medicine</Button></div>
      </CardContent></Card>
      </fieldset>
      <ErrorMessage message={error}/>
      <div className="actions wrap consult-actions">
        <Button type="button" variant="outline" disabled={busy} onClick={() => void store(false)}>Save draft</Button>
        <Button type="button" variant="outline" disabled={busy || printing} onClick={() => void store(false, true)}><Printer/>Save and print prescription</Button>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Complete visit"}</Button>
      </div>
      <p className="caption-5">Completing locks this record. You can add dated notes afterwards.</p>
    </form>
    <Card><CardHeader><CardTitle>Earlier visits</CardTitle></CardHeader><CardContent><VisitHistory visits={earlier} patient={patient} state={state} actor={actor} save={save}/></CardContent></Card>
    {printing && <PrescriptionPrint visit={visit} patient={patient} state={state} onDone={() => setPrinting(false)}/>}
  </>;
}
